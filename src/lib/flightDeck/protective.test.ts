// Flight Deck 0.2.1: protective events, the recovery gate, and launch-gate
// attribution. In-process stores; the Postgres versions are in
// postgres/recovery.test.ts and the S3 adapter in s3Sink.test.ts.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AccessDenied, roleChangeReducesAccess, SYSTEM } from "./access";
import { FormTokens, InMemoryRateLimiter } from "./abuse";
import { decide, GateError, payloadFor, submitForReview } from "./approvals";
import { PRIVACY_NOTICE_VERSION } from "./config";
import { queueDispatch, recordManualSend, runDueJobs } from "./dispatch";
import { createOutreachDraft } from "./drafts";
import { approveGate, signGate, verifyGate, type GateApproval } from "./gates";
import { DEMO_IDENTITIES } from "./identities";
import { MemoryIdentityStore, type SessionActor } from "./identity";
import { processInterest, recordInterest } from "./intake";
import { ERROR_TEXT } from "./messages";
import { contactEligibility, liftSuppression } from "./permissions";
import { chainEvents, EMPTY_HEAD, LocalFileProtectiveSink, MemoryProtectiveSink, SinkUnavailable, verifyChain, type ProtectiveEvent } from "./protective";
import { eraseProspect, withdraw } from "./prospects";
import { DisabledEmailProvider, DisabledSocialPublisher, type EmailMessage, type EmailProvider, type ProviderResult } from "./providers";
import { buildLedger, replayLedger } from "./ledger";
import { checkRecovery, markRestored, reconcile } from "./recovery";
import { LocalFileOperationsStore, MemoryOperationsStore, ProtectiveWriteFailed, StoreError, type OpsState, type OpsTx } from "./store";
import { runWorkerTick } from "./worker";

const [FOUNDER, OPERATOR, REVIEWER] = DEMO_IDENTITIES;
const T0 = Date.parse("2026-10-18T09:00:00.000Z");

class CountingProvider implements EmailProvider {
  readonly name = "counting";
  readonly live = false;
  calls: EmailMessage[] = [];
  async send(m: EmailMessage): Promise<ProviderResult> {
    this.calls.push(m);
    return { kind: "confirmed", providerName: this.name, providerMessageId: `m-${this.calls.length}`, requestId: `r-${this.calls.length}` };
  }
}

function world(sink = new MemoryProtectiveSink()) {
  let now = T0;
  const store = new MemoryOperationsStore(() => new Date(now), undefined, { sink, requireJournal: true });
  return { store, sink, clock: () => new Date(now), advance: (ms: number) => (now += ms) };
}

const restoreFrom = (backup: OpsState, w: ReturnType<typeof world>) => new MemoryOperationsStore(w.clock, structuredClone(backup), { sink: w.sink, requireJournal: true });

const person = (tx: OpsTx, n: number) =>
  recordInterest(tx, { displayName: `Synthetic Person ${n}`, email: `p${n}@example.invalid`, category: "community-partner", organization: null, region: null, topics: ["how-a-pilot-works"], updatesOptIn: null, referral: null }).prospectId;

function approvedReply(tx: OpsTx, prospectId: string) {
  const d = createOutreachDraft(tx, OPERATOR, { prospectId, purpose: "reply", subject: "Re: your inquiry", body: "Thank you.", campaignId: null, followUpOf: null, scheduledFor: null });
  submitForReview(tx, OPERATOR, "outreach", d.id);
  decide(tx, FOUNDER, "outreach", d.id, "approved", payloadFor(tx, "outreach", d.id).hash);
  return d.id;
}

const providers = (email: EmailProvider = new DisabledEmailProvider()) => ({ email, social: new DisabledSocialPublisher() });

// ---------- Durability of the decision itself ----------

