// REHEARSAL ONLY (decision 63). Started by rehearsal-capture.mjs, which it
// does not trust.
//
// The two capture steps that need the application's own code: a session for
// the second fictitious founder (createSession), and the one signed test
// record that the application must answer with "notice-changed" (signGate).
// It takes no argument and accepts three fixed requests over the private
// channel of the process that started it. Before it loads any application
// code, and again before each request, it checks the run, the settings, the
// database, the identities and the log for itself, and exits with code 2 if
// any of them is not the rehearsal's. Started by itself, it does nothing.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { APPROVER, DATABASE, FIXED_SETTINGS, MARKER_FILE, MARKER_OBJECT, RUN_DIR_PREFIX, RUN_DIR_VARIABLE, RUN_SETTINGS, TEST_PERSON, VIEWER, markerText } from "./rehearsal-capture.mjs";

const REQUESTS = ["fresh-session", "stale-session", "notice-changed-record"] as const;
type Request = (typeof REQUESTS)[number];

const env = process.env;
const fixed: Record<string, string> = FIXED_SETTINGS;
const hex = (v: string | undefined) => /^[a-f0-9]{64}$/.test(v ?? "");
const canonical = (p: string) => fs.realpathSync.native(p).toLowerCase();

class Refused extends Error {}
function need(ok: unknown, what: string): asserts ok {
  if (!ok) {
    throw new Refused(what);
  }
}

function checkSettings(): { runDir: string; port: number } {
  for (const [name, value] of Object.entries(fixed)) {
    need(env[name] === value, `${name} is not the rehearsal's`);
  }
  for (const name of Object.keys(env)) {
    need(!/^(FLIGHT_DECK|AWS)_/i.test(name) || name in fixed || RUN_SETTINGS.includes(name), `${name} is not a rehearsal setting`);
  }
  for (const name of ["FLIGHT_DECK_EMAIL_HASH_PEPPER", "FLIGHT_DECK_SESSION_SECRET", "FLIGHT_DECK_WORKER_TOKEN", "FLIGHT_DECK_MONITOR_TOKEN", "FLIGHT_DECK_COGNITO_CLIENT_SECRET"]) {
    need(hex(env[name]), `${name} is not one the rehearsal generated`);
  }
  need(/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(env.FLIGHT_DECK_PROTECTIVE_ENDPOINT ?? ""), "the log is not on loopback");
  const db = new RegExp(`^postgresql://fd_owner:[a-f0-9]{64}@localhost:(\\d{1,5})/${DATABASE}\\?sslmode=verify-full$`).exec(env.FLIGHT_DECK_DATABASE_URL ?? "");
  need(db, "the database address is not the rehearsal's");
  const runDir = env[RUN_DIR_VARIABLE] ?? "";
  need(path.isAbsolute(runDir) && fs.existsSync(runDir), "there is no run folder");
  need(path.basename(runDir).startsWith(RUN_DIR_PREFIX) && canonical(path.dirname(runDir)) === canonical(os.tmpdir()), "the run folder is not a rehearsal's");
  return { runDir, port: Number(db[1]) };
}

function readLogMarker(): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = http.get(`${env.FLIGHT_DECK_PROTECTIVE_ENDPOINT}/${MARKER_OBJECT}`, { agent: false, timeout: 5000 }, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (c: string) => (data += c));
      res.on("end", () => (res.statusCode === 200 ? resolve(data) : reject(new Refused("the log does not carry the run's marker"))));
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => reject(new Refused("the log does not answer")));
  });
}

