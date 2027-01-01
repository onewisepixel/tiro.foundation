// Flight Deck 0.2.1 (with the 0.2.1 review corrections): protective events
// and recovery against a real
// PostgreSQL 17 (embedded, temporary, local). Restores are full-database
// clones taken at a chosen moment (CREATE DATABASE ... TEMPLATE), the
// closest local stand-in for a provider snapshot or point-in-time restore.
//
//   npm run test:flight-deck-pg
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { AccessDenied, SYSTEM, type Actor } from "../access";
import { openCase } from "../cases";
import { approveGate, signGate, verifyGate } from "../gates";
import { DEMO_IDENTITIES } from "../identities";
import { PostgresIdentityStore, type IdentityStore, type SessionActor } from "../identity";
import { queueDispatch, runDueJobs } from "../dispatch";
import { createOutreachDraft } from "../drafts";
import { decide, payloadFor, submitForReview } from "../approvals";
import { recordInterest } from "../intake";
import { buildLedger, replayLedger } from "../ledger";
import { contactEligibility, isSuppressed, liftSuppression, type ContactPurpose } from "../permissions";
import { MemoryProtectiveSink, SinkUnavailable, verifyChain, EMPTY_HEAD, type ProtectiveEvent } from "../protective";
import { editProspect, eraseProspect, transitionStage, withdraw } from "../prospects";
import { DisabledEmailProvider, DisabledSocialPublisher, type EmailProvider } from "../providers";
import { checkRecovery, reconcile } from "../recovery";
import { ProtectiveWriteFailed, RecoveryRequired, StoreError, type OperationsStore, type OpsTx } from "../store";
import type { Suppression, SuppressionScope } from "../types";
import { runWorkerTick } from "../worker";
import { PostgresOperationsStore } from "./store";
import { startTestServer, type TestServer } from "./testDb";

const [FOUNDER, OPERATOR, REVIEWER] = DEMO_IDENTITIES;
const PEPPER = "test-pepper-0123456789-0123456789-0123456789";
const SECRET = "x".repeat(48);
let server: TestServer;

before(async () => {
  server = await startTestServer();
});
after(async () => {
  await server?.stop();
});

const person = (tx: OpsTx, n: number) =>
  recordInterest(tx, { displayName: `Synthetic Person ${n}`, email: `p${n}@example.invalid`, category: "community-partner", organization: null, region: null, topics: [], updatesOptIn: null, referral: null }).prospectId;

async function open(pool: import("pg").Pool, sink: MemoryProtectiveSink, extra: Partial<Parameters<typeof PostgresOperationsStore.open>[0]> = {}, identityCrash?: { armed: boolean }) {
  const store = await PostgresOperationsStore.open({ pool, pepper: PEPPER, synthetic: true, sink, requireJournal: true, ...extra });
  const identity = new PostgresIdentityStore(pool, {
    sink,
    requireJournal: true,
    synthetic: true,
    afterLog: async () => {
      if (identityCrash?.armed) {
        identityCrash.armed = false;
        throw new Error("simulated crash after the log write, before COMMIT");
      }
    },
  });
  return { store, identity };
}