test("an opt-out is written to the log before it commits; a log failure changes nothing and says so", async () => {
  const w = world();
  const id = await w.store.transaction((tx) => person(tx, 1));
  w.sink.beforeAppend = () => {
    throw new SinkUnavailable();
  };
  await assert.rejects(w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all")), ProtectiveWriteFailed);
  const s = await w.store.read((tx) => ({ sups: tx.list("suppressions").length, stage: tx.require("prospects", id).stage }));
  assert.deepEqual(s, { sups: 0, stage: "received" }, "nothing committed");
  assert.equal(w.sink.objects.size, 0);
  // While the log is unreachable, contact is blocked too.
  w.sink.listAfter = async () => {
    throw new SinkUnavailable();
  };
  assert.equal((await checkRecovery(w.store)).ok, false);
});

test("events carry no names, addresses, or notes", async () => {
  const w = world();
  await w.store.transaction((tx) => {
    const a = person(tx, 1);
    const b = person(tx, 2);
    withdraw(tx, FOUNDER, a, "all");
    eraseProspect(tx, FOUNDER, b, true);
  });
  const log = [...w.sink.objects.values()].join("\n");
  assert.ok(w.sink.objects.size >= 3);
  assert.doesNotMatch(log, /@|Synthetic Person|example\.invalid|how-a-pilot-works/);
  for (const raw of w.sink.objects.values()) {
    const e = JSON.parse(raw) as ProtectiveEvent;
    assert.deepEqual(Object.keys(e).sort(), ["body", "hash", "prevHash", "seq", "v"]);
  }
  verifyChain(EMPTY_HEAD, [...w.sink.objects.values()].map((r) => JSON.parse(r)));
});

test("a crash after the log write: the database is behind, contact stops, reconciliation restores the opt-out", async () => {
  const w = world();
  const { id, draftId } = await w.store.transaction((tx) => {
    const id = person(tx, 1);
    const draftId = approvedReply(tx, id);
    queueDispatch(tx, FOUNDER, "outreach", draftId);
    return { id, draftId };
  });
  w.store.failNextCommitAfterLog = true;
  await assert.rejects(w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all")));
  assert.equal((await w.store.read((tx) => tx.list("suppressions").length)), 0, "the database lost it");
  assert.equal(w.sink.objects.size, 1, "the log has it");

  const status = await checkRecovery(w.store);
  assert.deepEqual({ ok: status.ok, reason: !status.ok && status.reason }, { ok: false, reason: "journal-ahead" });
  const provider = new CountingProvider();
  const run = await runDueJobs(w.store, providers(provider));
  assert.equal(run.blocked, "recovery");
  assert.equal(provider.calls.length, 0, "nothing sent while unreconciled");
  await assert.rejects(w.store.transaction((tx) => recordManualSend(tx, FOUNDER, draftId)), (e) => e instanceof GateError && e.code === "recovery-unverified");
  const tokens = new FormTokens("t");
  const intake = await processInterest(
    [["displayName", "X"], ["email", "x@example.invalid"], ["category", "interested-contributor"], ["noticeAck", "yes"], ["replyConsent", "yes"], ["noticeVersion", PRIVACY_NOTICE_VERSION], ["formToken", tokens.issue(T0 - 10_000)]],
    { store: w.store, tokens, limiter: new InMemoryRateLimiter(), clientKey: "c", now: T0, recoveryOk: async () => (await checkRecovery(w.store)).ok },
  );
  assert.equal(intake.status, "refused", "intake takes nothing in either");

  const report = await reconcile(w.store, SYSTEM);
  assert.equal(report.ok, true);
  assert.equal(report.applied, 1);
  assert.equal((await checkRecovery(w.store)).ok, true);
  const after = await w.store.read((tx) => ({ sup: tx.list("suppressions").length, draft: tx.require("outreach", draftId).status }));
  assert.deepEqual(after, { sup: 1, draft: "held" }, "the opt-out is back and holds the queued message");
  await assert.rejects(w.store.transaction((tx) => recordManualSend(tx, FOUNDER, draftId)), GateError);
});

// ---------- Restores ----------

test("restore from a backup taken BEFORE an opt-out and an erasure: both are re-applied before any contact", async () => {
  const w = world();
  const ids = await w.store.transaction((tx) => [person(tx, 1), person(tx, 2)]);
  const backup = w.store.snapshot();
  await w.store.transaction((tx) => withdraw(tx, FOUNDER, ids[0], "all"));
  await w.store.transaction((tx) => eraseProspect(tx, FOUNDER, ids[1], false));

  const restored = restoreFrom(backup, w);
  assert.equal((await checkRecovery(restored)).ok, false);
  const report = await reconcile(restored, FOUNDER);
  assert.equal(report.ok, true);
  const s = await restored.read((tx) => ({ p2: tx.get("prospects", ids[1]), sup: tx.list("suppressions", (x) => !x.liftedAt).length, erasures: tx.list("erasures").length, head: tx.settings().recoveryLock }));
  assert.equal(s.p2, null, "erased again");
  assert.equal(s.sup, 1, "opt-out in force");
  assert.equal(s.erasures, 1);
  assert.equal(s.head, null, "lock cleared");
  assert.deepEqual(await restored.protectiveHead(), await w.store.protectiveHead(), "same position as the log");
});

test("restore from a backup taken AFTER the decisions: verified immediately, nothing to replay", async () => {
  const w = world();
  const id = await w.store.transaction((tx) => person(tx, 1));
  await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
  const restored = restoreFrom(w.store.snapshot(), w);
  assert.equal((await checkRecovery(restored)).ok, true);
});

test("a lift made after the backup is NOT replayed automatically: the opt-out stays in force until a founder confirms", async () => {
  const w = world();
  const id = await w.store.transaction((tx) => person(tx, 1));
  await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "outreach", "unsubscribe"));
  const backup = w.store.snapshot();
  const supId = (await w.store.read((tx) => tx.list("suppressions")[0])).id;
  await w.store.transaction((tx) => liftSuppression(tx, FOUNDER, supId));

  const restored = restoreFrom(backup, w);
  const report = await reconcile(restored, FOUNDER);
  assert.equal(report.ok, true);
  assert.deepEqual(report.pendingLifts, [supId]);
  const s = await restored.read((tx) => ({ active: tx.list("suppressions", (x) => !x.liftedAt).length, task: tx.list("tasks", (t) => t.dedupeKey === `lift-confirm:${supId}`).length }));
  assert.deepEqual(s, { active: 1, task: 1 });
  // The founder confirms: a NEW lift event is journaled.
  const before = w.sink.objects.size;
  await restored.transaction((tx) => liftSuppression(tx, FOUNDER, supId));
  assert.equal(w.sink.objects.size, before + 1);
  assert.equal((await restored.read((tx) => tx.list("suppressions", (x) => !x.liftedAt).length)), 0);
});

test("ledger replay never re-applies a lift either: the opt-out stays in force and a founder is asked", async () => {
  const w = world();
  const id = await w.store.transaction((tx) => person(tx, 1));
  await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "outreach", "unsubscribe"));
  const backup = w.store.snapshot();
  const supId = (await w.store.read((tx) => tx.list("suppressions")[0])).id;
  await w.store.transaction((tx) => liftSuppression(tx, FOUNDER, supId));
  const ledger = await w.store.read((tx) => buildLedger(tx));

  const restored = new MemoryOperationsStore(w.clock, structuredClone(backup));
  const r1 = await restored.transaction((tx) => replayLedger(tx, FOUNDER, ledger));
  const r2 = await restored.transaction((tx) => replayLedger(tx, FOUNDER, ledger));
  assert.deepEqual(r1, { erased: 0, suppressionsRestored: 0, liftsToConfirm: 1 });
  assert.deepEqual(r2, { erased: 0, suppressionsRestored: 0, liftsToConfirm: 0 }, "asked once");
  const s = await restored.read((tx) => ({ active: tx.list("suppressions", (x) => !x.liftedAt).length, task: tx.list("tasks", (t) => t.dedupeKey === `lift-confirm:${supId}`).length }));
  assert.deepEqual(s, { active: 1, task: 1 });
});

