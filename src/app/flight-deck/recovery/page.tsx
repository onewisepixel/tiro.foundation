import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/flight-deck/client";
import { Badge, Notice, PageTitle, Return, Section } from "@/components/flight-deck/ui";
import { checkRecovery } from "@/lib/flightDeck/recovery";
import { getActor, getConsoleRuntime } from "@/lib/flightDeck/runtime";
import { reconcileAction } from "../actions";

// The only console page served while recovery is unverified (guard.ts).
// It shows the recovery status and nothing else: no names, no records, no
// counts, so an unverified (possibly restored) copy exposes nothing.
const REASON: Record<string, string> = {
  "journal-ahead": "the database is missing protective decisions the log holds (after a restore, or an interrupted write)",
  "restore-in-progress": "this database is a restored copy and has not yet been checked against the log",
  "journal-mismatch": "the database's latest protective decision does not match the log. Check that this copy points at the right log, then verify",
  "journal-integrity": "the protective log failed its integrity check. A founder must investigate before recovery can run (operations.md §6)",
  "sink-unavailable": "the protective log cannot be reached, so this database cannot be checked",
};

// Who can attempt to resolve the lock, and what must be fixed first
// (decision 62). The scheduled worker attempts only journal-ahead and
// restore-in-progress (worker.ts), and the local demo has no worker. A
// reason this page does not know gets no guidance.
function guidanceFor(reason: string, localDemo: boolean, role: string | null): string | null {
  const demo = localDemo ? "This demo has no scheduled worker. " : "";
  let founder: string;
  let other: string;
  switch (reason) {
    case "journal-ahead":
    case "restore-in-progress":
      founder = localDemo
        ? `${demo}You can attempt verification now with “Verify and replay now”.`
        : "The scheduled worker can attempt this on its next run, if its schedule is on. You can attempt it now with “Verify and replay now”. Neither attempt is guaranteed to succeed.";
      other = localDemo
        ? `${demo}Only a founder can attempt verification.`
        : "Only a founder, or the scheduled worker if its schedule is on, can attempt this. Neither attempt is guaranteed to succeed.";
      break;
    case "journal-mismatch":
      founder = `${demo}Once this copy points at the right log, you can attempt verification with “Verify and replay now”.`;
      other = `${demo}Once this copy points at the right log, only a founder can attempt verification.`;
      break;
    case "sink-unavailable":
      founder = `${demo}When the log can be reached again, reload this page. If it is still locked, you can attempt verification with “Verify and replay now”.`;
      other = `${demo}When the log can be reached again, reload this page. If it is still locked, only a founder can attempt verification from this page.`;
      break;
    case "journal-integrity":
      founder = "Investigate the protective log before attempting recovery (operations.md §6). “Verify and replay now” does not replace that investigation, and it can fail again.";
      other = "Only a founder can investigate this and then attempt recovery.";
      break;
    default:
      return null;
  }
  if (!role) {
    return "Sign in to see who can act on this lock. No records are shown here.";
  }
  return role === "founder" ? founder : other;
}

export default async function RecoveryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const rt = await getConsoleRuntime();
  if (!rt) {
    notFound();
  }
  const params = await searchParams;
  const actor = await getActor(rt);
  const status = await checkRecovery(rt.store).catch(() => null);
  const reason = status && !status.ok ? status.reason : status ? null : "sink-unavailable";
  const guidance = reason ? guidanceFor(reason, rt.mode === "local-demo", actor?.role ?? null) : null;

  return (
    <div className="max-w-3xl">
      <PageTitle eyebrow="Flight Deck · recovery" title={reason ? "Locked until recovery is verified" : "Recovery verified"}>
        Opt-outs, erasures, and operator changes are kept in a log outside the database. Until this database has been checked against that log, Flight Deck shows no records and
        contacts no one.
      </PageTitle>
      <Notice params={params} />
      <Section title="Status">
        <p className="fd-lock mb-4">
          {reason ? (
            <Badge tone="blocked" glyph="■">
              Locked: {REASON[reason] ?? reason}
            </Badge>
          ) : (
            <Badge tone="done" glyph="✓">
              Verified: the database matches the protective log
            </Badge>
          )}
        </p>
        {guidance ? <p className="mb-4">{guidance}</p> : null}
        {reason && actor?.role === "founder" ? (
          <form action={reconcileAction}>
            <Return to="/flight-deck/recovery" />
            {rt.identity ? <p className="fd-consequence">If verification clears a recovery lock, everyone is signed out, you included, and signs in again.</p> : null}
            <SubmitButton tone="primary">Verify and replay now</SubmitButton>
          </form>
        ) : null}
        {!actor ? (
          <Link href="/flight-deck/sign-in" className="fd-button">
            Sign in
          </Link>
        ) : !reason ? (
          <Link href="/flight-deck" className="fd-button">
            Go to the console
          </Link>
        ) : null}
      </Section>
    </div>
  );
}