async function checkEverything(): Promise<void> {
  const { runDir, port } = checkSettings();
  const markerFile = path.join(runDir, MARKER_FILE);
  need(fs.existsSync(markerFile), "the run folder does not carry the marker");
  const marker = fs.readFileSync(markerFile, "utf8");
  let run = "";
  try {
    run = String((JSON.parse(marker) as { run?: unknown }).run);
  } catch {}
  need(hex(run) && marker === markerText(run, env.FLIGHT_DECK_SESSION_SECRET!), "the marker does not match the session secret");
  need((await readLogMarker()) === marker, "the log carries a different marker");
  need(env.FLIGHT_DECK_DATABASE_CA_PEM === fs.readFileSync(path.join(runDir, "tls", "server.crt"), "utf8"), "the database certificate is not the run's");

  const client = new pg.Client({ connectionString: env.FLIGHT_DECK_DATABASE_URL!.replace(/\?.*$/, ""), ssl: { ca: env.FLIGHT_DECK_DATABASE_CA_PEM, rejectUnauthorized: true }, connectionTimeoutMillis: 5000, statement_timeout: 10_000 });
  client.on("error", () => undefined);
  try {
    await client.connect().catch(() => need(false, "the database does not answer over verified TLS"));
    const { rows } = await client.query(
      `select current_setting('data_directory') as dir, host(inet_server_addr()) as addr, inet_server_port() as port, current_database() as name,
              (select ssl from pg_stat_ssl where pid = pg_backend_pid()) as tls,
              (select shobj_description(oid, 'pg_database') from pg_database where datname = current_database()) as marker`,
    );
    const f = rows[0];
    need(f.marker === marker, "the database carries a different marker, or none");
    need(canonical(f.dir) === canonical(path.join(runDir, "data")), "the database's files are not in the run folder");
    need(["127.0.0.1", "::1"].includes(f.addr) && f.port === port && f.name === DATABASE && f.tls === true, "the database is not the rehearsal's");
    const operators = (await client.query("select id, email, cognito_sub, role, active from fd_operators order by email")).rows;
    need(JSON.stringify(operators.map((o) => o.email)) === JSON.stringify([VIEWER.email, APPROVER.email].sort()), "the operators are not the two fictitious founders");
    const viewer = operators.find((o) => o.email === VIEWER.email);
    need(viewer.id === VIEWER.id && viewer.cognito_sub === VIEWER.subject && viewer.role === "founder" && viewer.active === true, "the second fictitious founder is not as created");
    const people = (await client.query("select doc->>'displayName' as name, doc->>'email' as email from fd_prospects")).rows;
    need(people.length === 1 && people[0].name === TEST_PERSON.name && people[0].email === TEST_PERSON.email, "the only relationship is not the rehearsal's test person");
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function loadApplication() {
  const [gates, identity, pool, config] = await Promise.all([
    import("../../src/lib/flightDeck/gates"),
    import("../../src/lib/flightDeck/identity"),
    import("../../src/lib/flightDeck/postgres/pool"),
    import("../../src/lib/flightDeck/config"),
  ]);
  return { ...gates, ...identity, ...pool, ...config };
}

async function answer(app: Awaited<ReturnType<typeof loadApplication>>, request: Request): Promise<string> {
  const pool = app.createPool(env.FLIGHT_DECK_DATABASE_URL!, { ca: env.FLIGHT_DECK_DATABASE_CA_PEM ?? null, max: 1, applicationName: "flight-deck-rehearsal-capture" });
  try {
    // No protective log is given: nothing here may write a protective event.
    const store = new app.PostgresIdentityStore(pool, { requireJournal: true });
    const now = new Date();
    if (request !== "notice-changed-record") {
      return await store.createSession(VIEWER.id, now, request === "fresh-session" ? now : new Date(now.getTime() - 3 * app.APPROVAL_FRESHNESS_MS));
    }
    // Every field is fixed here. The notice version is no notice's, so the
    // record cannot be valid for the public form, nor, being filed for it,
    // for the console.
    const noticeVersion: string = "TEST RECORD - not a notice version";
    need(noticeVersion !== app.PRIVACY_NOTICE_VERSION, "the test notice version is in use");
    const record = app.signGate(env.FLIGHT_DECK_SESSION_SECRET!, {
      v: 1,
      gate: "public-form",
      operatorId: VIEWER.id,
      providerSubject: VIEWER.subject,
      authTime: now.toISOString(),
      approvedAt: now.toISOString(),
      statement: "TEST RECORD of the synthetic rehearsal. It approves nothing, and no founder approved it.",
      noticeVersion,
      writtenApprovalRef: "TEST RECORD - there is no written authorization",
    });
    const verdict = async (gate: "console" | "public-form") => {
      const v = await app.verifyGate({ gate, approvedBy: VIEWER.id, approvedAt: now.toISOString(), detail: { record } }, env.FLIGHT_DECK_SESSION_SECRET!, store);
      return v.ok ? "valid" : v.reason;
    };
    need((await verdict("public-form")) === "notice-changed" && (await verdict("console")) === "wrong-gate", "the test record is not refused as expected");
    return record;
  } finally {
    await pool.end();
  }
}

// Refusals name what was wrong, never a value.
const reason = (e: unknown) => (e instanceof Refused ? e.message : "unexpected failure");
function stop(why: string): void {
  if (process.send && process.connected) {
    process.send({ refused: why }, () => process.exit(2));
  } else {
    process.exit(2);
  }
}

async function main() {
  if (!process.send || process.argv.length !== 2) {
    console.error("rehearsal only: started by the production rehearsal, without arguments");
    stop("started without the rehearsal's channel, or with an argument");
    return;
  }
  // One at a time; the first refusal ends the process.
  let work: Promise<void> = Promise.resolve();
  try {
    await checkEverything();
    const app = await loadApplication();
    process.on("disconnect", () => process.exit(0));
    process.on("message", (m: unknown) => {
      work = work.then(async () => {
        const request = (m as { request?: unknown } | null)?.request;
        const keys = m && typeof m === "object" ? Object.keys(m) : [];
        need(keys.length === 1 && REQUESTS.includes(request as Request), "unknown request");
        await checkEverything();
        process.send!({ value: await answer(app, request as Request) });
      }).catch((e) => stop(reason(e)));
    });
    process.send({ ready: true });
  } catch (e) {
    stop(reason(e));
  }
}

void main();