test("a provider restore with nothing to replay is still locked until verified; an integrity lock is never downgraded", async () => {
  const w = world();
  const [id, other] = await w.store.transaction((tx) => [person(tx, 1), person(tx, 2)]);
  await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
  const restored = restoreFrom(w.store.snapshot(), w);
  assert.equal((await checkRecovery(restored)).ok, true, "detection alone sees nothing missing");
  await markRestored(restored);
  assert.deepEqual(await checkRecovery(restored).then((r) => (r.ok ? "ok" : r.reason)), "restore-in-progress");
  await assert.rejects(restored.transaction((tx) => queueDispatch(tx, FOUNDER, "outreach", approvedReply(tx, other))), /recovery-unverified/);
  const tick = await runWorkerTick({ store: restored, providers: providers() });
  assert.equal(tick.outcome, "ok", "the worker verifies a restore with an intact log and carries on");
  assert.equal((await checkRecovery(restored)).ok, true);

  await restored.transaction((tx) => tx.updateSettings(tx.settings().version, { recoveryLock: { reason: "journal-integrity", since: tx.nowIso } }));
  await markRestored(restored);
  assert.equal((await restored.read((tx) => tx.settings().recoveryLock?.reason)), "journal-integrity");
});

// ---------- Recovery under failure ----------

test("an interrupted recovery stays locked and resumes where it stopped", async () => {
  const w = world();
  const ids = await w.store.transaction((tx) => [person(tx, 1), person(tx, 2), person(tx, 3)]);
  const backup = w.store.snapshot();
  for (const id of ids) {
    await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
  }
  const restored = restoreFrom(backup, w);
  const first = await reconcile(restored, FOUNDER, { failAfter: 1 });
  assert.equal(first.interrupted, true);
  assert.equal(first.applied, 1);
  assert.equal((await checkRecovery(restored)).ok, false, "still locked");
  const second = await reconcile(restored, FOUNDER);
  assert.equal(second.ok, true);
  assert.equal(second.applied, 2, "only the remainder");
  assert.equal((await restored.read((tx) => tx.list("suppressions").length)), 3);
});

test("a missing event locks contact for a founder; the worker cannot clear it", async () => {
  const w = world();
  const ids = await w.store.transaction((tx) => [person(tx, 1), person(tx, 2), person(tx, 3)]);
  const backup = w.store.snapshot();
  for (const id of ids) {
    await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
  }
  w.sink.objects.delete(2);
  const restored = restoreFrom(backup, w);
  const r = await reconcile(restored, FOUNDER);
  assert.equal(r.ok, false);
  assert.deepEqual(r.integrity, { code: "gap", seq: 3 });
  assert.equal((await restored.read((tx) => tx.list("suppressions").length)), 0, "nothing applied from a broken history");
  assert.equal((await restored.read((tx) => tx.settings().recoveryLock?.reason)), "journal-integrity");
  const tick = await runWorkerTick({ store: restored, providers: providers() });
  assert.equal(tick.outcome, "recovery-locked");
  assert.equal((await reconcile(restored, SYSTEM)).integrity?.code, "founder-required");
});

test("tampered, re-chained, and reordered history is detected", async () => {
  const build = async () => {
    const w = world();
    const ids = await w.store.transaction((tx) => [person(tx, 1), person(tx, 2), person(tx, 3)]);
    const backup = w.store.snapshot();
    for (const id of ids) {
      await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
    }
    return { w, backup };
  };
  // Content altered, hash left alone.
  {
    const { w, backup } = await build();
    const e = JSON.parse(w.sink.objects.get(2)!) as ProtectiveEvent;
    (e.body as { scope: string }).scope = "newsletter";
    w.sink.objects.set(2, JSON.stringify(e));
    assert.equal((await reconcile(restoreFrom(backup, w), FOUNDER)).integrity?.code, "hash-mismatch");
  }
  // Content altered and its own hash recomputed: the next link breaks.
  {
    const { w, backup } = await build();
    const e2 = JSON.parse(w.sink.objects.get(2)!) as ProtectiveEvent;
    (e2.body as { scope: string }).scope = "newsletter";
    const [forged] = chainEvents({ seq: 1, hash: e2.prevHash }, [e2.body]);
    w.sink.objects.set(2, JSON.stringify(forged));
    assert.equal((await reconcile(restoreFrom(backup, w), FOUNDER)).integrity?.code, "chain-break");
  }
  // Two events swapped.
  {
    const { w, backup } = await build();
    const a = w.sink.objects.get(2)!;
    w.sink.objects.set(2, w.sink.objects.get(3)!);
    w.sink.objects.set(3, a);
    assert.ok((await reconcile(restoreFrom(backup, w), FOUNDER)).integrity, "reordering detected");
  }
});

test("duplicate events are applied once", async () => {
  const w = world();
  const id = await w.store.transaction((tx) => person(tx, 1));
  const backup = w.store.snapshot();
  await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
  // The same decision appears again later in the log (e.g. a retried write).
  const e1 = JSON.parse(w.sink.objects.get(1)!) as ProtectiveEvent;
  const [dup] = chainEvents({ seq: e1.seq, hash: e1.hash }, [e1.body]);
  await w.sink.append(dup);
  const restored = restoreFrom(backup, w);
  const r = await reconcile(restored, FOUNDER);
  assert.equal(r.ok, true);
  assert.equal(r.applied, 2);
  assert.equal((await restored.read((tx) => tx.list("suppressions").length)), 1);
});

test("a database whose head disagrees with the log is locked (journal-mismatch)", async () => {
  const w = world();
  const id = await w.store.transaction((tx) => person(tx, 1));
  await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
  const snap = w.store.snapshot();
  snap.protectiveHead = { seq: 1, hash: "f".repeat(64) };
  const odd = restoreFrom(snap, w);
  const s = await checkRecovery(odd);
  assert.equal(!s.ok && s.reason, "journal-mismatch");
  assert.equal((await odd.read((tx) => tx.settings().recoveryLock?.reason)), "journal-mismatch");
});

test("the worker reconciles a database that is merely behind, then carries on", async () => {
  const w = world();
  const id = await w.store.transaction((tx) => person(tx, 1));
  const backup = w.store.snapshot();
  await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
  const restored = restoreFrom(backup, w);
  const tick = await runWorkerTick({ store: restored, providers: providers() });
  assert.equal(tick.outcome, "ok");
  assert.equal((await restored.read((tx) => tx.list("suppressions").length)), 1);
});