// Crash injection for recovery itself, without production hooks.
// An identity store whose replay applies the change and then "crashes"
// before the head can advance.
function crashAfterReplay(identity: IdentityStore, times = 1): IdentityStore {
  let left = times;
  return new Proxy(identity, {
    get(target, key) {
      if (key === "replay") {
        return async (...args: Parameters<IdentityStore["replay"]>) => {
          await target.replay(...args);
          if (left-- > 0) {
            throw new Error("simulated crash after an identity replay, before the head advanced");
          }
        };
      }
      const v = (target as unknown as Record<PropertyKey, unknown>)[key];
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}
// A store whose next head-advancing (replay) transaction does its work and
// then fails before COMMIT.
function crashInsideReplayTx(store: OperationsStore): OperationsStore {
  let armed = true;
  return new Proxy(store, {
    get(target, key) {
      if (key === "transaction") {
        return (fn: (tx: OpsTx) => unknown, o?: { replayHead?: unknown }) =>
          target.transaction((tx) => {
            const r = fn(tx);
            if (o?.replayHead && armed) {
              armed = false;
              throw new Error("simulated crash inside the head-advancing transaction");
            }
            return r;
          }, o as never);
      }
      const v = (target as unknown as Record<PropertyKey, unknown>)[key];
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}

const tasksLike = (store: OperationsStore, prefix: string) => store.read((tx) => tx.list("tasks", (t) => (t.dedupeKey ?? "").startsWith(prefix)).length);

const providers = { email: new DisabledEmailProvider(), social: new DisabledSocialPublisher() };
const logEvents = (sink: MemoryProtectiveSink) => [...sink.objects.keys()].sort((a, b) => a - b).map((k) => JSON.parse(sink.objects.get(k)!) as ProtectiveEvent);

test("concurrent opt-outs get contiguous, chained log entries matching the database head", async () => {
  const sink = new MemoryProtectiveSink();
  const db = await server.newDatabase();
  const { store } = await open(db.pool, sink);
  const ids = await store.transaction((tx) => Array.from({ length: 10 }, (_, i) => person(tx, i)));
  await Promise.all(ids.map((id) => store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"))));
  const events = logEvents(sink);
  assert.deepEqual(events.map((e) => e.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const end = verifyChain(EMPTY_HEAD, events);
  assert.deepEqual(await store.protectiveHead(), end);
  assert.equal((await store.read((tx) => tx.list("suppressions").length)), 10);
});

test("a log failure rolls the database back: opt-outs and operator deactivations alike", async () => {
  const sink = new MemoryProtectiveSink();
  const db = await server.newDatabase();
  const { store, identity } = await open(db.pool, sink);
  const id = await store.transaction((tx) => person(tx, 1));
  const op = await identity.addOperator({ email: "op@example.invalid", displayName: "Op", role: "operator" }, new Date());
  sink.beforeAppend = () => {
    throw new SinkUnavailable();
  };
  await assert.rejects(store.transaction((tx) => withdraw(tx, FOUNDER, id, "all")), ProtectiveWriteFailed);
  await assert.rejects(identity.deactivateOperator(op.id, new Date(), FOUNDER.id), ProtectiveWriteFailed);
  assert.equal((await store.read((tx) => tx.list("suppressions").length)), 0);
  assert.equal((await identity.findOperator(op.id))?.active, true, "not deactivated without a durable record");
  assert.equal(sink.objects.size, 0);
});

test("a crash between the log write and the commit is detected and repaired by the worker", async () => {
  const sink = new MemoryProtectiveSink();
  const db = await server.newDatabase();
  let crash = false;
  const { store } = await open(db.pool, sink, {
    afterLog: async () => {
      if (crash) {
        crash = false;
        throw new Error("simulated crash before commit");
      }
    },
  });
  const id = await store.transaction((tx) => person(tx, 1));
  crash = true;
  await assert.rejects(store.transaction((tx) => withdraw(tx, FOUNDER, id, "all")));
  assert.equal(sink.objects.size, 1);
  assert.equal((await store.read((tx) => tx.list("suppressions").length)), 0);
  assert.equal((await checkRecovery(store)).ok, false);
  const tick = await runWorkerTick({ store, providers });
  assert.equal(tick.outcome, "ok");
  assert.equal((await store.read((tx) => tx.list("suppressions").length)), 1);
  assert.equal((await checkRecovery(store)).ok, true);
});

test("full restore from before an opt-out, an erasure, a deactivation, a demotion, an elevation and a gate approval: reductions re-applied, increases left to the founder", async () => {
  const sink = new MemoryProtectiveSink();
  const a = await server.newDatabase();
  const A = await open(a.pool, sink);
  const ids = await A.store.transaction((tx) => [person(tx, 1), person(tx, 2)]);
  const founder = await A.identity.addOperator({ email: "f@example.invalid", displayName: "F", role: "founder" }, new Date());
  await A.identity.bindSub(founder.id, "sub-f");
  const op = await A.identity.addOperator({ email: "o@example.invalid", displayName: "O", role: "operator" }, new Date());
  const rev = await A.identity.addOperator({ email: "r@example.invalid", displayName: "R", role: "reviewer" }, new Date());
  const f2 = await A.identity.addOperator({ email: "f2@example.invalid", displayName: "F2", role: "founder" }, new Date());
  const opSession = await A.identity.createSession(op.id, new Date());
  const f2Session = await A.identity.createSession(f2.id, new Date());

  const backup = await server.cloneDatabase(a.name); // "Monday's backup"

  await A.store.transaction((tx) => withdraw(tx, FOUNDER, ids[0], "all"));
  await A.store.transaction((tx) => eraseProspect(tx, FOUNDER, ids[1], false));
  await A.identity.deactivateOperator(op.id, new Date(), founder.id);
  await A.identity.setRole(rev.id, "operator", founder.id); // lateral: adds editing
  await A.identity.setRole(f2.id, "reviewer", founder.id); // demotion
  const record = signGate(SECRET, { v: 1, gate: "console", operatorId: founder.id, providerSubject: "sub-f", authTime: new Date().toISOString(), approvedAt: new Date().toISOString(), statement: "x", noticeVersion: null, writtenApprovalRef: null });
  await A.identity.recordGate("console", founder.id, record, new Date());
  assert.equal(sink.objects.size, 6);

  // Restore Monday's backup.
  const B = await open(backup.pool, sink);
  assert.equal((await B.identity.findOperator(op.id))?.active, true, "the restore re-activated the operator");
  assert.ok(await B.identity.resolveSession(opSession, new Date()), "and revived their session");
  const before = await checkRecovery(B.store);
  assert.equal(before.ok, false);
  const report = await reconcile(B.store, SYSTEM, { identity: B.identity });
  assert.equal(report.ok, true);
  assert.equal(report.applied, 6, "every event passed, so the head reached the end of the log");
  assert.deepEqual(report.notReapplied.sort(), ["gate:console", `role:${logEvents(sink)[3].body.id}`].sort());

  assert.equal((await B.store.read((tx) => tx.get("prospects", ids[1]))), null, "erasure re-applied");
  assert.equal((await B.store.read((tx) => tx.list("suppressions", (s) => !s.liftedAt).length)), 1, "opt-out re-applied");
  assert.equal((await B.identity.findOperator(op.id))?.active, false, "deactivation re-applied");
  assert.equal(await B.identity.resolveSession(opSession, new Date()), null, "revived session ended");
  assert.equal(await B.identity.resolveSession(f2Session, new Date()), null, "every revived session ended");
  assert.equal(report.sessionsEnded > 0, true);
  assert.equal((await B.identity.findOperator(f2.id))?.role, "reviewer", "demotion re-applied");
  assert.equal((await B.identity.findOperator(rev.id))?.role, "reviewer", "a change that adds capabilities is NOT re-applied");
  assert.equal((await B.identity.gates()).length, 0, "a gate approval is NOT re-applied from the log");
  assert.equal(await tasksLike(B.store, "role-confirm:"), 1, "the founder is asked about the role change");
  assert.equal(await tasksLike(B.store, "gate-confirm:"), 1, "and about the gate");
  assert.deepEqual(await B.store.protectiveHead(), await A.store.protectiveHead());
  assert.equal((await checkRecovery(B.store)).ok, true);
});

test("full restore from AFTER the decisions verifies at once", async () => {
  const sink = new MemoryProtectiveSink();
  const a = await server.newDatabase();
  const A = await open(a.pool, sink);
  const id = await A.store.transaction((tx) => person(tx, 1));
  await A.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
  const backup = await server.cloneDatabase(a.name);
  const B = await open(backup.pool, sink);
  assert.equal((await checkRecovery(B.store)).ok, true);
});

test("two reconcilers at once apply each event exactly once", async () => {
  const sink = new MemoryProtectiveSink();
  const a = await server.newDatabase();
  const A = await open(a.pool, sink);
  const ids = await A.store.transaction((tx) => Array.from({ length: 6 }, (_, i) => person(tx, i)));
  const backup = await server.cloneDatabase(a.name);
  for (const id of ids) {
    await A.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
  }
  const B = await open(backup.pool, sink);
  await checkRecovery(B.store);
  const reports = await Promise.allSettled([reconcile(B.store, SYSTEM), reconcile(B.store, FOUNDER)]);
  const applied = reports.reduce((n, r) => n + (r.status === "fulfilled" ? r.value.applied : 0), 0);
  assert.equal(applied, 6, JSON.stringify(reports.map((r) => (r.status === "fulfilled" ? r.value : String(r.reason)))));
  assert.equal((await B.store.read((tx) => tx.list("suppressions").length)), 6);
  await reconcile(B.store, FOUNDER);
  assert.equal((await checkRecovery(B.store)).ok, true);
});

test("an imported snapshot (restore drill) is locked until verified, even with nothing to replay", async () => {
  const sink = new MemoryProtectiveSink();
  const a = await server.newDatabase();
  const A = await open(a.pool, sink);
  const id = await A.store.transaction((tx) => person(tx, 1));
  await A.store.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
  const snap = await A.store.exportSnapshot();
  const b = await server.newDatabase();
  const B = await open(b.pool, sink);
  await B.store.importSnapshot(snap);
  const s = await checkRecovery(B.store);
  assert.equal(!s.ok && s.reason, "restore-in-progress");
  assert.equal((await reconcile(B.store, FOUNDER)).ok, true);
  assert.equal((await checkRecovery(B.store)).ok, true);
});

// ---------- 0.2.1 review corrections: nothing that increases access is
// re-applied from the log; recovery is interrupt-safe; restored copies are
// fenced ----------

test("crash injection: a role elevation that failed to commit never takes effect", async () => {
  const sink = new MemoryProtectiveSink();
  const crash = { armed: false };
  const db = await server.newDatabase();
  const A = await open(db.pool, sink, {}, crash);
  const founder = await A.identity.addOperator({ email: "f@example.invalid", displayName: "F", role: "founder" }, new Date());
  const op = await A.identity.addOperator({ email: "o@example.invalid", displayName: "O", role: "operator" }, new Date());
  crash.armed = true;
  await assert.rejects(A.identity.setRole(op.id, "founder", founder.id), /simulated crash/);
  assert.equal((await A.identity.findOperator(op.id))?.role, "operator", "not committed");
  assert.equal(sink.objects.size, 1, "but the event is in the log");
  const locked = await checkRecovery(A.store);
  assert.equal(!locked.ok && locked.reason, "journal-ahead", "contact and the console stop");

  const tick = await runWorkerTick({ store: A.store, providers, identity: A.identity });
  assert.equal(tick.outcome, "ok");
  assert.equal((await A.identity.findOperator(op.id))?.role, "operator", "recovery did not elevate");
  assert.equal(await tasksLike(A.store, "role-confirm:"), 1);
  assert.deepEqual(await A.store.protectiveHead(), { seq: 1, hash: logEvents(sink)[0].hash }, "the head moved past it exactly once");
  assert.equal((await checkRecovery(A.store)).ok, true);
});

test("crash injection: a gate approval that failed to commit never opens the console or the public form", async () => {
  const sink = new MemoryProtectiveSink();
  const crash = { armed: false };
  const db = await server.newDatabase();
  const A = await open(db.pool, sink, {}, crash);
  const op = await A.identity.addOperator({ email: "f@example.invalid", displayName: "F", role: "founder" }, new Date());
  await A.identity.bindSub(op.id, "sub-f");
  const now = new Date();
  const actor: SessionActor = { id: op.id, role: "founder", displayName: "F", providerSubject: "sub-f", authTime: now.toISOString() };
  crash.armed = true;
  await assert.rejects(approveGate({ identity: A.identity, sessionSecret: SECRET, now }, actor, { gate: "console", attest: true }), /simulated crash/);
  assert.equal((await A.identity.gates()).length, 0);
  // The log is now ahead: nothing protective is accepted until recovery.
  await assert.rejects(approveGate({ identity: A.identity, sessionSecret: SECRET, now }, actor, { gate: "console", attest: true }), /recovery verification is required/);
  const first = await reconcile(A.store, FOUNDER, { identity: A.identity });
  assert.deepEqual(first.notReapplied, ["gate:console"]);
  // The public form, recorded directly (its approval path also needs a
  // final privacy notice, which does not exist yet).
  const form = signGate(SECRET, { v: 1, gate: "public-form", operatorId: op.id, providerSubject: "sub-f", authTime: now.toISOString(), approvedAt: now.toISOString(), statement: "x", noticeVersion: "v", writtenApprovalRef: "written approval ref" });
  crash.armed = true;
  await assert.rejects(A.identity.recordGate("public-form", op.id, form, now), /simulated crash/);
  assert.equal((await A.identity.gates()).length, 0);
  assert.equal(sink.objects.size, 2);

  const report = await reconcile(A.store, FOUNDER, { identity: A.identity });
  assert.equal(report.ok, true);
  assert.deepEqual(report.notReapplied, ["gate:public-form"]);
  assert.equal((await A.identity.gates()).length, 0, "neither approval exists after recovery");
  assert.equal(await tasksLike(A.store, "gate-confirm:"), 2);
  assert.equal((await A.store.protectiveHead()).seq, 2);
  // Approving again, properly, works and is journaled as a new event.
  await approveGate({ identity: A.identity, sessionSecret: SECRET, now }, actor, { gate: "console", attest: true });
  const gate = (await A.identity.gates()).find((g) => g.gate === "console")!;
  assert.equal((await verifyGate(gate, SECRET, A.identity)).ok, true);
  assert.equal(sink.objects.size, 3);
});

test("crash injection: an interrupted identity replay re-applies idempotently and the head advances once per event", async () => {
  const sink = new MemoryProtectiveSink();
  const a = await server.newDatabase();
  const A = await open(a.pool, sink);
  const founder = await A.identity.addOperator({ email: "f@example.invalid", displayName: "F", role: "founder" }, new Date());
  const op = await A.identity.addOperator({ email: "o@example.invalid", displayName: "O", role: "operator" }, new Date());
  const f2 = await A.identity.addOperator({ email: "f2@example.invalid", displayName: "F2", role: "founder" }, new Date());
  const backup = await server.cloneDatabase(a.name);
  await A.identity.deactivateOperator(op.id, new Date(), founder.id);
  await A.identity.setRole(f2.id, "operator", founder.id);

  const B = await open(backup.pool, sink);
  const start = await B.store.protectiveHead();
  // Crash after applying the deactivation, before its head move.
  await assert.rejects(reconcile(B.store, SYSTEM, { identity: crashAfterReplay(B.identity) }), /simulated crash after an identity replay/);
  assert.deepEqual(await B.store.protectiveHead(), start, "the head did not move");
  assert.equal((await B.identity.findOperator(op.id))?.active, false, "the change itself had applied");
  assert.equal((await checkRecovery(B.store)).ok, false, "still locked");
  // Crash after applying the demotion (second event), before its head move.
  const second = await reconcile(B.store, SYSTEM, { identity: crashAfterReplay(B.identity, 2) }).catch((e) => e);
  assert.match(String(second), /simulated crash/);
  assert.equal((await B.store.protectiveHead()).seq, start.seq, "re-applying the first was a no-op that still crashed before advancing");
  // Clean run.
  const done = await reconcile(B.store, SYSTEM, { identity: B.identity });
  assert.equal(done.ok, true);
  assert.equal(done.applied, 2);
  assert.deepEqual(await B.store.protectiveHead(), await A.store.protectiveHead());
  assert.equal((await B.identity.findOperator(op.id))?.active, false);
  assert.equal((await B.identity.findOperator(f2.id))?.role, "operator");
  // Running again changes nothing.
  const again = await reconcile(B.store, SYSTEM, { identity: B.identity });
  assert.equal(again.applied, 0);
});

test("crash injection: a crash inside the transaction that skips an access-increasing event leaves neither its task nor a head move", async () => {
  const sink = new MemoryProtectiveSink();
  const crash = { armed: false };
  const db = await server.newDatabase();
  const A = await open(db.pool, sink, {}, crash);
  const op = await A.identity.addOperator({ email: "o@example.invalid", displayName: "O", role: "reviewer" }, new Date());
  crash.armed = true;
  await assert.rejects(A.identity.setRole(op.id, "founder"), /simulated crash/);
  await assert.rejects(reconcile(crashInsideReplayTx(A.store), SYSTEM, { identity: A.identity }), /inside the head-advancing transaction/);
  assert.equal((await A.store.protectiveHead()).seq, 0);
  assert.equal(await tasksLike(A.store, "role-confirm:"), 0, "the task rolled back with the head");
  const r = await reconcile(A.store, SYSTEM, { identity: A.identity });
  assert.equal(r.ok, true);
  assert.equal((await A.store.protectiveHead()).seq, 1);
  assert.equal(await tasksLike(A.store, "role-confirm:"), 1, "exactly one task");
  assert.equal((await A.identity.findOperator(op.id))?.role, "reviewer");
});

test("restore fence: a copy restored from before the last healthy run is locked with nothing to replay, refuses contact, ends sessions, then resumes; the old database then fences itself", async () => {
  const sink = new MemoryProtectiveSink();
  const a = await server.newDatabase();
  const A = await open(a.pool, sink);
  const [p1, p2] = await A.store.transaction((tx) => [person(tx, 1), person(tx, 2)]);
  const draft = await A.store.transaction((tx) => {
    const d = createOutreachDraft(tx, FOUNDER, { prospectId: p2, purpose: "reply", subject: "Re", body: "Thanks.", campaignId: null, followUpOf: null, scheduledFor: null });
    submitForReview(tx, FOUNDER, "outreach", d.id);
    decide(tx, FOUNDER, "outreach", d.id, "approved", payloadFor(tx, "outreach", d.id).hash);
    return d.id;
  });
  const op = await A.identity.addOperator({ email: "o@example.invalid", displayName: "O", role: "founder" }, new Date());
  const token = await A.identity.createSession(op.id, new Date());
  assert.equal((await runWorkerTick({ store: A.store, providers, identity: A.identity })).outcome, "ok");
  const backup = await server.cloneDatabase(a.name);
  assert.equal((await runWorkerTick({ store: A.store, providers, identity: A.identity })).outcome, "ok");
  assert.equal(sink.objects.size, 0, "no protective event at all");
  assert.equal(sink.fence, 2);
  void p1;

  const B = await open(backup.pool, sink);
  const s = await checkRecovery(B.store);
  assert.equal(!s.ok && s.reason, "restore-in-progress", "detected without anyone running mark-restored");
  await assert.rejects(B.store.transaction((tx) => queueDispatch(tx, FOUNDER, "outreach", draft)), /recovery-unverified/);
  assert.ok(await B.identity.resolveSession(token, new Date()), "the copied session exists until recovery");

  const tick = await runWorkerTick({ store: B.store, providers, identity: B.identity });
  assert.equal(tick.outcome, "ok", "the worker verifies the copy by itself");
  assert.equal(await B.identity.resolveSession(token, new Date()), null, "every session ended");
  assert.equal((await checkRecovery(B.store)).ok, true);
  assert.equal(sink.fence, 3);
  // The old database (still running after a cut-over) is now behind the
  // bucket and locks itself instead of carrying on beside the new one.
  const old = await checkRecovery(A.store);
  assert.equal(!old.ok && old.reason, "restore-in-progress");
});

// ---------- Decision 66: an erasure that keeps the opt-out leaves a record of its own ----------
//
// The memory and file store versions are in ../protective.test.ts. Every
// copy is a full database clone; every restore opens a clone of that copy.

async function keptWorld() {
  let now = Date.parse("2026-10-18T09:00:00.000Z");
  // Every transaction has its own time, so a shared time means one transaction.
  const clock = () => new Date((now += 1000));
  const sink = new MemoryProtectiveSink();
  // during: once, inside an open transaction, before it logs or writes.
  // afterWrite: an event has arrived in the log. crash: after the log, before COMMIT.
  const hook: { during?: () => Promise<unknown>; afterWrite?: (e: ProtectiveEvent) => unknown; crash?: boolean } = {};
  const append = sink.append.bind(sink);
  sink.append = async (e) => {
    await append(e);
    await hook.afterWrite?.(e);
  };
  const extra = {
    clock,
    beforeWrite: async () => {
      const run = hook.during;
      hook.during = undefined;
      await run?.();
    },
    afterLog: async () => {
      if (hook.crash) {
        hook.crash = false;
        throw new Error("simulated crash before commit");
      }
    },
  };
  const db = await server.newDatabase();
  const { store } = await open(db.pool, sink, extra);
  return {
    sink,
    hook,
    store,
    log: () => logEvents(sink),
    copy: async () => (await server.cloneDatabase(db.name)).name,
    restore: async (copy: string) => (await open((await server.cloneDatabase(copy)).pool, sink, extra)).store,
    restoreWithoutLog: async (copy: string) => PostgresOperationsStore.open({ pool: (await server.cloneDatabase(copy)).pool, pepper: PEPPER, synthetic: true, clock }),
  };
}

const logDown = () => {
  throw new SinkUnavailable();
};
const samePerson = (s: OperationsStore) => s.transaction((tx) => person(tx, 1));
const optOutAll = (s: OperationsStore, id: string) => s.transaction((tx) => withdraw(tx, FOUNDER, id, "all"));
const eraseKeeping = (s: OperationsStore, id: string) => s.transaction((tx) => eraseProspect(tx, FOUNDER, id, true));
const present = (s: OperationsStore, id: string) => s.read((tx) => tx.get("prospects", id) !== null);
const tombstones = (s: OperationsStore) => s.read((tx) => tx.list("erasures").length);
const suppressionRows = (s: OperationsStore) => s.read((tx) => tx.list("suppressions").sort((a, b) => a.id.localeCompare(b.id)));
const inForce = async (s: OperationsStore) => (await suppressionRows(s)).filter((x) => !x.liftedAt).map((x) => x.id).sort();
const liftReminders = (s: OperationsStore) => s.read((tx) => tx.list("tasks", (t) => (t.dedupeKey ?? "").startsWith("lift-confirm:")).sort((a, b) => a.id.localeCompare(b.id)));
const waitingLifts = async (s: OperationsStore) => (await liftReminders(s)).filter((t) => t.status === "open").map((t) => t.dedupeKey!.slice("lift-confirm:".length)).sort();
const eventKinds = (events: ProtectiveEvent[]) => events.map((e) => e.body.kind);

// The two lift buttons on Health, as their server actions run them.
const lowerPanelLift = (s: OperationsStore, id: string) => s.transaction((tx) => void liftSuppression(tx, FOUNDER, id));
const confirmLiftAgain = (s: OperationsStore, id: string) =>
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
async function writesAgain(s: OperationsStore) {
  const id = await samePerson(s);
  return s.read((tx) => {
    const reply = contactEligibility(tx, tx.require("prospects", id), "reply");
    return { id, reply: reply.ok ? "allowed" : reply.reason, queued: tx.list("jobs", (j) => j.status === "queued").length };
  });
}

// An opt-out, a copy, a lift, and the copy put back and verified: the old
// opt-out is in force again and its lift waits for a founder.
async function waitingLift() {
  const w = await keptWorld();
  const id = await samePerson(w.store);
  const beforeOptOut = await w.copy();
  await optOutAll(w.store, id);
  const [old] = await inForce(w.store);
  const beforeLift = await w.copy();
  await lowerPanelLift(w.store, old);
  assert.deepEqual(await inForce(w.store), []);
  const r = await w.restore(beforeLift);
  assert.equal((await checkRecovery(r)).ok, false);
  assert.equal((await reconcile(r, FOUNDER)).ok, true);
  assert.deepEqual([await inForce(r), await waitingLifts(r)], [[old], [old]]);
  return { w, r, id, old, beforeOptOut, beforeLift, seq: w.log().length };
}

for (const [button, lift, remindersLeft] of LIFTS) {
  test(`kept erasure: the old lift, by ${button}, cannot end the retained opt-out, before or after it`, async () => {
    const { r, id, old } = await waitingLift();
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
    assert.equal((await checkRecovery(r)).ok, true);
    const again = await writesAgain(r);
    assert.notEqual(again.id, id, "a new relationship");
    assert.deepEqual([again.reply, again.queued], ["suppressed", 0]);

    const first = await waitingLift();
    await lift(first.r, first.old);
    await eraseKeeping(first.r, first.id);
    const left = await inForce(first.r);
    assert.equal(left.length, 1, "a lift made first leaves it in force too");
    assert.notEqual(left[0], first.old);
  });
}

test("kept erasure: exactly two events, the opt-out first, under a new id and with unchanged fields", async () => {
  const { w, r, id, old, seq } = await waitingLift();
  await eraseKeeping(r, id);
  const [sup, ers, ...more] = w.log().slice(seq).map((e) => e.body);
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
  assert.deepEqual(verifyChain(EMPTY_HEAD, w.log()), await r.protectiveHead());
});

test("kept erasure: a clone older than everything: not brought back, the old lift waits, the retained opt-out is in force; a second recovery changes nothing", async () => {
  const { w, r, id, old, beforeOptOut } = await waitingLift();
  await eraseKeeping(r, id);
  const [retained] = (await inForce(r)).filter((x) => x !== old);
  const c = await w.restore(beforeOptOut);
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

test("kept erasure: the first event cannot be written: nothing changes, and the earlier opt-out stays as it was", async () => {
  const { w, r, id, old, seq } = await waitingLift();
  const rows = await suppressionRows(r);
  w.sink.beforeAppend = logDown;
  await assert.rejects(eraseKeeping(r, id), ProtectiveWriteFailed);
  w.sink.beforeAppend = undefined;
  assert.deepEqual([await suppressionRows(r), await present(r, id), await tombstones(r), w.log().length], [rows, true, 0, seq]);
  assert.equal((await checkRecovery(r)).ok, true);
  assert.equal((await reconcile(r, FOUNDER)).applied, 0, "nothing to replay");
  assert.deepEqual(await inForce(r), [old]);
});

test("kept erasure: the first event cannot be written and there was no opt-out: the person has none until a second attempt succeeds", async () => {
  const w = await keptWorld();
  const id = await samePerson(w.store);
  const listAfter = w.sink.listAfter;
  w.sink.beforeAppend = logDown;
  w.sink.listAfter = async () => logDown();
  await assert.rejects(eraseKeeping(w.store, id), (e) => e instanceof ProtectiveWriteFailed && e.code === "protective-log-unavailable");
  const unreachable = await checkRecovery(w.store);
  assert.equal(!unreachable.ok && unreachable.reason, "sink-unavailable", "contact is refused while the log cannot be reached");

  w.sink.beforeAppend = undefined;
  w.sink.listAfter = listAfter;
  assert.deepEqual([await present(w.store, id), await suppressionRows(w.store), await tombstones(w.store), w.log()], [true, [], 0, []]);
  assert.equal((await checkRecovery(w.store)).ok, true);
  const reply = await w.store.read((tx) => contactEligibility(tx, tx.require("prospects", id), "reply"));
  assert.equal(reply.ok, true, "a failed erasure is not an opt-out");

  await eraseKeeping(w.store, id);
  assert.deepEqual([await present(w.store, id), (await inForce(w.store)).length, await tombstones(w.store)], [false, 1, 1]);
  assert.deepEqual(eventKinds(w.log()), ["suppression-added", "erasure"]);
});

test("kept erasure: only the first event arrives (the second fails, or the first is reported as failed): recovery adds the opt-out, never the erasure; erasing again adds a second record", async () => {
  for (const failure of ["second write fails", "first write reported as failed"]) {
    const { w, r, id, old, seq } = await waitingLift();
    if (failure === "second write fails") {
      w.sink.beforeAppend = (e) => void (e.body.kind === "erasure" && logDown());
    } else {
      w.hook.afterWrite = logDown;
    }
    await assert.rejects(eraseKeeping(r, id), ProtectiveWriteFailed, failure);
    w.sink.beforeAppend = undefined;
    w.hook.afterWrite = undefined;
    const added = w.log().slice(seq);
    assert.deepEqual(eventKinds(added), ["suppression-added"], failure);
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
    verifyChain(EMPTY_HEAD, w.log());
  }
});

test("kept erasure: a crash, or another writer changing the person, after both events: rolled back and locked; recovery applies both under their logged ids", async () => {
  for (const failure of ["crash before commit", "conflicting writer"]) {
    const { w, r, id, old, seq } = await waitingLift();
    if (failure === "crash before commit") {
      w.hook.crash = true;
      await assert.rejects(eraseKeeping(r, id), /simulated crash/);
    } else {
      // Commits its own change once the erasure's event is in the log.
      w.hook.afterWrite = async (e) => {
        if (e.body.kind === "erasure") {
          w.hook.afterWrite = undefined;
          await r.transaction((tx) => tx.update("prospects", id, tx.require("prospects", id).version, { priority: "high" }));
        }
      };
      await assert.rejects(eraseKeeping(r, id), RecoveryRequired);
      assert.equal((await r.read((tx) => tx.require("prospects", id))).priority, "high", "the other writer won");
    }
    const [sup, ers, ...more] = w.log().slice(seq).map((e) => e.body);
    assert.ok(sup.kind === "suppression-added" && ers.kind === "erasure" && !more.length, failure);
    assert.deepEqual([await inForce(r), await present(r, id), await tombstones(r)], [[old], true, 0], failure);
    const behind = await checkRecovery(r);
    assert.equal(!behind.ok && behind.reason, "journal-ahead");
    assert.equal((await reconcile(r, FOUNDER)).ok, true);
    assert.deepEqual(await inForce(r), [old, sup.suppressionId].sort());
    assert.equal(await present(r, id), false);
    assert.deepEqual((await r.read((tx) => tx.list("erasures"))).map((e) => e.id), [ers.erasureId]);
    await confirmLiftAgain(r, old);
    assert.deepEqual(await inForce(r), [sup.suppressionId]);
  }
});

test("kept erasure: recovery stops between the two events: opted out, still present, still locked; the next run applies the erasure", async () => {
  const { w, r, id, old, seq, beforeOptOut } = await waitingLift();
  await eraseKeeping(r, id);
  const both = await inForce(r);
  assert.ok(both.includes(old) && both.length === 2);
  const c = await w.restore(beforeOptOut);
  assert.equal((await reconcile(c, FOUNDER, { failAfter: seq + 1 })).interrupted, true);
  assert.deepEqual([await inForce(c), await present(c, id), (await checkRecovery(c)).ok], [both, true, false]);
  const next = await reconcile(c, FOUNDER);
  assert.deepEqual([next.ok, next.applied], [true, 1]);
  assert.deepEqual([await inForce(c), await present(c, id), await tombstones(c)], [both, false, 1]);
});

test("kept erasure: submitted five times at once: one record, one tombstone, one pair of events", async () => {
  const { w, r, id, old, seq } = await waitingLift();
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => eraseKeeping(r, id)));
  const refused = results.flatMap((x) => (x.status === "rejected" ? [x.reason] : []));
  assert.equal(refused.length, 4);
  assert.ok(refused.every((e) => e instanceof StoreError && e.code === "not-found"), refused.map(String).join("; "));
  assert.equal((await inForce(r)).filter((x) => x !== old).length, 1);
  assert.equal(await tombstones(r), 1);
  assert.deepEqual(eventKinds(w.log().slice(seq)), ["suppression-added", "erasure"]);
  assert.equal((await checkRecovery(r)).ok, true);
});

test("kept erasure: an old lift that commits during the erasure, an erasure that commits during the lift, or both at once: the retained opt-out is in force", async () => {
  for (const [button, lift] of LIFTS) {
    for (const order of ["lift during erasure", "erasure during lift", "at once"]) {
      const { w, r, id, old, seq } = await waitingLift();
      if (order === "lift during erasure") {
        w.hook.during = () => lift(r, old);
        await eraseKeeping(r, id);
      } else if (order === "erasure during lift") {
        w.hook.during = () => eraseKeeping(r, id);
        await lift(r, old);
      } else {
        await Promise.all([eraseKeeping(r, id), lift(r, old)]);
      }
      const kinds = eventKinds(w.log().slice(seq));
      const liftFirst = ["suppression-lifted", "suppression-added", "erasure"];
      const erasureFirst = ["suppression-added", "erasure", "suppression-lifted"];
      assert.deepEqual(kinds, order === "lift during erasure" || (order === "at once" && kinds[0] === "suppression-lifted") ? liftFirst : erasureFirst, `${button}, ${order}`);
      const left = await inForce(r);
      assert.equal(left.length, 1, `${button}, ${order}`);
      assert.notEqual(left[0], old);
      assert.equal(await present(r, id), false);
      assert.equal((await checkRecovery(r)).ok, true);
    }
  }
});

test("kept erasure: ledger replay, the old opt-out in force in the clone: the retained one is restored once and the old lift waits", async () => {
  const { w, r, id, old, beforeLift } = await waitingLift();
  await eraseKeeping(r, id);
  await confirmLiftAgain(r, old);
  const [retained] = await inForce(r);
  const ledger = await r.read((tx) => buildLedger(tx));
  assert.deepEqual(ledger.suppressions.map((s) => [s.id, s.liftedAt !== null]).sort(), [[old, true], [retained, false]].sort());

  const c = await w.restoreWithoutLog(beforeLift);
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

test("kept erasure: ledger replay, neither opt-out in the clone: the old one is added as already lifted, the retained one in force", async () => {
  const { w, r, id, old, beforeOptOut } = await waitingLift();
  await eraseKeeping(r, id);
  await confirmLiftAgain(r, old);
  const [retained] = await inForce(r);
  const ledger = await r.read((tx) => buildLedger(tx));
  const liftedAt = ledger.suppressions.find((s) => s.id === old)?.liftedAt;
  assert.ok(liftedAt);

  const c = await w.restoreWithoutLog(beforeOptOut);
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

test("kept erasure: the same address again: still blocked; a second kept erasure adds another record, and each needs its own lift", async () => {
  const { r, id, old } = await waitingLift();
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

test("kept erasure: its own lift ends it, by its id only; after recovery that lift waits under that id", async () => {
  const { w, r, id, old, beforeOptOut } = await waitingLift();
  await eraseKeeping(r, id);
  const [retained] = (await inForce(r)).filter((x) => x !== old);
  await lowerPanelLift(r, retained);
  assert.deepEqual(await inForce(r), [old]);
  const last = w.log().at(-1)!.body;
  assert.ok(last.kind === "suppression-lifted" && last.suppressionId === retained);
  const c = await w.restore(beforeOptOut);
  const report = await reconcile(c, FOUNDER);
  assert.deepEqual([report.ok, report.pendingLifts.sort()], [true, [old, retained].sort()]);
  assert.deepEqual([await inForce(c), await waitingLifts(c)], [[old, retained].sort(), [old, retained].sort()]);
  await confirmLiftAgain(c, retained);
  assert.deepEqual([await inForce(c), await waitingLifts(c)], [[old], [old]]);
});

test("kept erasure: no change elsewhere: other roles are refused, and an erasure without keeping adds no opt-out", async () => {
  const { w, r, id, old, seq } = await waitingLift();
  for (const actor of [OPERATOR, REVIEWER, SYSTEM]) {
    for (const keep of [true, false]) {
      await assert.rejects(r.transaction((tx) => eraseProspect(tx, actor, id, keep)), (e) => e instanceof AccessDenied && e.capability === "delete-records");
    }
  }
  assert.deepEqual([w.log().length, await inForce(r), await present(r, id), await tombstones(r)], [seq, [old], true, 0]);
  await r.transaction((tx) => eraseProspect(tx, FOUNDER, id, false));
  assert.deepEqual([eventKinds(w.log().slice(seq)), await inForce(r), await present(r, id)], [["erasure"], [old], false]);
});

// testDb keeps every pool until the file ends, and pg keeps an idle connection
// for 10 seconds, so on a fast machine these tests together would use up the
// server's 100 connections. Each closes every pool it opened, for a database or
// a clone, whether it passes or fails; one that starts again in a loop also
// calls closePools between rounds.
type Pool = import("pg").Pool;
function closingTest(name: string, run: (closePools: () => Promise<void>) => Promise<void>) {
  test(name, async (t) => {
    const shared = server;
    const opened: Pool[] = [];
    const own = <T extends { pool: Pool }>(db: T) => {
      opened.push(db.pool);
      return db;
    };
    const closePools = async () => void (await Promise.all(opened.splice(0).map(closePool)));
    t.after(
      async () => {
        server = shared;
        await closePools();
      },
      { timeout: 30_000 },
    );
    server = { ...shared, newDatabase: async (opts) => own(await shared.newDatabase(opts)), cloneDatabase: async (from) => own(await shared.cloneDatabase(from)) };
    await run(closePools);
  });
}
// pool.end() returns before its connections have closed; this waits for them.
async function closePool(pool: Pool) {
  let open = pool.totalCount;
  const allClosed = new Promise<void>((resolve) => {
    if (!open) {
      resolve();
    }
    pool.on("remove", () => {
      if (--open === 0) {
        resolve();
      }
    });
  });
  await pool.end();
  await allClosed;
}

// Decision 66 recorded this as its remaining hazard; decision 67 closes it.
closingTest("a repeated ordinary opt-out adds its own record too, so the old lift leaves it in force", async () => {
  const { w, r, id, old, seq } = await waitingLift();
  await optOutAll(r, id);
  assert.deepEqual(eventKinds(w.log().slice(seq)), ["suppression-added"]);
  const added = (await inForce(r)).filter((x) => x !== old);
  assert.equal(added.length, 1);
  await confirmLiftAgain(r, old);
  assert.deepEqual(await inForce(r), added);
});

// ---------- Decision 67: every repeated opt-out leaves a record of its own ----------
//
// The memory and file store versions are in ../protective.test.ts, with the
// checks that no role gained a capability and withdraw gained no caller.

// The actions that record an opt-out, as their server actions run them.
type OptOut = (s: OperationsStore, id: string, actor?: Actor) => Promise<unknown>;
const onPage = (scope: SuppressionScope): OptOut => (s, id, actor = OPERATOR) => s.transaction((tx) => withdraw(tx, actor, id, scope, scope === "newsletter" ? "unsubscribe" : "withdrawal"));
const byCase = (scope: SuppressionScope): OptOut => (s, id, actor = OPERATOR) => s.transaction((tx) => openCase(tx, actor, { kind: "opt-out", prospectId: id, receivedVia: "email", summary: "Asked us to stop.", optOutScope: scope, pauseOutbound: null }));
const byStage = (to: "withdrawn" | "suppressed"): OptOut => (s, id, actor = OPERATOR) => s.transaction((tx) => transitionStage(tx, actor, id, tx.require("prospects", id).version, { to, blockedReason: null }));

// Once a relationship is Withdrawn or Suppressed, only a case can repeat its
// opt-out. The page and the stage change then need a later relationship with
// the same address.
const ACTIONS: { name: string; scope: SuppressionScope; basis: Suppression["basis"]; act: OptOut; from: "same" | "later" }[] = [
  { name: "the relationship page, all contact", scope: "all", basis: "withdrawal", act: onPage("all"), from: "later" },
  { name: "the relationship page, outreach", scope: "outreach", basis: "withdrawal", act: onPage("outreach"), from: "same" },
  { name: "the relationship page, updates only", scope: "newsletter", basis: "unsubscribe", act: onPage("newsletter"), from: "same" },
  { name: "an opt-out case, all contact", scope: "all", basis: "withdrawal", act: byCase("all"), from: "same" },
  { name: "an opt-out case, outreach", scope: "outreach", basis: "withdrawal", act: byCase("outreach"), from: "same" },
  { name: "an opt-out case, updates only", scope: "newsletter", basis: "unsubscribe", act: byCase("newsletter"), from: "same" },
  { name: "a stage change to Withdrawn", scope: "all", basis: "withdrawal", act: byStage("withdrawn"), from: "later" },
  { name: "a stage change to Suppressed", scope: "all", basis: "founder-hold", act: byStage("suppressed"), from: "later" },
];

const eraseWithoutKeeping = (s: OperationsStore, id: string) => s.transaction((tx) => eraseProspect(tx, FOUNDER, id, false));
async function laterRelationship(s: OperationsStore, id: string) {
  await eraseWithoutKeeping(s, id);
  return samePerson(s);
}
const suppressionRow = (s: OperationsStore, id: string) => s.read((tx) => tx.require("suppressions", id));
const caseCount = (s: OperationsStore) => s.read((tx) => tx.list("cases").length);
const stageOf = (s: OperationsStore, id: string) => s.read((tx) => tx.require("prospects", id).stage);
const contact = (s: OperationsStore, id: string, purpose: ContactPurpose) =>
  s.read((tx) => {
    const e = contactEligibility(tx, tx.require("prospects", id), purpose);
    return e.ok ? "allowed" : e.reason;
  });
const BLOCKED_BY: Record<SuppressionScope, ContactPurpose[]> = { all: ["reply", "follow-up", "newsletter"], outreach: ["follow-up", "newsletter"], newsletter: ["newsletter"] };
const blockedPurposes = async (s: OperationsStore, emailKey: string) => s.read((tx) => BLOCKED_BY.all.filter((p) => isSuppressed(tx, emailKey, p)));
// Everything an opt-out can change, in a stable order.
const records = (s: OperationsStore) =>
  s.read((tx) => (["prospects", "permissions", "suppressions", "tasks", "jobs", "outreach", "cases", "erasures"] as const).map((c) => (tx.list(c) as { id: string }[]).sort((a, b) => a.id.localeCompare(b.id))));
// Runs everything that is due: how many messages reach the (test) provider?
async function handedToProvider(s: OperationsStore) {
  let calls = 0;
  const email: EmailProvider = {
    name: "counting",
    live: false,
    send: async () => ({ kind: "confirmed", providerName: "counting", providerMessageId: `m-${++calls}`, requestId: `r-${calls}` }),
  };
  await runDueJobs(s, { ...providers, email });
  return calls;
}

// As waitingLift, for any first opt-out.
async function waitingFor(first: OptOut) {
  const w = await keptWorld();
  const id = await samePerson(w.store);
  const beforeOptOut = await w.copy();
  await first(w.store, id);
  const [old] = await inForce(w.store);
  const beforeLift = await w.copy();
  await lowerPanelLift(w.store, old);
  const r = await w.restore(beforeLift);
  assert.equal((await reconcile(r, FOUNDER)).ok, true);
  assert.deepEqual([await inForce(r), await waitingLifts(r)], [[old], [old]]);
  return { w, r, id, old, beforeOptOut, beforeLift, seq: w.log().length };
}

// Since `seq`, the log gained one event and nothing else: a new opt-out, in
// force, with the scope and basis of its action. Returns its id.
async function ownRecord(w: Awaited<ReturnType<typeof keptWorld>>, s: OperationsStore, seq: number, scope: SuppressionScope, basis: Suppression["basis"]) {
  const log = w.log();
  const [e, ...more] = log.slice(seq).map((x) => x.body);
  assert.ok(e?.kind === "suppression-added" && !more.length, `one new opt-out event, not ${JSON.stringify(eventKinds(log.slice(seq)))}`);
  assert.deepEqual(Object.keys(e).sort(), ["actorId", "at", "basis", "effectiveAt", "emailKey", "id", "kind", "scope", "suppressionId", "synthetic"]);
  const row = await suppressionRow(s, e.suppressionId);
  assert.deepEqual([e.scope, e.basis, e.actorId, e.emailKey, e.effectiveAt], [scope, basis, OPERATOR.id, row.emailKey, row.effectiveAt]);
  assert.deepEqual([row.scope, row.basis, row.createdBy, row.liftedAt], [scope, basis, OPERATOR.id, null]);
  assert.deepEqual(verifyChain(EMPTY_HEAD, log), await s.protectiveHead());
  return row.id;
}

for (const { name, scope, basis, act, from } of ACTIONS) {
  for (const [button, lift, remindersLeft] of LIFTS) {
    closingTest(`repeated opt-out: ${name}, while an old lift waits: that lift, by ${button}, cannot end it`, async () => {
      const { w, r, id, old } = await waitingFor(onPage(scope));
      const who = from === "later" ? await laterRelationship(r, id) : id;
      const before = [await suppressionRow(r, old), await liftReminders(r)];
      const seq = w.log().length;
      await act(r, who);
      const own = await ownRecord(w, r, seq, scope, basis);
      assert.deepEqual(await inForce(r), [old, own].sort());
      assert.deepEqual([await suppressionRow(r, old), await liftReminders(r)], before, "the old record and its reminder are untouched");

      const row = await suppressionRow(r, own);
      await lift(r, old);
      assert.deepEqual(await inForce(r), [own]);
      assert.deepEqual(await suppressionRow(r, own), row);
      assert.equal((await waitingLifts(r)).length, remindersLeft);
      assert.equal((await checkRecovery(r)).ok, true);
      assert.deepEqual(await blockedPurposes(r, row.emailKey), BLOCKED_BY[scope], "in force for its own scope");
    });
  }

  closingTest(`repeated opt-out: ${name}, with no recovery and no reminder: lifting the earlier one leaves it in force`, async () => {
    const w = await keptWorld();
    const id = await samePerson(w.store);
    await onPage(scope)(w.store, id);
    const [old] = await inForce(w.store);
    const who = from === "later" ? await laterRelationship(w.store, id) : id;
    const seq = w.log().length;
    await act(w.store, who);
    const own = await ownRecord(w, w.store, seq, scope, basis);
    assert.deepEqual(await liftReminders(w.store), []);
    await lowerPanelLift(w.store, old);
    assert.deepEqual(await inForce(w.store), [own]);
  });
}

for (const [button, lift] of LIFTS) {
  closingTest(`repeated opt-out: a hold, then the person's own opt-out: lifting the hold, by ${button}, leaves the opt-out in force`, async () => {
    const { w, r, id, old: hold, seq } = await waitingFor(byStage("suppressed"));
    assert.equal((await suppressionRow(r, hold)).basis, "founder-hold");
    await byCase("all")(r, id);
    const own = await ownRecord(w, r, seq, "all", "withdrawal");
    await lift(r, hold);
    assert.deepEqual(await inForce(r), [own]);
    assert.equal((await writesAgain(r)).reply, "withdrawn", "still the same, withdrawn relationship");
  });

  closingTest(`repeated opt-out: a record kept by an erasure: its own lift, by ${button}, leaves a later opt-out in force; a later kept erasure still adds its own`, async () => {
    const { w, r, old, seq } = await waitingFor(eraseKeeping);
    const later = await samePerson(r);
    await onPage("all")(r, later);
    const own = await ownRecord(w, r, seq, "all", "withdrawal");
    await lift(r, old);
    assert.deepEqual(await inForce(r), [own]);
    await eraseKeeping(r, later);
    assert.deepEqual(eventKinds(w.log().slice(seq)), ["suppression-added", "suppression-lifted", "suppression-added", "erasure"]);
    const both = await inForce(r);
    assert.ok(both.length === 2 && both.includes(own));
  });
}

closingTest("repeated opt-out: the person's opt-out, then a hold: each keeps its own basis, and lifting either one leaves the other", async (closePools) => {
  for (const lifted of ["withdrawal", "founder-hold"]) {
    const w = await keptWorld();
    const id = await samePerson(w.store);
    await onPage("all")(w.store, id);
    await byStage("suppressed")(w.store, await laterRelationship(w.store, id));
    const rows = await suppressionRows(w.store);
    assert.deepEqual(rows.map((s) => s.basis).sort(), ["founder-hold", "withdrawal"]);
    await lowerPanelLift(w.store, rows.find((s) => s.basis === lifted)!.id);
    assert.deepEqual(await inForce(w.store), [rows.find((s) => s.basis !== lifted)!.id], `${lifted} lifted`);
    await closePools();
  }
});

closingTest("repeated opt-out: two relationships, one address: a lift meant for the first leaves the second one's opt-out in force; other addresses gain no record", async () => {
  const w = await keptWorld();
  const first = await samePerson(w.store);
  await onPage("outreach")(w.store, first);
  const [old] = await inForce(w.store);
  // The first person's address is changed; someone else then uses the old one.
  await w.store.transaction((tx) => {
    const p = tx.require("prospects", first);
    editProspect(tx, OPERATOR, first, p.version, { displayName: p.displayName, email: "p2@example.invalid", organizationName: null, region: null, priority: p.priority, nextAction: null, nextActionDue: null, ownerId: null });
  });
  const second = await samePerson(w.store);
  const unrelated = await w.store.transaction((tx) => person(tx, 3));
  assert.equal(new Set([first, second, unrelated]).size, 3);
  const seq = w.log().length;
  await onPage("outreach")(w.store, second);
  const own = await ownRecord(w, w.store, seq, "outreach", "withdrawal");
  await lowerPanelLift(w.store, old);
  assert.deepEqual(await inForce(w.store), [own]);
  const key = await w.store.read((tx) => tx.require("prospects", second).emailKey);
  assert.ok((await suppressionRows(w.store)).every((s) => s.emailKey === key));
  assert.deepEqual([await contact(w.store, second, "follow-up"), await contact(w.store, first, "follow-up"), await contact(w.store, unrelated, "follow-up")], ["suppressed", "allowed", "allowed"]);
});

closingTest("repeated opt-out: contact: a follow-up stays blocked after an outreach repeat, and a reply they asked for does not", async (closePools) => {
  for (const [button, lift] of LIFTS) {
    const { r, id, old } = await waitingFor(onPage("outreach"));
    await onPage("outreach")(r, id);
    await lift(r, old);
    assert.deepEqual([await contact(r, id, "follow-up"), await contact(r, id, "reply")], ["suppressed", "allowed"], button);
    await closePools();
  }
});

closingTest("repeated opt-out: contact: a clone from before an all-contact repeat is put back and the old lift confirmed: still blocked, nothing sent", async () => {
  const w = await keptWorld();
  const id = await samePerson(w.store);
  await onPage("all")(w.store, id);
  const [old] = await inForce(w.store);
  const later = await laterRelationship(w.store, id);
  const beforeRepeat = await w.copy();
  await onPage("all")(w.store, later);
  await lowerPanelLift(w.store, old);

  const c = await w.restore(beforeRepeat);
  assert.equal((await checkRecovery(c)).ok, false);
  assert.deepEqual((await reconcile(c, FOUNDER)).pendingLifts, [old]);
  await confirmLiftAgain(c, old);
  assert.equal(await stageOf(c, later), "received", "the clone is from before the stage changed: only the record blocks contact");
  const again = await writesAgain(c);
  assert.deepEqual([again.id, again.reply, again.queued, await handedToProvider(c)], [later, "suppressed", 0, 0]);
});

closingTest("repeated opt-out: contact: an all-contact repeat, the old lift, then an erasure without keeping: the same address is still blocked, nothing sent", async () => {
  const { r, id, old } = await waitingFor(onPage("all"));
  await byCase("all")(r, id);
  await confirmLiftAgain(r, old);
  await eraseWithoutKeeping(r, id);
  const again = await writesAgain(r);
  assert.notEqual(again.id, id);
  assert.deepEqual([again.reply, again.queued, await handedToProvider(r)], ["suppressed", 0, 0]);
});

closingTest("repeated opt-out: a clone older than everything, recovery interrupted, resumed and repeated: in force once, under its logged id; the old lift waits", async () => {
  const { w, r, id, old, beforeOptOut, seq } = await waitingFor(onPage("all"));
  await byCase("all")(r, id);
  const own = await ownRecord(w, r, seq, "all", "withdrawal");
  const c = await w.restore(beforeOptOut);
  assert.equal((await reconcile(c, FOUNDER, { failAfter: seq })).interrupted, true);
  assert.deepEqual([await inForce(c), (await checkRecovery(c)).ok], [[old], false], "stopped before the repeat: still locked");
  const next = await reconcile(c, FOUNDER);
  assert.deepEqual([next.ok, next.applied], [true, 1]);
  assert.deepEqual([await inForce(c), await waitingLifts(c)], [[old, own].sort(), [old]]);
  const [rows, tasks] = [await suppressionRows(c), await liftReminders(c)];
  assert.equal(rows.length, 2, "replay adds no record that is not in the log");
  const second = await reconcile(c, FOUNDER);
  assert.deepEqual([second.ok, second.applied, await suppressionRows(c), await liftReminders(c)], [true, 0, rows, tasks]);
  assert.deepEqual([await caseCount(c), await stageOf(c, id)], [0, "received"], "the log holds neither the case nor the stage");
  await confirmLiftAgain(c, old);
  assert.deepEqual(await inForce(c), [own]);
  assert.equal((await writesAgain(c)).reply, "suppressed");
});

for (const [button, lift] of LIFTS) {
  closingTest(`repeated opt-out: the event arrives but its write is reported as failed: rolled back and locked; recovery adds that id once; a second attempt adds another; the old lift, by ${button}, leaves both`, async () => {
    const { w, r, id, old, seq } = await waitingFor(onPage("all"));
    const state = await records(r);
    w.hook.afterWrite = logDown;
    await assert.rejects(byCase("all")(r, id), ProtectiveWriteFailed);
    w.hook.afterWrite = undefined;
    assert.deepEqual(await records(r), state, "the database is unchanged");
    const [arrived, ...more] = w.log().slice(seq).map((e) => e.body);
    assert.ok(arrived.kind === "suppression-added" && !more.length);
    const behind = await checkRecovery(r);
    assert.equal(!behind.ok && behind.reason, "journal-ahead");
    await assert.rejects(byCase("all")(r, id), RecoveryRequired, "nothing more is recorded before recovery");
    assert.equal(w.log().length, seq + 1);

    const recovered = await reconcile(r, FOUNDER);
    assert.deepEqual([recovered.ok, recovered.applied], [true, 1]);
    assert.deepEqual([await inForce(r), await waitingLifts(r), await caseCount(r)], [[old, arrived.suppressionId].sort(), [old], 0]);
    const rows = await suppressionRows(r);
    const second = await reconcile(r, FOUNDER);
    assert.deepEqual([second.ok, second.applied, await suppressionRows(r)], [true, 0, rows]);

    await byCase("all")(r, id);
    const retried = await ownRecord(w, r, seq + 1, "all", "withdrawal");
    assert.notEqual(retried, arrived.suppressionId);
    await lift(r, old);
    assert.deepEqual(await inForce(r), [arrived.suppressionId, retried].sort());
  });
}

closingTest("repeated opt-out: the event cannot be written and there was no opt-out: the person is not opted out until a second attempt succeeds", async () => {
  const w = await keptWorld();
  const id = await samePerson(w.store);
  const state = await records(w.store);
  const listAfter = w.sink.listAfter;
  w.sink.beforeAppend = logDown;
  w.sink.listAfter = async () => logDown();
  await assert.rejects(byCase("all")(w.store, id), (e) => e instanceof ProtectiveWriteFailed && e.code === "protective-log-unavailable");
  const unreachable = await checkRecovery(w.store);
  assert.equal(!unreachable.ok && unreachable.reason, "sink-unavailable", "contact is refused while the log cannot be reached");

  w.sink.beforeAppend = undefined;
  w.sink.listAfter = listAfter;
  assert.deepEqual([await records(w.store), w.log()], [state, []], "no opt-out, case, stage, permission or task change, and no event");
  assert.equal((await checkRecovery(w.store)).ok, true);
  assert.equal(await contact(w.store, id, "reply"), "allowed", "a failed opt-out is not an opt-out");
  await byCase("all")(w.store, id);
  assert.deepEqual(await inForce(w.store), [await ownRecord(w, w.store, 0, "all", "withdrawal")]);
  assert.equal(await caseCount(w.store), 1);
});

closingTest("repeated opt-out: the event cannot be written and an earlier opt-out is in force: that one blocks its own scope only; a second attempt adds one record", async () => {
  const { w, r, id, old, seq } = await waitingFor(onPage("outreach"));
  const state = await records(r);
  w.sink.beforeAppend = logDown;
  for (const scope of ["outreach", "all"] as const) {
    await assert.rejects(byCase(scope)(r, id), ProtectiveWriteFailed, scope);
  }
  w.sink.beforeAppend = undefined;
  assert.deepEqual([await records(r), w.log().length], [state, seq], "no record, case, stage, permission or task change, and no event");
  assert.equal((await checkRecovery(r)).ok, true);
  assert.equal((await reconcile(r, FOUNDER)).applied, 0, "nothing to replay");
  assert.deepEqual([await inForce(r), await contact(r, id, "follow-up"), await contact(r, id, "reply")], [[old], "suppressed", "allowed"]);
  await byCase("outreach")(r, id);
  const own = await ownRecord(w, r, seq, "outreach", "withdrawal");
  await confirmLiftAgain(r, old);
  assert.deepEqual(await inForce(r), [own]);
});

for (const failure of ["a crash", "another writer changing the person"]) {
  closingTest(`repeated opt-out: ${failure}, after the event and before the commit: recovery adds the opt-out, not the case, stage or permission change; recording it again adds another`, async () => {
    const { w, r, id, old } = await waitingFor(onPage("all"));
    const later = await laterRelationship(r, id);
    const seq = w.log().length;
    if (failure === "a crash") {
      w.hook.crash = true;
      await assert.rejects(byCase("all")(r, later), /simulated crash/);
    } else {
      // Commits its own change once the opt-out's event is in the log.
      w.hook.afterWrite = async () => {
        w.hook.afterWrite = undefined;
        await r.transaction((tx) => tx.update("prospects", later, tx.require("prospects", later).version, { priority: "high" }));
      };
      await assert.rejects(byCase("all")(r, later), RecoveryRequired);
      assert.equal((await r.read((tx) => tx.require("prospects", later))).priority, "high", "the other writer won");
    }
    const permissions = () => r.read((tx) => tx.list("permissions").map((p) => [p.id, p.state]).sort());
    const permissionsBefore = await permissions();
    assert.ok(permissionsBefore.length && permissionsBefore.every(([, state]) => state === "active"));
    assert.deepEqual([await inForce(r), await caseCount(r), await stageOf(r, later)], [[old], 0, "received"], "rolled back");
    const behind = await checkRecovery(r);
    assert.equal(!behind.ok && behind.reason, "journal-ahead");
    const [logged, ...more] = w.log().slice(seq).map((e) => e.body);
    assert.ok(logged.kind === "suppression-added" && !more.length);
    assert.equal((await reconcile(r, FOUNDER)).ok, true);
    assert.deepEqual(await inForce(r), [old, logged.suppressionId].sort());
    assert.deepEqual([await caseCount(r), await stageOf(r, later), await permissions()], [0, "received", permissionsBefore]);
    await byCase("all")(r, later);
    const again = await ownRecord(w, r, seq + 1, "all", "withdrawal");
    await confirmLiftAgain(r, old);
    assert.deepEqual(await inForce(r), [logged.suppressionId, again].sort());
    assert.deepEqual([await caseCount(r), await stageOf(r, later)], [1, "withdrawn"]);
  });
}

closingTest("repeated opt-out: the same form three times in a row and five at once: one record and one event each, and each needs its own lift", async () => {
  const w = await keptWorld();
  const id = await samePerson(w.store);
  for (let i = 0; i < 3; i++) {
    await byCase("outreach")(w.store, id);
  }
  await Promise.all(Array.from({ length: 5 }, () => byCase("outreach")(w.store, id)));
  const all = await inForce(w.store);
  const log = w.log();
  assert.deepEqual([all.length, eventKinds(log), await caseCount(w.store)], [8, Array(8).fill("suppression-added"), 8], "a case opens each time too, as before");
  assert.deepEqual(log.flatMap((e) => (e.body.kind === "suppression-added" ? [e.body.suppressionId] : [])).sort(), all);
  assert.deepEqual(verifyChain(EMPTY_HEAD, log), await w.store.protectiveHead());
  for (const [i, s] of all.entries()) {
    assert.equal(await contact(w.store, id, "follow-up"), "suppressed");
    await lowerPanelLift(w.store, s);
    assert.deepEqual(await inForce(w.store), all.slice(i + 1), "that one only");
  }
  assert.equal(await contact(w.store, id, "follow-up"), "allowed");
});

closingTest("repeated opt-out: the same stage change submitted twice at once: one is refused, and there is one record", async () => {
  const w = await keptWorld();
  const id = await samePerson(w.store);
  const { version } = await w.store.read((tx) => tx.require("prospects", id));
  const submit = () => w.store.transaction((tx) => void transitionStage(tx, OPERATOR, id, version, { to: "withdrawn", blockedReason: null }));
  const refused = (await Promise.allSettled([submit(), submit()])).flatMap((x) => (x.status === "rejected" ? [x.reason] : []));
  assert.ok(refused.length === 1 && refused[0] instanceof StoreError && refused[0].code === "version-conflict", refused.map(String).join("; "));
  assert.deepEqual(await inForce(w.store), [await ownRecord(w, w.store, 0, "all", "withdrawal")]);
});

closingTest("repeated opt-out: its own lift ends it, by its id only; after recovery that lift waits under that id", async () => {
  const { w, r, id, old, beforeOptOut, seq } = await waitingFor(onPage("outreach"));
  await onPage("outreach")(r, id);
  const own = await ownRecord(w, r, seq, "outreach", "withdrawal");
  await lowerPanelLift(r, own);
  assert.deepEqual([await inForce(r), await waitingLifts(r)], [[old], [old]]);
  const last = w.log().at(-1)!.body;
  assert.ok(last.kind === "suppression-lifted" && last.suppressionId === own);
  const c = await w.restore(beforeOptOut);
  assert.deepEqual((await reconcile(c, FOUNDER)).pendingLifts.sort(), [old, own].sort());
  assert.deepEqual([await inForce(c), await waitingLifts(c)], [[old, own].sort(), [old, own].sort()]);
  await confirmLiftAgain(c, own);
  assert.deepEqual([await inForce(c), await waitingLifts(c)], [[old], [old]]);
});

closingTest("repeated opt-out: an old lift that commits during the opt-out, an opt-out that commits during the lift, or both at once: the new record is in force", async (closePools) => {
  for (const [button, lift] of LIFTS) {
    for (const order of ["lift during opt-out", "opt-out during lift", "at once"]) {
      const { w, r, id, old, seq } = await waitingFor(onPage("outreach"));
      if (order === "lift during opt-out") {
        w.hook.during = () => lift(r, old);
        await byCase("outreach")(r, id);
      } else if (order === "opt-out during lift") {
        w.hook.during = () => byCase("outreach")(r, id);
        await lift(r, old);
      } else {
        await Promise.all([byCase("outreach")(r, id), lift(r, old)]);
      }
      const kinds = eventKinds(w.log().slice(seq));
      const liftFirst = ["suppression-lifted", "suppression-added"];
      const optOutFirst = ["suppression-added", "suppression-lifted"];
      assert.deepEqual(kinds, order === "lift during opt-out" || (order === "at once" && kinds[0] === "suppression-lifted") ? liftFirst : optOutFirst, `${button}, ${order}`);
      const left = await inForce(r);
      assert.ok(left.length === 1 && left[0] !== old, `${button}, ${order}`);
      assert.equal((await checkRecovery(r)).ok, true);
      await closePools();
    }
  }
});

closingTest("repeated opt-out: ledger replay, twice, with the old opt-out in the clone and with neither: in force, once; a ledger from before the repeat does not hold it", async () => {
  const { w, r, id, old, beforeOptOut, beforeLift, seq } = await waitingFor(onPage("all"));
  const earlier = await r.read((tx) => buildLedger(tx));
  await byCase("all")(r, id);
  const own = await ownRecord(w, r, seq, "all", "withdrawal");
  await confirmLiftAgain(r, old);
  const ledger = await r.read((tx) => buildLedger(tx));
  for (const [copy, restored, waiting] of [[beforeLift, 1, [old]], [beforeOptOut, 2, []]] as const) {
    const c = await w.restoreWithoutLog(copy);
    assert.deepEqual(await c.transaction((tx) => replayLedger(tx, FOUNDER, ledger)), { erased: 0, suppressionsRestored: restored, liftsToConfirm: waiting.length });
    assert.deepEqual(await c.transaction((tx) => replayLedger(tx, FOUNDER, ledger)), { erased: 0, suppressionsRestored: 0, liftsToConfirm: 0 });
    assert.deepEqual((await suppressionRows(c)).map((s) => s.id).sort(), [old, own].sort(), "nothing extra");
    assert.deepEqual([await inForce(c), await waitingLifts(c)], [[...waiting, own].sort(), waiting]);
    if (waiting.length) {
      await confirmLiftAgain(c, old);
    }
    assert.deepEqual([await inForce(c), await blockedPurposes(c, (await suppressionRow(c, own)).emailKey)], [[own], BLOCKED_BY.all]);
  }
  // A limit, recorded and not approved: it must be entered again by hand.
  const late = await w.restoreWithoutLog(beforeLift);
  await late.transaction((tx) => replayLedger(tx, FOUNDER, earlier));
  assert.deepEqual(await inForce(late), [old]);
});

closingTest("repeated opt-out: no new grant: a reviewer is refused on every route, and the scheduled worker on a case or a stage change; nothing changes", async () => {
  const { w, r, id, old, seq } = await waitingFor(onPage("outreach"));
  const state = await records(r);
  for (const [actor, act, capability] of [
    [REVIEWER, onPage("outreach"), "manage-suppression"],
    [REVIEWER, byCase("outreach"), "edit-relationships"],
    [REVIEWER, byStage("withdrawn"), "edit-relationships"],
    [SYSTEM, byCase("outreach"), "edit-relationships"],
    [SYSTEM, byStage("suppressed"), "edit-relationships"],
  ] as const) {
    await assert.rejects(act(r, id, actor), (e) => e instanceof AccessDenied && e.capability === capability);
  }
  assert.deepEqual([await records(r), w.log().length, await inForce(r)], [state, seq, [old]]);
});

closingTest("repeated opt-out: unchanged: a person without an address gets no record; different scopes make two; an erasure without keeping lifts nothing", async () => {
  const w = await keptWorld();
  const noAddress = await w.store.transaction((tx) => {
    const id = person(tx, 4);
    const p = tx.require("prospects", id);
    editProspect(tx, OPERATOR, id, p.version, { displayName: p.displayName, email: null, organizationName: null, region: null, priority: p.priority, nextAction: null, nextActionDue: null, ownerId: null });
    return id;
  });
  await onPage("all")(w.store, noAddress);
  assert.deepEqual([await suppressionRows(w.store), w.log()], [[], []]);

  const id = await samePerson(w.store);
  await onPage("newsletter")(w.store, id);
  await onPage("outreach")(w.store, id);
  await byCase("all")(w.store, id);
  const rows = await suppressionRows(w.store);
  assert.deepEqual(rows.map((s) => s.scope).sort(), ["all", "newsletter", "outreach"]);
  await eraseWithoutKeeping(w.store, id);
  assert.deepEqual(await suppressionRows(w.store), rows);
});