test("the local file log refuses to overwrite and survives a process restart", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fd-plog-"));
  try {
    const sink = new LocalFileProtectiveSink(dir);
    const w = world(sink as unknown as MemoryProtectiveSink);
    const id = await w.store.transaction((tx) => person(tx, 1));
    await w.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
    const again = new LocalFileProtectiveSink(dir);
    const events = await again.listAfter(0, 10);
    assert.equal(events.length, 1);
    await assert.rejects(again.append(events[0]), /already has an event/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- Launch-gate attribution ----------

const SECRET = "s".repeat(48);

async function founderSetup() {
  const identity = new MemoryIdentityStore();
  const op = await identity.addOperator({ email: "founder@example.invalid", displayName: "Founder", role: "founder" }, new Date(T0));
  await identity.bindSub(op.id, "sub-founder");
  const actor: SessionActor = { id: op.id, role: "founder", displayName: "Founder", authTime: new Date(T0 - 60_000).toISOString(), providerSubject: "sub-founder" };
  return { identity, op, actor };
}

test("gates: a fresh, verified founder approval is signed and verifies; stale or non-founder approvals are refused", async () => {
  const { identity, op, actor } = await founderSetup();
  const now = new Date(T0);
  await assert.rejects(approveGate({ identity, sessionSecret: SECRET, now }, { ...actor, authTime: new Date(T0 - 11 * 60_000).toISOString() }, { gate: "console", attest: true }), (e) => e instanceof GateError && e.code === "reauth-required");
  await assert.rejects(approveGate({ identity, sessionSecret: SECRET, now }, { ...actor, providerSubject: null }, { gate: "console", attest: true }), (e) => e instanceof GateError && e.code === "reauth-required");
  await assert.rejects(approveGate({ identity, sessionSecret: SECRET, now }, { ...actor, role: "operator" }, { gate: "console", attest: true }), (e) => e instanceof GateError && e.code === "founder-required");
  await assert.rejects(approveGate({ identity, sessionSecret: SECRET, now }, actor, { gate: "console", attest: false }), (e) => e instanceof GateError && e.code === "confirm-required");
  const approval = await approveGate({ identity, sessionSecret: SECRET, now }, actor, { gate: "console", attest: true });
  assert.equal(approval.operatorId, op.id);
  assert.equal(approval.providerSubject, "sub-founder");
  const [record] = await identity.gates();
  assert.deepEqual(await verifyGate(record, SECRET, identity), { ok: true, approval });
  // The public form: never while the notice is a draft.
  await assert.rejects(approveGate({ identity, sessionSecret: SECRET, now }, actor, { gate: "public-form", attest: true, writtenApprovalRef: "Signed letter, 2026-10-18", noticeVersion: PRIVACY_NOTICE_VERSION }), (e) => e instanceof GateError && e.code === "notice-is-draft");
});

test("gates: a typed name, an altered record, a wrong key, or a since-demoted approver opens nothing", async () => {
  const { identity, op, actor } = await founderSetup();
  const now = new Date(T0);
  const cases: [string, Parameters<typeof verifyGate>[0], string][] = [];
  cases.push(["0.2-style free-text row", { gate: "console", approvedBy: "Founder Name", approvedAt: now.toISOString(), detail: { recordedWith: "flight-deck-admin" } }, "unsigned"]);
  const good: GateApproval = { v: 1, gate: "console", operatorId: op.id, providerSubject: "sub-founder", authTime: actor.authTime!, approvedAt: now.toISOString(), statement: "x", noticeVersion: null, writtenApprovalRef: null };
  const signed = JSON.parse(signGate(SECRET, good));
  cases.push(["altered approval", { gate: "console", approvedBy: op.id, approvedAt: now.toISOString(), detail: { record: JSON.stringify({ ...signed, approval: { ...good, operatorId: "usr_someoneelse1" } }) } }, "bad-signature"]);
  cases.push(["signed with another key", { gate: "console", approvedBy: op.id, approvedAt: now.toISOString(), detail: { record: signGate("k".repeat(48), good) } }, "bad-signature"]);
  cases.push(["filed under another gate", { gate: "public-form", approvedBy: op.id, approvedAt: now.toISOString(), detail: { record: signGate(SECRET, good) } }, "wrong-gate"]);
  for (const [name, rec, reason] of cases) {
    const r = await verifyGate(rec, SECRET, identity);
    assert.equal(!r.ok && r.reason, reason, name);
  }
  const valid = { gate: "console" as const, approvedBy: op.id, approvedAt: now.toISOString(), detail: { record: signGate(SECRET, good) } };
  assert.equal((await verifyGate(valid, SECRET, identity)).ok, true);
  await identity.setRole(op.id, "operator");
  assert.equal((await verifyGate(valid, SECRET, identity)).ok, false, "demoted approver");
  await identity.setRole(op.id, "founder");
  await identity.deactivateOperator(op.id, now);
  assert.equal((await verifyGate(valid, SECRET, identity)).ok, false, "deactivated approver");
});

// ---------- 0.2.1 review corrections ----------

test("recovery re-applies a role change only if it removes capabilities", () => {
  assert.equal(roleChangeReducesAccess("founder", "operator"), true);
  assert.equal(roleChangeReducesAccess("founder", "reviewer"), true);
  assert.equal(roleChangeReducesAccess("operator", "operator"), true);
  assert.equal(roleChangeReducesAccess("operator", "founder"), false);
  assert.equal(roleChangeReducesAccess("reviewer", "founder"), false);
  assert.equal(roleChangeReducesAccess("reviewer", "operator"), false, "lateral: adds editing");
  assert.equal(roleChangeReducesAccess("operator", "reviewer"), false, "lateral: adds approving");
});

test("restore fence: an in-process copy older than the last healthy run is locked with nothing to replay, and the worker resumes it", async () => {
  const w = world();
  await w.store.transaction((tx) => person(tx, 1));
  await runWorkerTick({ store: w.store, providers: providers() });
  const backup = w.store.snapshot();
  await runWorkerTick({ store: w.store, providers: providers() });
  assert.equal(w.sink.fence, 2);
  const restored = restoreFrom(backup, w);
  const s = await checkRecovery(restored);
  assert.equal(!s.ok && s.reason, "restore-in-progress");
  assert.equal((await runWorkerTick({ store: restored, providers: providers() })).outcome, "ok");
  assert.equal((await checkRecovery(restored)).ok, true);
  assert.equal(await restored.restoreFence(), 3);
});

// ---------- Decision 66: an erasure that keeps the opt-out leaves a record of its own ----------
//
// Each case runs on the memory store and on the file store with its file
// log. The PostgreSQL versions are in postgres/recovery.test.ts.

const keptDir = fs.mkdtempSync(path.join(os.tmpdir(), "fd-kept-"));
after(() => fs.rmSync(keptDir, { recursive: true, force: true }));
let keptFiles = 0;

type KeptStore = MemoryOperationsStore | LocalFileOperationsStore;
type AppendHook = (e: ProtectiveEvent) => void;

function keptWorld(kind: "memory" | "local-file") {
  let now = T0;
  // Every transaction has its own time, so a shared time means one transaction.
  const clock = () => new Date((now += 1000));
  const sink = kind === "memory" ? new MemoryProtectiveSink() : new LocalFileProtectiveSink(path.join(keptDir, `log-${++keptFiles}`));
  // beforeWrite: the write never arrives. afterWrite: it arrives, but is reported as failed.
  const hook: { beforeWrite?: AppendHook; afterWrite?: AppendHook } = {};
  const append = sink.append.bind(sink);
  sink.append = async (e) => {
    hook.beforeWrite?.(e);
    await append(e);
    hook.afterWrite?.(e);
  };
  const open = (state?: OpsState, withLog = true): KeptStore => {
    const opts = withLog ? { sink, requireJournal: true } : {};
    if (kind === "memory") {
      return new MemoryOperationsStore(clock, structuredClone(state), opts);
    }
    const file = path.join(keptDir, `store-${++keptFiles}.json`);
    if (state) {
      fs.writeFileSync(file, JSON.stringify(state));
    }
    return new LocalFileOperationsStore(file, clock, opts);
  };
  const copy = (s: KeptStore): OpsState => (s instanceof MemoryOperationsStore ? s.snapshot() : (JSON.parse(fs.readFileSync(s.filePath, "utf8")) as OpsState));
  return { sink, hook, open, copy, store: open(), log: () => sink.listAfter(0, 1000) };
}

const logDown = () => {
  throw new SinkUnavailable();
};
const samePerson = (s: KeptStore) => s.transaction((tx) => person(tx, 1));
const optOutAll = (s: KeptStore, id: string) => s.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
const eraseKeeping = (s: KeptStore, id: string) => s.transaction((tx) => eraseProspect(tx, FOUNDER, id, true));
const present = (s: KeptStore, id: string) => s.read((tx) => tx.get("prospects", id) !== null);
const tombstones = (s: KeptStore) => s.read((tx) => tx.list("erasures").length);
const suppressionRows = (s: KeptStore) => s.read((tx) => tx.list("suppressions"));
const inForce = async (s: KeptStore) => (await suppressionRows(s)).filter((x) => !x.liftedAt).map((x) => x.id).sort();
const liftReminders = (s: KeptStore) => s.read((tx) => tx.list("tasks", (t) => (t.dedupeKey ?? "").startsWith("lift-confirm:")));
const waitingLifts = async (s: KeptStore) => (await liftReminders(s)).filter((t) => t.status === "open").map((t) => t.dedupeKey!.slice("lift-confirm:".length)).sort();
const eventKinds = (events: ProtectiveEvent[]) => events.map((e) => e.body.kind);

// The two lift buttons on Health, as their server actions run them.
const lowerPanelLift = (s: KeptStore, id: string) => s.transaction((tx) => void liftSuppression(tx, FOUNDER, id));
const confirmLiftAgain = (s: KeptStore, id: string) =>
  s.transaction((tx) => {
    liftSuppression(tx, FOUNDER, id);
    for (const t of tx.list("tasks", (t) => t.dedupeKey === `lift-confirm:${id}` && t.status === "open")) {
      tx.update("tasks", t.id, t.version, { status: "done", resolution: "Lift confirmed by the founder after recovery." });
    }
  });
const LIFTS = [
  ["Confirm lift again", confirmLiftAgain, 0],
  ["the lower panel", lowerPanelLift, 1],
] as const;

// The same address submits the form again: is anything allowed or queued?
async function writesAgain(s: KeptStore) {
  const id = await samePerson(s);
  return s.read((tx) => {
    const p = tx.require("prospects", id);
    const reply = contactEligibility(tx, p, "reply");
    return { id, reply: reply.ok ? "allowed" : reply.reason, queued: tx.list("jobs", (j) => j.status === "queued").length };
  });
}

// An opt-out, a copy, a lift, and the copy put back and verified: the old
// opt-out is in force again and its lift waits for a founder.
async function waitingLift(kind: "memory" | "local-file") {
  const w = keptWorld(kind);
  const id = await samePerson(w.store);
  const beforeOptOut = w.copy(w.store);
  await optOutAll(w.store, id);
  const [old] = await inForce(w.store);
  const beforeLift = w.copy(w.store);
  await lowerPanelLift(w.store, old);
  assert.deepEqual(await inForce(w.store), []);
  const r = w.open(beforeLift);
  assert.equal((await checkRecovery(r)).ok, false);
  assert.equal((await reconcile(r, FOUNDER)).ok, true);
  assert.deepEqual([await inForce(r), await waitingLifts(r)], [[old], [old]]);
  return { w, r, id, old, beforeOptOut, beforeLift, seq: (await w.log()).length };
}

for (const kind of ["memory", "local-file"] as const) {
  const kept = (name: string, fn: () => Promise<void>) => test(`kept erasure [${kind}]: ${name}`, fn);

  for (const [button, lift, remindersLeft] of LIFTS) {
    kept(`the old lift, by ${button}, cannot end the retained opt-out`, async () => {
      const { w, r, id, old } = await waitingLift(kind);
      const rowBefore = await r.read((tx) => tx.require("suppressions", old));
      const remindersBefore = await liftReminders(r);
      await eraseKeeping(r, id);
      assert.deepEqual(await r.read((tx) => tx.require("suppressions", old)), rowBefore, "the old record is untouched");
      assert.deepEqual(await liftReminders(r), remindersBefore, "and so is its reminder");
      const added = (await inForce(r)).filter((x) => x !== old);
      assert.equal(added.length, 1, "one new record, although an equivalent one was in force");

      await lift(r, old);
      assert.deepEqual(await inForce(r), added, "the retained record is still in force");
      assert.equal((await waitingLifts(r)).length, remindersLeft);
      // The same result after a process restart.
      const reopened = w.open(w.copy(r));
      assert.equal((await checkRecovery(reopened)).ok, true);
      const again = await writesAgain(reopened);
      assert.notEqual(again.id, id, "a new relationship");
      assert.deepEqual([again.reply, again.queued], ["suppressed", 0]);
    });

    kept(`a lift made first, by ${button}, leaves the retained opt-out in force too`, async () => {
      const { r, id, old } = await waitingLift(kind);
      await lift(r, old);
      await eraseKeeping(r, id);
      const left = await inForce(r);
      assert.equal(left.length, 1);
      assert.notEqual(left[0], old);
      assert.equal((await writesAgain(r)).reply, "suppressed");
    });
  }

  kept("exactly two events, the opt-out first, under a new id and with unchanged fields", async () => {
    const { w, r, id, old, seq } = await waitingLift(kind);
    await eraseKeeping(r, id);
    const log = await w.log();
    const [sup, ers, ...more] = log.slice(seq).map((e) => e.body);
    assert.equal(more.length, 0);
    assert.ok(sup.kind === "suppression-added" && ers.kind === "erasure");
    assert.deepEqual(Object.keys(sup).sort(), ["actorId", "at", "basis", "effectiveAt", "emailKey", "id", "kind", "scope", "suppressionId", "synthetic"]);
    assert.deepEqual(Object.keys(ers).sort(), ["actorId", "at", "erasedAt", "erasureId", "id", "kind", "prospectId", "synthetic"]);
    assert.notEqual(sup.suppressionId, old);
    const s = await r.read((tx) => ({ old: tx.require("suppressions", old), row: tx.require("suppressions", sup.suppressionId), tomb: tx.list("erasures") }));
    assert.deepEqual([sup.scope, sup.basis, sup.actorId, sup.emailKey], ["all", "withdrawal", FOUNDER.id, s.old.emailKey]);
    assert.deepEqual([s.row.scope, s.row.basis, s.row.emailKey, s.row.effectiveAt, s.row.liftedAt], ["all", "withdrawal", s.old.emailKey, sup.effectiveAt, null]);
    assert.deepEqual([ers.prospectId, ers.erasureId, ers.actorId], [id, s.tomb[0].id, FOUNDER.id]);
    assert.equal(sup.effectiveAt, ers.erasedAt, "in force from the time of the erasure");
    assert.deepEqual(verifyChain(EMPTY_HEAD, log), await r.protectiveHead());
  });

  kept("a copy older than everything: not brought back, the old lift waits, the retained opt-out is in force; a second recovery changes nothing", async () => {
    const { w, r, id, old, beforeOptOut } = await waitingLift(kind);
    await eraseKeeping(r, id);
    const [retained] = (await inForce(r)).filter((x) => x !== old);
    const c = w.open(beforeOptOut);
    assert.equal(await present(c, id), true);
    const report = await reconcile(c, FOUNDER);
    assert.deepEqual([report.ok, report.pendingLifts], [true, [old]]);
    assert.equal(await present(c, id), false);
    assert.deepEqual(await inForce(c), [old, retained].sort(), "each under its logged id");
    assert.deepEqual(await waitingLifts(c), [old]);
    const [rows, tasks] = [await suppressionRows(c), await liftReminders(c)];
    const second = await reconcile(c, FOUNDER);
    assert.deepEqual([second.ok, second.applied], [true, 0]);
    assert.deepEqual([await suppressionRows(c), await liftReminders(c), await tombstones(c)], [rows, tasks, 1]);
    await confirmLiftAgain(c, old);
    assert.deepEqual(await inForce(c), [retained]);
    assert.equal((await writesAgain(c)).reply, "suppressed");
  });

  kept("the first event cannot be written: nothing changes, and the earlier opt-out stays as it was", async () => {
    const { w, r, id, old, seq } = await waitingLift(kind);
    const state = w.copy(r);
    w.hook.beforeWrite = logDown;
    await assert.rejects(eraseKeeping(r, id), ProtectiveWriteFailed);
    w.hook.beforeWrite = undefined;
    assert.deepEqual(w.copy(r), state);
    assert.equal((await w.log()).length, seq);
    assert.equal((await checkRecovery(r)).ok, true);
    assert.equal((await reconcile(r, FOUNDER)).applied, 0, "nothing to replay");
    assert.deepEqual(await inForce(r), [old]);
    assert.equal(await present(r, id), true);
  });

  kept("the first event cannot be written and there was no opt-out: the person has none until a second attempt succeeds", async () => {
    const w = keptWorld(kind);
    const id = await samePerson(w.store);
    const listAfter = w.sink.listAfter;
    w.hook.beforeWrite = logDown;
    w.sink.listAfter = async () => logDown();
    await assert.rejects(eraseKeeping(w.store, id), (e) => e instanceof ProtectiveWriteFailed && e.code === "protective-log-unavailable");
    const unreachable = await checkRecovery(w.store);
    assert.equal(!unreachable.ok && unreachable.reason, "sink-unavailable", "contact is refused while the log cannot be reached");

    w.hook.beforeWrite = undefined;
    w.sink.listAfter = listAfter;
    assert.deepEqual([await present(w.store, id), await suppressionRows(w.store), await tombstones(w.store), await w.log()], [true, [], 0, []]);
    assert.equal((await checkRecovery(w.store)).ok, true);
    const reply = await w.store.read((tx) => contactEligibility(tx, tx.require("prospects", id), "reply"));
    assert.equal(reply.ok, true, "a failed erasure is not an opt-out");

    await eraseKeeping(w.store, id);
    assert.deepEqual([await present(w.store, id), (await inForce(w.store)).length, await tombstones(w.store)], [false, 1, 1]);
    assert.deepEqual(eventKinds(await w.log()), ["suppression-added", "erasure"]);
  });

  for (const [what, arm] of [
    ["the second event cannot be written", (h) => { h.beforeWrite = (e) => { if (e.body.kind === "erasure") logDown(); }; }],
    ["the first event arrives but is reported as failed", (h) => { h.afterWrite = logDown; }],
  ] as [string, (h: ReturnType<typeof keptWorld>["hook"]) => void][]) {
    kept(`${what}: recovery adds the opt-out, never the erasure; erasing again adds a second record`, async () => {
      const { w, r, id, old, seq } = await waitingLift(kind);
      arm(w.hook);
      await assert.rejects(eraseKeeping(r, id), ProtectiveWriteFailed);
      w.hook.beforeWrite = w.hook.afterWrite = undefined;
      const added = (await w.log()).slice(seq);
      assert.deepEqual(eventKinds(added), ["suppression-added"]);
      assert.deepEqual([await inForce(r), await present(r, id), await tombstones(r)], [[old], true, 0], "the database is unchanged");
      const behind = await checkRecovery(r);
      assert.equal(!behind.ok && behind.reason, "journal-ahead");

      assert.equal((await reconcile(r, FOUNDER)).ok, true);
      const first = added[0].body.kind === "suppression-added" ? added[0].body.suppressionId : "";
      assert.deepEqual(await inForce(r), [old, first].sort());
      assert.deepEqual([await present(r, id), await tombstones(r)], [true, 0], "no erasure was logged, so none is applied");
      await eraseKeeping(r, id);
      await confirmLiftAgain(r, old);
      const left = await inForce(r);
      assert.equal(left.length, 2, "one from each attempt");
      assert.ok(left.includes(first));
      verifyChain(EMPTY_HEAD, await w.log());
    });
  }

  kept("a crash after both events, before the commit: recovery applies both under their logged ids", async () => {
    const { w, r, id, old, seq } = await waitingLift(kind);
    r.failNextCommitAfterLog = true;
    await assert.rejects(eraseKeeping(r, id), /simulated crash/);
    assert.deepEqual([await inForce(r), await present(r, id), await tombstones(r)], [[old], true, 0]);
    assert.equal((await checkRecovery(r)).ok, false);
    const [sup, ers] = (await w.log()).slice(seq).map((e) => e.body);
    assert.ok(sup.kind === "suppression-added" && ers.kind === "erasure");
    assert.equal((await reconcile(r, FOUNDER)).ok, true);
    assert.deepEqual(await inForce(r), [old, sup.suppressionId].sort());
    assert.equal(await present(r, id), false);
    assert.deepEqual((await r.read((tx) => tx.list("erasures"))).map((e) => e.id), [ers.erasureId]);
    await confirmLiftAgain(r, old);
    assert.deepEqual(await inForce(r), [sup.suppressionId]);
  });

  kept("recovery stops between the two events: opted out, still present, still locked; the next run applies the erasure", async () => {
    const { w, r, id, old, seq, beforeOptOut } = await waitingLift(kind);
    await eraseKeeping(r, id);
    const both = await inForce(r);
    const c = w.open(beforeOptOut);
    assert.equal((await reconcile(c, FOUNDER, { failAfter: seq + 1 })).interrupted, true);
    assert.deepEqual([await inForce(c), await present(c, id), (await checkRecovery(c)).ok], [both, true, false]);
    const next = await reconcile(c, FOUNDER);
    assert.deepEqual([next.ok, next.applied], [true, 1]);
    assert.deepEqual([await inForce(c), await present(c, id), await tombstones(c)], [both, false, 1]);
    assert.ok(both.includes(old) && both.length === 2);
  });

  kept("one erasure submitted five times at once: one record, one tombstone, one pair of events", async () => {
    const { w, r, id, old, seq } = await waitingLift(kind);
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => eraseKeeping(r, id)));
    const refused = results.flatMap((x) => (x.status === "rejected" ? [x.reason] : []));
    assert.equal(refused.length, 4);
    assert.ok(refused.every((e) => e instanceof StoreError && e.code === "not-found"));
    assert.equal(ERROR_TEXT["not-found"], "That record no longer exists.");
    assert.equal((await inForce(r)).filter((x) => x !== old).length, 1);
    assert.equal(await tombstones(r), 1);
    assert.deepEqual(eventKinds((await w.log()).slice(seq)), ["suppression-added", "erasure"]);
    assert.equal((await checkRecovery(r)).ok, true);
  });

  kept("an erasure and the old lift at once: the retained opt-out is in force, whichever is first", async () => {
    for (const [, lift] of LIFTS) {
      for (const liftFirst of [true, false]) {
        const { w, r, id, old, seq } = await waitingLift(kind);
        await Promise.all(liftFirst ? [lift(r, old), eraseKeeping(r, id)] : [eraseKeeping(r, id), lift(r, old)]);
        assert.deepEqual(eventKinds((await w.log()).slice(seq)), liftFirst ? ["suppression-lifted", "suppression-added", "erasure"] : ["suppression-added", "erasure", "suppression-lifted"]);
        const left = await inForce(r);
        assert.equal(left.length, 1);
        assert.notEqual(left[0], old);
      }
    }
  });

  kept("ledger replay, the old opt-out in force in the copy: the retained one is restored once and the old lift waits", async () => {
    const { w, r, id, old, beforeLift } = await waitingLift(kind);
    await eraseKeeping(r, id);
    await confirmLiftAgain(r, old);
    const [retained] = await inForce(r);
    const ledger = await r.read((tx) => buildLedger(tx));
    assert.deepEqual(ledger.suppressions.map((s) => [s.id, s.liftedAt !== null]).sort(), [[old, true], [retained, false]].sort());

    const c = w.open(beforeLift, false);
    assert.deepEqual([await inForce(c), await present(c, id)], [[old], true]);
    const once = await c.transaction((tx) => replayLedger(tx, FOUNDER, ledger));
    const twice = await c.transaction((tx) => replayLedger(tx, FOUNDER, ledger));
    assert.deepEqual(once, { erased: 1, suppressionsRestored: 1, liftsToConfirm: 1 });
    assert.deepEqual(twice, { erased: 0, suppressionsRestored: 0, liftsToConfirm: 0 });
    assert.deepEqual((await suppressionRows(c)).map((s) => s.id).sort(), [old, retained].sort());
    assert.deepEqual([await inForce(c), await waitingLifts(c), await present(c, id)], [[old, retained].sort(), [old], false]);
    await confirmLiftAgain(c, old);
    assert.deepEqual(await inForce(c), [retained]);
    assert.equal((await writesAgain(c)).reply, "suppressed");
  });

  kept("ledger replay, neither opt-out in the copy: the old one is added as already lifted, the retained one in force", async () => {
    const { w, r, id, old, beforeOptOut } = await waitingLift(kind);
    await eraseKeeping(r, id);
    await confirmLiftAgain(r, old);
    const [retained] = await inForce(r);
    const ledger = await r.read((tx) => buildLedger(tx));
    const liftedAt = ledger.suppressions.find((s) => s.id === old)?.liftedAt;
    assert.ok(liftedAt);

    const c = w.open(beforeOptOut, false);
    assert.deepEqual([await suppressionRows(c), await present(c, id)], [[], true]);
    const once = await c.transaction((tx) => replayLedger(tx, FOUNDER, ledger));
    const twice = await c.transaction((tx) => replayLedger(tx, FOUNDER, ledger));
    assert.deepEqual(once, { erased: 1, suppressionsRestored: 2, liftsToConfirm: 0 });
    assert.deepEqual(twice, { erased: 0, suppressionsRestored: 0, liftsToConfirm: 0 });
    assert.deepEqual((await suppressionRows(c)).map((s) => [s.id, s.liftedAt]).sort(), [[old, liftedAt], [retained, null]].sort());
    assert.deepEqual([await liftReminders(c), await present(c, id)], [[], false]);
    const again = await writesAgain(c);
    assert.deepEqual([again.reply, again.queued], ["suppressed", 0]);
  });

  kept("the same address again: still blocked; a second kept erasure adds another record, and each needs its own lift", async () => {
    const { r, id, old } = await waitingLift(kind);
    await eraseKeeping(r, id);
    const again = await writesAgain(r);
    assert.equal(again.reply, "suppressed");
    await eraseKeeping(r, again.id);
    const all = await inForce(r);
    assert.equal(all.length, 3);
    for (const [i, s] of [old, ...all.filter((x) => x !== old)].entries()) {
      assert.equal((await writesAgain(r)).reply, "suppressed", `${3 - i} still in force`);
      await lowerPanelLift(r, s);
      assert.equal((await inForce(r)).length, 2 - i, "that one only");
    }
  });

  kept("its own lift ends it, by its id only; after recovery that lift waits under that id", async () => {
    const { w, r, id, old, beforeOptOut } = await waitingLift(kind);
    await eraseKeeping(r, id);
    const [retained] = (await inForce(r)).filter((x) => x !== old);
    await lowerPanelLift(r, retained);
    assert.deepEqual(await inForce(r), [old]);
    const last = (await w.log()).at(-1)!.body;
    assert.ok(last.kind === "suppression-lifted" && last.suppressionId === retained);
    const c = w.open(beforeOptOut);
    const report = await reconcile(c, FOUNDER);
    assert.deepEqual([report.ok, report.pendingLifts.sort()], [true, [old, retained].sort()]);
    assert.deepEqual([await inForce(c), await waitingLifts(c)], [[old, retained].sort(), [old, retained].sort()]);
    await confirmLiftAgain(c, retained);
    assert.deepEqual([await inForce(c), await waitingLifts(c)], [[old], [old]]);
  });

  kept("an erasure without keeping adds no opt-out, with or without one in force", async () => {
    const { w, r, id, old, seq } = await waitingLift(kind);
    await r.transaction((tx) => eraseProspect(tx, FOUNDER, id, false));
    assert.deepEqual([eventKinds((await w.log()).slice(seq)), await inForce(r)], [["erasure"], [old]]);
    const fresh = keptWorld(kind);
    const other = await samePerson(fresh.store);
    await fresh.store.transaction((tx) => eraseProspect(tx, FOUNDER, other, false));
    assert.deepEqual([eventKinds(await fresh.log()), await suppressionRows(fresh.store)], [["erasure"], []]);
  });

  kept("an operator, a reviewer and the scheduled worker are refused, and nothing changes", async () => {
    const { w, r, id, seq } = await waitingLift(kind);
    const state = w.copy(r);
    for (const actor of [OPERATOR, REVIEWER, SYSTEM]) {
      for (const keep of [true, false]) {
        await assert.rejects(r.transaction((tx) => eraseProspect(tx, actor, id, keep)), (e) => e instanceof AccessDenied && e.capability === "delete-records");
      }
    }
    assert.deepEqual([w.copy(r), (await w.log()).length], [state, seq]);
  });

  // Records a hazard that decision 66 leaves open; it does not approve it. A
  // repeated ordinary opt-out needs its own decision before any real data.
  kept("REMAINING HAZARD: a repeated ordinary opt-out still adds nothing, so the old lift ends it", async () => {
    const { w, r, id, old, seq } = await waitingLift(kind);
    await optOutAll(r, id);
    assert.deepEqual([(await w.log()).length, (await suppressionRows(r)).map((s) => s.id)], [seq, [old]]);
    await confirmLiftAgain(r, old);
    assert.deepEqual(await inForce(r), []);
  });
}
