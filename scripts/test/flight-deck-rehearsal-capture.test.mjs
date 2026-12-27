// Decision 63 (R12): the negative tests of the rehearsal's output override
// and capture step. Synthetic data only; no production build, no network.
// Everything is written under the system's temporary folder and removed.
//
// The output override, and so most of this file, is Windows only. Needs
// openssl for the throwaway PostgreSQL (found beside Git if not on PATH).
//
//   node --test scripts/test/flight-deck-rehearsal-capture.test.mjs
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes, randomInt } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { startFakeS3 } from "../flight-deck/fake-s3.mjs";
import {
  APPROVER,
  BROWSERS,
  CONTROL_PAGE,
  CONFINE_SOURCE,
  DATABASE,
  FIXED_SETTINGS,
  HOST,
  MARKER_FILE,
  MARKER_OBJECT,
  ORIGIN,
  RUN_DIR_VARIABLE,
  STATES,
  VIEWER,
  assertGuarded,
  browserArguments,
  concludeCapture,
  connectionFor,
  createRelay,
  expectedImages,
  findSecret,
  guardEntryIsFatal,
  judgeInvocation,
  judgePage,
  judgeRequest,
  markerText,
  openOutput,
  proveIsolation,
  repositoryDirectories,
  runMatrix,
  startBrowser,
  startConfinement,
  startFixtureHelper,
  startGuard,
  verifyOwnDatabase,
  verifySettings,
  withFixtures,
} from "../flight-deck/rehearsal-capture.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const windows = process.platform === "win32";
const onWindows = { skip: windows ? false : "REHEARSAL_OUT is refused on this platform" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "fd-r12-test-")));
after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
let n = 0;
const folder = (...names) => {
  const dir = path.join(base, `t${++n}`);
  fs.mkdirSync(dir);
  for (const x of names) fs.mkdirSync(path.join(dir, x), { recursive: true });
  return dir;
};
const attemptValue = (fn) => {
  try {
    return fn();
  } catch {
    return null;
  }
};
// Every file below a folder, links not followed.
const files = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).replaceAll("\\", "/")).sort();
const junction = (at, to) => fs.symlinkSync(to, at, "junction");
const quiet = { stdio: "ignore", windowsHide: true };

// Another program on the machine, trying to redirect the output: renames,
// junctions set on an existing folder in place, and unusual reparse tags. It
// answers over the output helper's own protocol, so startConfinement starts it.
const ATTACKER = String.raw`
using System; using System.IO; using System.Runtime.InteropServices; using System.Text; using System.Threading; using Microsoft.Win32.SafeHandles;
public static class FdConfine {
  [StructLayout(LayoutKind.Sequential)] struct IOSB { public IntPtr Status, Information; }
  [DllImport("ntdll.dll")] static extern int NtSetInformationFile(SafeFileHandle h, out IOSB io, byte[] b, int len, int cls);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern SafeFileHandle CreateFileW(string p, uint access, uint share, IntPtr sa, uint disp, uint flags, IntPtr t);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool MoveFileExW(string a, string b, uint f);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateDirectoryW(string a, IntPtr sa);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool RemoveDirectoryW(string a);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool DeviceIoControl(SafeFileHandle h, uint code, byte[] inb, int inl, IntPtr outb, int outl, out int ret, IntPtr ov);
  static int Control(string p, uint code, byte[] b) {
    using (SafeFileHandle h = CreateFileW(p, 0x100, 7, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero)) {
      int r; if (h.IsInvalid) return Marshal.GetLastWin32Error();
      return DeviceIoControl(h, code, b, b.Length, IntPtr.Zero, 0, out r, IntPtr.Zero) ? 0 : Marshal.GetLastWin32Error();
    }
  }
  static int Junction(string p, string target) {
    byte[] s = Encoding.Unicode.GetBytes("\\??\\" + target), q = Encoding.Unicode.GetBytes(target); int len = s.Length + q.Length + 4; byte[] b = new byte[16 + len];
    BitConverter.GetBytes(0xA0000003u).CopyTo(b, 0); BitConverter.GetBytes((ushort)(8 + len)).CopyTo(b, 4); BitConverter.GetBytes((ushort)s.Length).CopyTo(b, 10);
    BitConverter.GetBytes((ushort)(s.Length + 2)).CopyTo(b, 12); BitConverter.GetBytes((ushort)q.Length).CopyTo(b, 14); s.CopyTo(b, 16); q.CopyTo(b, 18 + s.Length);
    return Control(p, 0x900A4, b);
  }
  static int Tag(string p, uint tag, bool clear) {
    bool ms = (tag & 0x80000000u) != 0; byte[] b = new byte[(ms ? 8 : 24) + (clear ? 0 : 4)];
    BitConverter.GetBytes(tag).CopyTo(b, 0); if (!clear) BitConverter.GetBytes((ushort)4).CopyTo(b, 4);
    if (!ms) new Guid("0a0b0c0d-0000-4000-8000-000000000001").ToByteArray().CopyTo(b, 8);
    return Control(p, clear ? 0x900ACu : 0x900A4u, b);
  }
  static int Posix(string from, string to) {
    using (SafeFileHandle h = CreateFileW(from, 0x110080, 7, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero)) {
      if (h.IsInvalid) return Marshal.GetLastWin32Error();
      byte[] n = Encoding.Unicode.GetBytes("\\??\\" + to), b = new byte[24 + n.Length]; IOSB io;
      BitConverter.GetBytes(3).CopyTo(b, 0); BitConverter.GetBytes(n.Length).CopyTo(b, 16); n.CopyTo(b, 20);
      return NtSetInformationFile(h, out io, b, b.Length, 65);
    }
  }
  static int One(string[] a) {
    switch (a[0]) {
      case "rename": return MoveFileExW(a[1], a[2], 0) ? 0 : Marshal.GetLastWin32Error();
      case "posix": return Posix(a[1], a[2]);
      case "junction": return Junction(a[1], a[2]);
      case "tag": return Tag(a[1], Convert.ToUInt32(a[2], 16), false);
      case "untag": return Tag(a[1], Convert.ToUInt32(a[2], 16), true);
    }
    return -1;
  }
  // For a while: rename each path into the checkout and leave a junction to
  // the checkout in its place, or point the path itself at the checkout.
  static string Loop(string[] a) {
    int end = Environment.TickCount + int.Parse(a[0]), renamed = 0, pointed = 0, tries = 0; string to = a[1];
    while (Environment.TickCount - end < 0) for (int i = 3; i < a.Length; i++) {
      tries++;
      if (a[2] != "rename" && Directory.Exists(a[i]) && Junction(a[i], to) == 0) pointed++;
      if (a[2] == "rename" && MoveFileExW(a[i], to + "\\moved", 0)) {
        renamed++; if (CreateDirectoryW(a[i], IntPtr.Zero)) Junction(a[i], to);
        Thread.Sleep(1); RemoveDirectoryW(a[i]); while (!MoveFileExW(to + "\\moved", a[i], 0) && Environment.TickCount - end < 3000) Thread.Sleep(1);
      }
    }
    return tries + "," + renamed + "," + pointed;
  }
  public static void Serve() {
    Console.Out.WriteLine("READY"); Console.Out.Flush();
    for (string line; (line = Console.In.ReadLine()) != null; ) {
      string reply; string[] a = line.Split('\t'); Func<int, string> text = delegate(int i) { return Encoding.UTF8.GetString(Convert.FromBase64String(a[i])); };
      try {
        string[] args = text(3).Split('\n');
        if (text(2) == "loop") reply = Loop(args);
        else { StringBuilder all = new StringBuilder(); foreach (string l in args) all.Append(all.Length == 0 ? "" : ",").Append(One(l.Split('|'))); reply = all.ToString(); }
        reply = "OK\t" + reply;
      } catch (Exception e) { reply = "ERR\t" + e.Message; }
      Console.Out.WriteLine(reply); Console.Out.Flush();
    }
  }
}
`;
async function startAttacker() {
  const a = await startConfinement(ATTACKER);
  return {
    // Each action is [name, path, argument]; the answers are 0 for success.
    act: async (...actions) => (await a.open("act", actions.map((x) => x.join("|")))).split(",").map(Number),
    loop: async (ms, to, how, paths) => {
      const [tries, renamed, pointed] = (await a.open("loop", [ms, to, how, ...paths].map(String))).split(",").map(Number);
      return { tries, renamed, pointed };
    },
    stop: a.stop,
  };
}
// Runs jobs a few at a time.
async function pool(size, jobs) {
  const left = [...jobs];
  await Promise.all(Array.from({ length: size }, async () => {
    while (left.length) await left.shift()();
  }));
}
// Reparse tags that are neither a symbolic link nor a junction: a vendor's
// own, WSL's link, a container layer, a projected folder. (A cloud file's tag
// is seen the same way, but cannot be taken off again to clean up.)
const UNUSUAL_TAGS = { vendor: "00000A5A", "vendor, for folders": "10000A5A", "WSL link": "A000001D", container: "80000018", projected: "9000001C" };

// A small repository with a second worktree, to stand for this one.
function repository() {
  const dir = folder("repo");
  const repo = path.join(dir, "repo");
  const git = (...a) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@rehearsal.invalid", ...a], { cwd: repo, ...quiet });
  git("init", "-q");
  fs.mkdirSync(path.join(repo, "docs/flight-deck/screens"), { recursive: true });
  fs.writeFileSync(path.join(repo, "docs/flight-deck/screens/production-rehearsal.json"), "{}");
  git("add", ".");
  git("commit", "-qm", "x");
  git("worktree", "add", "-q", path.join(dir, "second"));
  return { dir, repo, second: path.join(dir, "second") };
}

describe("arguments and output, judged before anything is written", () => {
  const judge = (root, out, argv = [], more = {}) => judgeInvocation({ argv, env: { ...process.env, REHEARSAL_OUT: out, ...more }, root });

  test("no argument and no REHEARSAL_OUT is the default, on every platform", () => {
    const env = { ...process.env };
    delete env.REHEARSAL_OUT;
    for (const platform of ["win32", "linux", "darwin"]) assert.deepEqual(judgeInvocation({ argv: [], env, root: "/nowhere", platform }), { refusal: null, output: null, capture: false });
    assert.match(judgeInvocation({ argv: ["--capture"], env, root: ROOT }).refusal, /needs REHEARSAL_OUT/);
  });

  test("REHEARSAL_OUT is refused on every other platform, before Git or the file system is asked", () => {
    for (const platform of ["linux", "darwin", "freebsd"]) {
      for (const argv of [[], ["--capture"]]) {
        const r = judgeInvocation({ argv, env: { REHEARSAL_OUT: "/tmp/new" }, root: "/does/not/exist", platform });
        assert.match(r.refusal, /only on Windows/);
        assert.equal(r.output, null);
      }
    }
  });

  test("unknown, misspelled or repeated arguments are refused", () => {
    for (const argv of [["--captures"], ["--Capture"], ["-capture"], ["--capture=1"], ["--capture", "--capture"], ["--capture", "x"], [""], ["--help"]]) {
      assert.match(judgeInvocation({ argv, env: {}, root: ROOT }).refusal, /unknown argument/, JSON.stringify(argv));
    }
  });

  test("each unsafe output directory is refused, and nothing is written", onWindows, () => {
    const { dir, repo, second } = repository();
    const free = path.join(dir, "free");
    fs.mkdirSync(path.join(free, "full"), { recursive: true });
    fs.writeFileSync(path.join(free, "full", "x"), "x");
    fs.writeFileSync(path.join(free, "file"), "x");
    fs.mkdirSync(path.join(free, "real", "inner"), { recursive: true });
    junction(path.join(free, "link"), path.join(free, "real", "inner"));
    junction(path.join(free, "parent-link"), path.join(free, "real"));
    junction(path.join(free, "into-repo"), repo);
    fs.mkdirSync(path.join(free, "a rather long folder name"));
    const before = files(dir);
    const cases = {
      "empty value": "",
      relative: "out",
      "drive-relative": "C:out",
      "rooted without a drive": "\\out",
      "network path": "\\\\localhost\\c$\\out",
      "device path": `\\\\?\\${free}\\new`,
      "a drive": "C:\\",
      "'..' segment": `${free}\\x\\..\\new`,
      "'.' segment": `${free}\\.\\new`,
      "doubled separator": `${free}\\\\new`,
      "alternate data stream": `${free}\\new:stream`,
      "trailing dot": `${free}\\new.`,
      "trailing space": `${free}\\new `,
      "device name": `${free}\\NUL`,
      "device name with extension": `${free}\\com1.txt`,
      "not empty": path.join(free, "full"),
      "a file": path.join(free, "file"),
      "below a file": path.join(free, "file", "new"),
      "missing parent": path.join(free, "none", "new"),
      "a junction": path.join(free, "link"),
      "below a junction": path.join(free, "parent-link", "new"),
      "a junction to the repository": path.join(free, "into-repo", "new"),
      "the repository": repo,
      "the repository in other letter case": repo.toUpperCase(),
      "inside the repository": path.join(repo, "new"),
      "with forward slashes": `${repo.replaceAll("\\", "/")}/new`,
      "around the repository": dir,
      "another worktree": second,
      "inside another worktree": path.join(second, "new"),
      "the Git directory": path.join(repo, ".git"),
      "inside the Git directory": path.join(repo, ".git", "new"),
      "protected evidence": path.join(repo, "docs/flight-deck/screens"),
      "inside protected evidence": path.join(repo, "docs/flight-deck/screens/new"),
    };
    // Volumes may have short names switched off; the test then has no case.
    const short = spawnSync("cmd.exe", ["/d", "/c", `for %I in ("${path.join(free, "a rather long folder name")}") do @echo %~sI`], { encoding: "utf8", windowsVerbatimArguments: true, windowsHide: true }).stdout.trim();
    if (/~\d/.test(path.basename(short))) cases["a short name"] = `${short}\\new`;
    for (const [name, out] of Object.entries(cases)) {
      const r = judge(repo, out);
      assert.ok(r.refusal, `${name} was accepted: ${out}`);
      assert.equal(r.output, null, name);
    }
    assert.deepEqual(files(dir), before);
    assert.equal(judge(repo, path.join(free, "new")).refusal, null, "a safe new directory is accepted");
    assert.equal(fs.existsSync(path.join(free, "new")), false, "judging creates nothing");
  });

  test("every kind of reparse point is refused here, as the directory or above it, though lstat calls some of them folders", onWindows, async () => {
    const { dir, repo } = repository();
    const attacker = await startAttacker();
    const tagged = Object.entries(UNUSUAL_TAGS).map(([name, tag], i) => ({ name, tag, at: path.join(dir, `tagged-${i}`) }));
    for (const t of tagged) fs.mkdirSync(t.at);
    try {
      assert.deepEqual(await attacker.act(...tagged.map((t) => ["tag", t.at, t.tag])), tagged.map(() => 0));
      const unnoticed = tagged.filter((t) => attemptValue(() => fs.lstatSync(t.at).isDirectory()));
      assert.ok(unnoticed.length, "lstat noticed every tag, so this test proves less than it says");
      for (const t of tagged) for (const out of [t.at, path.join(t.at, "new"), path.join(t.at, "a", "new")]) assert.match(judge(repo, out).refusal, /reparse point/, `${t.name}: ${out}`);
    } finally {
      const cleared = await attacker.act(...tagged.map((t) => ["untag", t.at, t.tag]));
      await attacker.stop();
      assert.deepEqual(cleared, tagged.map(() => 0));
    }
  });

  test("a name too long, or not valid Unicode, is refused; a path beyond 260 characters works", onWindows, async () => {
    const { dir, repo } = repository();
    assert.ok(judge(repo, path.join(dir, "x".repeat(256))).refusal);
    assert.ok(judge(repo, `${dir}\\\ud800`).refusal);
    const long = path.join(dir, "y".repeat(120), "z".repeat(120));
    fs.mkdirSync(long, { recursive: true });
    const judged = judge(repo, path.join(long, "new"));
    assert.equal(judged.refusal, null);
    const o = await openOutput(judged.output);
    await o.write("production-rehearsal.json", "{}");
    await o.close();
    assert.deepEqual(files(long), ["new/production-rehearsal.json"]);
  });

  test("this repository's own checkouts and Git directories are all refused", onWindows, () => {
    const dirs = repositoryDirectories(ROOT);
    assert.ok(dirs.length >= 2);
    for (const d of dirs) for (const out of [d, path.join(d, "new")]) assert.ok(judge(ROOT, out).refusal, out);
  });

  test("refused when Git cannot answer; inherited GIT_ variables do not mislead it", onWindows, () => {
    const plain = folder();
    assert.match(judge(plain, path.join(plain, "new")).refusal, /Git cannot list/);
    const { dir, repo } = repository();
    const other = repository();
    assert.ok(judge(repo, path.join(repo, "new"), [], { GIT_DIR: path.join(other.repo, ".git"), GIT_WORK_TREE: other.repo }).refusal);
    assert.equal(judge(repo, path.join(dir, "new"), [], { GIT_DIR: path.join(other.repo, ".git") }).refusal, null);
  });

  test("captures refuse inherited settings and changed tracked files, and record the commit", onWindows, () => {
    const { dir, repo } = repository();
    const out = path.join(dir, "new");
    for (const extra of [{ FLIGHT_DECK_AWS_ROLE_ARN: "arn:aws:iam::000000000000:role/x" }, { AWS_PROFILE: "x" }, { flight_deck_mode: "production" }]) assert.match(judge(repo, out, ["--capture"], extra).refusal, /inherited/);
    const good = judge(repo, out, ["--capture"]);
    assert.equal(good.refusal, null);
    assert.match(good.commit, /^[a-f0-9]{40}$/);
    fs.writeFileSync(path.join(repo, "docs/flight-deck/screens/production-rehearsal.json"), "{ }");
    assert.match(judge(repo, out, ["--capture"]).refusal, /tracked file/);
  });

  test("the script itself exits with 2, creates no folder and leaves the protected file alone", async () => {
    const copy = folder("scripts/flight-deck", "docs/flight-deck/screens", "temp");
    for (const f of ["rehearse-production.mjs", "rehearsal-capture.mjs", "rehearsal-capture-fixtures.ts", "fake-s3.mjs"]) fs.copyFileSync(path.join(ROOT, "scripts/flight-deck", f), path.join(copy, "scripts/flight-deck", f));
    junction(path.join(copy, "node_modules"), path.join(ROOT, "node_modules"));
    const evidence = path.join(copy, "docs/flight-deck/screens/production-rehearsal.json");
    fs.writeFileSync(evidence, '{"protected":true}');
    const stat = fs.statSync(evidence, { bigint: true });
    const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(REHEARSAL_OUT|TEMP|TMP|TMPDIR)$/i.test(k)));
    const temp = path.join(copy, "temp");
    const run = (argv, env) =>
      new Promise((resolve) => {
        const c = spawn(process.execPath, [path.join(copy, "scripts/flight-deck/rehearse-production.mjs"), ...argv], { cwd: copy, env: { ...clean, TEMP: temp, TMP: temp, TMPDIR: temp, ...env }, stdio: ["ignore", "pipe", "pipe"] });
        let text = "";
        c.stdout.on("data", (d) => (text += d));
        c.stderr.on("data", (d) => (text += d));
        c.on("close", (code) => resolve({ code, text }));
      });
    execFileSync("git", ["init", "-q"], { cwd: copy, ...quiet });
    const tagged = path.join(path.dirname(copy), `tagged-${n}`);
    fs.mkdirSync(tagged);
    const attacker = windows ? await startAttacker() : null;
    if (attacker) assert.deepEqual(await attacker.act(["tag", tagged, UNUSUAL_TAGS.container]), [0]);
    try {
      for (const built of [false, true]) {
        if (built) {
          fs.mkdirSync(path.join(copy, ".next"));
          fs.writeFileSync(path.join(copy, ".next/BUILD_ID"), "test");
        }
        const outcomes = await Promise.all([run(["--unknown"], {}), run(["--captrue"], {}), run(["--capture"], {}), run([], { REHEARSAL_OUT: "" }), run(["--capture"], { REHEARSAL_OUT: "" }), run([], { REHEARSAL_OUT: "relative" }), run([], { REHEARSAL_OUT: path.dirname(evidence) }), run([], { REHEARSAL_OUT: tagged }), run(["--capture"], { REHEARSAL_OUT: path.join(tagged, "new") })]);
        for (const o of outcomes) {
          assert.equal(o.code, 2, o.text);
          assert.match(o.text, /^Refused: /);
        }
        assert.deepEqual(fs.readdirSync(temp), []);
        const now = fs.statSync(evidence, { bigint: true });
        assert.equal(now.mtimeNs, stat.mtimeNs);
        assert.equal(fs.readFileSync(evidence, "utf8"), '{"protected":true}');
        if (windows) for (const o of outcomes.slice(-2)) assert.match(o.text, /reparse point/);
      }
    } finally {
      await attacker?.act(["untag", tagged, UNUSUAL_TAGS.container]);
      await attacker?.stop();
    }
  });
});

describe("output is confined to the held directory", onWindows, () => {
  const NAME = "production-rehearsal.json";
  // The same helper with only its hold taken away.
  const UNHELD = CONFINE_SOURCE.replace("HOLD_SHARE = 3u", "HOLD_SHARE = 7u").replace("HOLD_FILE = true", "HOLD_FILE = false");
  // For the controls of these tests only: the same, but creating relative to
  // the directory's handle, wherever the directory has gone; and a proof that
  // creates its by-name control through the junction. Both are what Calaf's
  // review rejected, and the tests must catch both.
  const replaced = (source, from, to) => {
    assert.equal(source.split(from).length, 2, "the source to change was not found");
    return source.replace(from, () => to);
  };
  const BY_HANDLE = replaced(UNHELD, `int s = Walk(Out.Path + "\\\\" + below, access`, "int s = Nt(Out.H, below, access");
  const PROOF_BY_NAME = replaced(CONFINE_SOURCE, `Step("before-follow");`, `Step("before-follow"); try { File.WriteAllBytes(Path.GetDirectoryName(through) + "\\\\by-name", new byte[0]); } catch (IOException) {} catch (UnauthorizedAccessException) {}`);
  const STEPS = ["before-verify", "before-create", "before-confirm", "before-write", "after-write"];
  const layout = () => {
    const dir = folder("parent/out", "checkout/out", "away");
    fs.writeFileSync(path.join(dir, "checkout", "existing"), "keep");
    fs.writeFileSync(path.join(dir, "checkout", "out", NAME), "keep");
    return { dir, out: path.join(dir, "parent", "out"), parent: path.join(dir, "parent"), checkout: path.join(dir, "checkout"), away: path.join(dir, "away") };
  };
  const untouched = (l) => {
    assert.deepEqual(files(l.checkout), ["existing", `out/${NAME}`], "a stray file is in the checkout");
    for (const f of files(l.checkout)) assert.equal(fs.readFileSync(path.join(l.checkout, f), "utf8"), "keep");
  };
  const attempt = (fn) => {
    try {
      fn();
      return true;
    } catch {
      return false;
    }
  };

  test("the control: creation by name does follow a junction", () => {
    const l = layout();
    fs.renameSync(l.out, path.join(l.away, "out"));
    junction(l.out, l.checkout);
    fs.closeSync(fs.openSync(path.join(l.out, "stray"), "wx"));
    assert.deepEqual(files(l.checkout), ["existing", `out/${NAME}`, "stray"]);
  });

  // Every path the output and its proof use, deepest first.
  const targets = (l) => ["\\.fd-rehearsal-proof\\decoy\\marker", "\\.fd-rehearsal-proof\\decoy", "\\.fd-rehearsal-proof\\away\\held", "\\.fd-rehearsal-proof\\away", "\\.fd-rehearsal-proof\\held\\inner", "\\.fd-rehearsal-proof\\held", "\\.fd-rehearsal-proof", "\\.fd-rehearsal-hold", `\\${NAME}`, ""].map((p) => l.out + p).concat(l.parent, l.dir);
  // Two checkouts: one where any new file shows, and one that already has
  // every name the proof uses, where any wrong deletion shows.
  const sentinels = (l) => {
    const full = path.join(l.dir, "full");
    for (const f of ["marker", "inner", "by-name", ".fd-rehearsal-hold", NAME, "decoy/marker", "away/held/inner", "held/inner", "held/marker", ".fd-rehearsal-proof/decoy/marker", ".fd-rehearsal-proof/held/inner"]) {
      fs.mkdirSync(path.dirname(path.join(full, f)), { recursive: true });
      fs.writeFileSync(path.join(full, f), "keep");
    }
    for (const d of ["empty/away", "empty/held", "empty/decoy"]) fs.mkdirSync(path.join(full, d), { recursive: true });
    return full;
  };
  const picture = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).map((e) => {
    const p = path.join(e.parentPath, e.name);
    return `${path.relative(dir, p)}${e.isFile() ? `=${fs.readFileSync(p, "utf8")}` : e.isSymbolicLink() ? "@" : "/"}`;
  }).sort();

  test("held, from creating the directory to closing it: no rename succeeds at any step, proof and clean-up included", async () => {
    const l = layout();
    fs.rmdirSync(l.out);
    const full = sentinels(l);
    const before = [picture(l.checkout), picture(full)];
    const attacker = await startAttacker();
    const o = await startConfinement();
    const seen = [];
    let tried = 0;
    const attack = async (step) => {
      seen.push(step);
      const actions = targets(l).flatMap((t) => ["rename", "posix"].flatMap((how) => [l.checkout, full, l.away].map((to) => [how, t, path.join(to, "moved")])));
      const answers = await attacker.act(...actions);
      tried += answers.length;
      actions.forEach((a, i) => assert.notEqual(answers[i], 0, `${step}: ${a.join(" ")} succeeded`));
      assert.deepEqual([picture(l.checkout), picture(full)], before, step);
    };
    try {
      await o.open(l.out, [l.checkout, full], attack);
      await o.prove(attack);
      await o.write(NAME, "content", attack);
      assert.equal(await o.close([NAME], attack), NAME);
    } finally {
      await o.stop();
      await attacker.stop();
    }
    assert.ok(["before-directory", "before-hold", "before-", "before-decoy\\marker", "before-follow", "before-release-0", "before-create", "before-write", "before-inventory", "before-hold-release", "before-last-look"].every((s) => seen.includes(s)), seen.join());
    console.log(JSON.stringify({ steps: seen.length, renamesTried: tried, succeeded: 0 }));
    assert.deepEqual(files(l.parent), [`out/${NAME}`]);
    assert.deepEqual(picture(l.away), []);
  });

  test("a folder of the output or its proof pointed at a checkout in place, at any step: nothing is created or deleted there", async () => {
    // First, the steps there are.
    const steps = [];
    const plain = layout();
    fs.rmdirSync(plain.out);
    const first = await startConfinement();
    await first.open(plain.out, [], (s) => steps.push(`open ${s}`));
    await first.prove((s) => steps.push(`prove ${steps.length} ${s}`));
    await first.close([]);
    await first.stop();
    const attacker = await startAttacker();
    const outcomes = {};
    let pointed = 0;
    const run = async (at, which) => {
      const l = layout();
      fs.rmdirSync(l.out);
      const to = which === "full" ? sentinels(l) : l.checkout;
      const before = picture(to);
      const o = await startConfinement();
      let n = 0;
      const attack = (phase) => async (s) => {
        const name = phase === "open" ? `open ${s}` : `prove ${n} ${s}`;
        n++;
        assert.deepEqual(picture(to), before, `${at}, seen at ${name}`);
        if (name === at) pointed += (await attacker.act(...targets(l).map((t) => ["junction", t, to]))).filter((r) => r === 0).length;
      };
      let result;
      try {
        result = await o.open(l.out, [], attack("open")).then(() => o.prove(attack("prove"))).then(() => "proved", (e) => e.message);
        if (result === "proved") await o.close([]);
      } finally {
        await o.stop();
      }
      assert.deepEqual(picture(to), before, `${at}: the checkout changed`);
      (outcomes[result] ??= []).push(at);
      if (result === "proved") assert.deepEqual(fs.readdirSync(l.out), [], at);
    };
    try {
      // The helper of each run waits for its one attacker, so one at a time per attacker is enough.
      const jobs = steps.flatMap((s) => ["empty", "full"].map((w) => () => run(s, w)));
      let turn = Promise.resolve();
      const act = attacker.act;
      attacker.act = (...a) => (turn = turn.then(() => act(...a), () => act(...a)));
      await pool(6, jobs);
    } finally {
      await attacker.stop();
    }
    console.log(JSON.stringify({ steps: steps.length, runs: steps.length * 2, pointed, outcomes: Object.fromEntries(Object.entries(outcomes).map(([k, v]) => [k, v.length])) }));
    assert.ok(pointed > 10, "no folder could be pointed elsewhere, so this proves nothing");
    // The proof must notice when its own junction leads elsewhere.
    assert.ok(Object.entries(outcomes).some(([k, v]) => /did not follow the junction/.test(k) && v.some((s) => s.endsWith("before-follow"))));
  });

  test("the control: a proof that creates by name through its junction is caught by the same attack", async () => {
    const l = layout();
    const attacker = await startAttacker();
    const o = await startConfinement(PROOF_BY_NAME);
    try {
      await o.open(l.out, []);
      await o.prove(async (s) => {
        if (s === "before-follow") assert.deepEqual(await attacker.act(["junction", path.join(l.out, ".fd-rehearsal-proof", "held"), l.checkout]), [0]);
      }).catch(() => undefined);
    } finally {
      await o.stop();
      await attacker.stop();
    }
    assert.ok(files(l.checkout).includes("by-name"), "the attack did not reach the by-name control, so the tests above prove less than they say");
  });

  test("under a live attack on every path of the proof, nothing appears in or disappears from a checkout", async () => {
    // With `meet`, the attack starts while a proof is stopped just before it
    // goes through its junction, and that proof goes on only once the live
    // attack has pointed the junction at a checkout. Then all runs freely.
    const race = async (source, how, ms, meet = false) => {
      const l = layout();
      const full = sentinels(l);
      const before = picture(full);
      const attackers = await Promise.all([startAttacker(), startAttacker()]);
      const o = await startConfinement(source);
      const count = { proved: 0, refused: 0 };
      const strays = new Set();
      try {
        await o.open(l.out, []);
        const paths = how === "junction" ? [path.join(l.out, ".fd-rehearsal-proof", "held")] : targets(l).slice(0, 8);
        let over = false;
        let done = null;
        const attack = () => (done ??= Promise.all([attackers[0].loop(ms, l.checkout, how, paths), attackers[1].loop(ms, full, how, paths)]).finally(() => (over = true)));
        const through = path.join(l.out, ".fd-rehearsal-proof", "held");
        const pointsAway = () => [l.checkout, full].some((d) => attemptValue(() => path.resolve(fs.readlinkSync(through))) === d);
        let met = false;
        const meeting = async (step) => {
          if (step !== "before-follow") return;
          assert.equal(pointsAway(), false);
          attack();
          while (!over && !(met = pointsAway())) await sleep(1);
        };
        if (!meet) attack();
        for (let first = meet; first || !over; first = false) {
          await o.prove(first ? meeting : null).then(() => count.proved++, () => count.refused++);
          for (const f of files(l.checkout)) if (f !== "existing" && f !== `out/${NAME}`) strays.add(f);
        }
        const [a, b] = await done;
        // Undisturbed again, the same directory passes its proof.
        const after = await o.prove().then(() => "proved", (e) => e.message);
        return { l, ...count, ...(meet ? { met } : {}), tries: a.tries + b.tries, renamed: a.renamed + b.renamed, pointed: a.pointed + b.pointed, strays: strays.size, deletedOrChanged: JSON.stringify(picture(full)) !== JSON.stringify(before), after };
      } finally {
        await o.stop();
        for (const a of attackers) await a.stop();
      }
    };
    const [renames, points] = await Promise.all([race(CONFINE_SOURCE, "rename", 6000), race(CONFINE_SOURCE, "point", 6000)]);
    const [junctionOnly, control] = await Promise.all([race(CONFINE_SOURCE, "junction", 6000, true), race(PROOF_BY_NAME, "junction", 6000, true)]);
    const show = (r) => ({ ...r, l: undefined });
    console.log(JSON.stringify({ renames: show(renames), points: show(points), junctionOnly: show(junctionOnly), byNameControl: show(control) }));
    assert.ok(control.met && junctionOnly.met, "the attack never met the proof, so this proves nothing");
    assert.ok(control.strays > 0 || control.deletedOrChanged, "the race never happened, so this proves nothing");
    assert.ok(points.pointed > 0 && junctionOnly.pointed > 0 && renames.proved > 0 && renames.tries > 1000);
    assert.equal(renames.renamed, 0);
    for (const r of [renames, points, junctionOnly]) {
      assert.equal(r.strays, 0);
      assert.equal(r.deletedOrChanged, false);
      assert.equal(r.after, "proved");
      untouched(r.l);
    }
  });

  test("while held, neither the directory nor a parent can be replaced, at any step; the write is right", async () => {
    const l = layout();
    const o = await startConfinement();
    try {
      await o.open(l.out, [l.checkout]);
      await o.prove();
      const seen = [];
      const reply = await o.write(NAME, "content", (step) => {
        seen.push(step);
        assert.equal(attempt(() => fs.renameSync(l.out, path.join(l.away, "out"))), false, `${step}: directory renamed`);
        assert.equal(attempt(() => fs.renameSync(l.out, path.join(l.checkout, "moved"))), false, `${step}: directory moved into a checkout`);
        assert.equal(attempt(() => fs.renameSync(l.parent, path.join(l.away, "parent"))), false, `${step}: parent renamed`);
        assert.equal(attempt(() => fs.renameSync(l.dir, `${l.dir}-moved`)), false, `${step}: grandparent renamed`);
        assert.equal(attempt(() => fs.rmdirSync(l.out)), false, `${step}: directory removed`);
      });
      assert.equal(reply, createHash("sha256").update("content").digest("hex"));
      assert.deepEqual(seen, STEPS);
      assert.equal(await o.close([NAME]), NAME);
    } finally {
      await o.stop();
    }
    assert.deepEqual(files(l.parent), [`out/${NAME}`]);
    untouched(l);
  });

  for (const step of STEPS) {
    test(`with the hold removed, a link put in place ${step.replace("-", " ")} leaves no stray file, not even an empty one`, async () => {
      await Promise.all(
        ["directory", "parent"].map(async (what) => {
          const l = layout();
          const o = await startConfinement(UNHELD);
          let swapped = false;
          let result;
          try {
            await o.open(l.out, []);
            result = await o
              .write(NAME, "content", (s) => {
                if (s !== step) return;
                const [from, to] = what === "directory" ? [l.out, path.join(l.away, "out")] : [l.parent, path.join(l.away, "parent")];
                swapped = attempt(() => fs.renameSync(from, to));
                if (swapped) junction(from, l.checkout);
              })
              .then((hash) => hash, (e) => e.message);
          } finally {
            await o.stop();
          }
          untouched(l);
          // Even without the hold, Windows refuses to rename a folder while
          // anything below it is open: the directory itself for a parent, and
          // the new file for the directory. Then the write is simply right.
          const possible = what === "directory" && step !== "before-confirm" && step !== "before-write";
          assert.equal(swapped, possible, what);
          if (!possible) {
            assert.equal(result, createHash("sha256").update("content").digest("hex"));
            assert.deepEqual(files(l.parent), [`out/${NAME}`]);
          } else {
            assert.doesNotMatch(result, /^[a-f0-9]{64}$/, "the replaced directory was not noticed");
            // Nothing is left in the moved directory either, unless the content was already complete.
            assert.deepEqual(files(l.away), step === "after-write" ? [`out/${NAME}`] : []);
          }
        }),
      );
    });
  }

  // Without the hold the directory can also be moved INTO a checkout, and a
  // link left in its place. A create relative to the handle would follow the
  // directory there; the walk meets the link and creates nothing.
  const moveIntoCheckout = async (source, what, step) => {
    const l = layout();
    const o = await startConfinement(source);
    const moved = path.join(l.checkout, "moved");
    let swapped = false;
    const reached = [];
    const strays = new Set();
    let result;
    try {
      await o.open(l.out, []);
      result = await o
        .write(NAME, "content", (s) => {
          reached.push(s);
          if (swapped) for (const f of files(l.checkout)) if (f !== "existing" && f !== `out/${NAME}`) strays.add(f);
          if (s !== step) return;
          const from = what === "directory" ? l.out : l.parent;
          swapped = attempt(() => fs.renameSync(from, moved));
          if (swapped) junction(from, l.checkout);
        })
        .then((hash) => hash, (e) => e.message);
    } finally {
      await o.stop();
    }
    const kept = files(l.checkout).filter((f) => f !== "existing" && f !== `out/${NAME}`);
    for (const f of ["existing", `out/${NAME}`]) assert.equal(fs.readFileSync(path.join(l.checkout, f), "utf8"), "keep");
    return { l, swapped, reached, strays: [...strays], kept, result };
  };

  for (const step of STEPS) {
    test(`with the hold removed, the directory moved into a checkout and a link put in its place ${step.replace("-", " ")}: no file is created there`, async () => {
      await Promise.all(
        ["directory", "parent"].map(async (what) => {
          const r = await moveIntoCheckout(UNHELD, what, step);
          const possible = what === "directory" && step !== "before-confirm" && step !== "before-write";
          assert.equal(r.swapped, possible, what);
          assert.deepEqual(r.strays, [], "a file appeared in the checkout, if only for a moment");
          if (!possible) assert.equal(r.result, createHash("sha256").update("content").digest("hex"));
          else if (step === "after-write") {
            // The finished file went along with the directory. The move put it
            // there, not a create; without the hold nothing can prevent that.
            assert.deepEqual(r.kept, [`moved/${NAME}`]);
            assert.doesNotMatch(r.result, /^[a-f0-9]{64}$/, "the move was not noticed");
          } else {
            assert.deepEqual(r.kept, []);
            assert.equal(r.reached.includes("before-confirm"), false, "a file was created");
            assert.match(r.result, step === "before-verify" ? /reparse point|not where its name says/ : /cannot be created \(0xc000050b\)/);
          }
        }),
      );
    });
  }

  test("the control: creating relative to the handle does put a file in that checkout", async () => {
    const r = await moveIntoCheckout(BY_HANDLE, "directory", "before-create");
    assert.ok(r.swapped);
    assert.deepEqual(r.strays, [`moved/${NAME}`]);
    assert.match(r.result, /not in the recorded directory/);
  });

  test("known limit without the hold: a real folder, not a link, put at the same path is noticed only after an empty file is created in it", async () => {
    const swap = (l) => {
      fs.renameSync(l.out, path.join(l.away, "out"));
      fs.renameSync(l.checkout, l.out);
    };
    const l = layout();
    fs.rmSync(path.join(l.checkout, "out"), { recursive: true });
    const o = await startConfinement(UNHELD);
    let created = false;
    try {
      await o.open(l.out, []);
      await assert.rejects(o.write(NAME, "content", (s) => {
        if (s === "before-create") swap(l);
        if (s === "before-confirm") created = fs.existsSync(path.join(l.out, NAME)) && fs.existsSync(path.join(l.out, "existing"));
      }), /not where its name says|changed identity|different folder/);
    } finally {
      await o.stop();
    }
    assert.ok(created, "this limit no longer exists: update the comment at the top of rehearsal-capture.mjs");
    assert.deepEqual(files(l.out), ["existing"], "the empty file was not removed");
    // With the hold, that swap cannot be made.
    const h = layout();
    const held = await openOutput({ path: h.out, repository: [] });
    assert.throws(() => swap(h));
    await held.write(NAME, "content");
    await held.close();
    untouched(h);
  });

  test("under a live race, with the hold and without it, no file strays; creation by name or by handle does", async () => {
    const swapper = `
      const fs = require("fs"), path = require("path"); const d = process.argv[1], end = Date.now() + 9000;
      const out = path.join(d, "parent/out"), away = path.join(d, process.argv[2]), link = path.join(d, "link"); let swaps = 0, blocked = 0;
      const t = (f) => { try { f(); return true; } catch { return false; } };
      fs.symlinkSync(path.join(d, "checkout"), link, "junction"); process.stdout.write("ready\\n");
      while (Date.now() < end) { if (!t(() => fs.renameSync(out, away))) { blocked++; continue; }
        if (t(() => fs.renameSync(link, out))) { swaps++; while (!t(() => fs.renameSync(out, link)) && Date.now() < end + 5000); }
        while (!t(() => fs.renameSync(away, out)) && Date.now() < end + 5000); }
      process.stdout.write(JSON.stringify({ swaps, blocked }));`;
    const race = async (writeOne, to) => {
      const l = layout();
      const w = await writeOne(l);
      const c = spawn(process.execPath, ["-e", swapper, l.dir, to], { stdio: ["ignore", "pipe", "inherit"] });
      let text = "";
      c.stdout.on("data", (d) => (text += d));
      const done = new Promise((r) => c.on("close", r));
      while (!text.includes("ready")) await sleep(10);
      const until = Date.now() + 8000;
      let ok = 0;
      let refused = 0;
      // Refused only after the create: a file did exist elsewhere, if briefly.
      let elsewhere = 0;
      const letters = (i) => [...String(i)].map((d) => "abcdefghij"[d]).join("");
      for (let i = 0; Date.now() < until; i++) await w.one(`${letters(i)}-dark-mobile.png`).then(() => ok++, (e) => (refused++, /new file is not in/.test(e.message) && elsewhere++));
      await done;
      await w.stop();
      return { l, ok, refused, elsewhere, ...JSON.parse(text.slice(text.indexOf("{"))), stray: files(l.checkout).length - 2 };
    };
    const helper = (source) => async (l) => {
      const o = await startConfinement(source);
      await o.open(l.out, []);
      return { one: (name) => o.write(name, "x"), stop: () => o.stop() };
    };
    const byName = async (l) => ({ one: async (name) => fs.closeSync(fs.openSync(path.join(l.out, name), "wx")), stop: async () => undefined });
    const [AWAY, INTO] = ["away/out", "checkout/moved"];
    const show = (r) => ({ ...r, l: undefined });
    const [held, unheld, control] = await Promise.all([race(helper(CONFINE_SOURCE), AWAY), race(helper(UNHELD), AWAY), race(byName, AWAY)]);
    console.log(JSON.stringify({ movedAway: { held: show(held), unheld: show(unheld), byName: show(control) } }));
    // Without the check before the create, so that the create alone decides.
    const unchecked = (source) => replaced(source, `Step("before-verify"); Verify();`, "");
    const [heldInto, unheldInto, byHandle] = await Promise.all([race(helper(CONFINE_SOURCE), INTO), race(helper(unchecked(UNHELD)), INTO), race(helper(unchecked(BY_HANDLE)), INTO)]);
    console.log(JSON.stringify({ movedIntoCheckout: { held: show(heldInto), unheld: show(unheldInto), byHandle: show(byHandle) } }));
    assert.ok(control.stray > 0, "the race never happened, so this proves nothing");
    assert.ok(byHandle.elsewhere > 0, "no create was caught in the moved directory, so this proves nothing");
    for (const r of [unheld, unheldInto]) assert.ok(r.swaps > 20 && r.ok + r.refused > 100);
    for (const r of [held, heldInto]) {
      assert.equal(r.swaps, 0);
      assert.equal(r.refused, 0);
      assert.ok(r.ok > 100 && r.blocked > 100);
    }
    for (const r of [held, unheld, heldInto, unheldInto]) {
      assert.equal(r.stray, 0);
      assert.equal(r.elsewhere, 0);
      untouched(r.l);
    }
  });

  // Finished files, with every finalizer forced to run before each step, so
  // that nothing here depends on when the runtime happens to collect.
  const collecting = (source) => replaced(source, "static void Step(string s) {", "static void Step(string s) {\n    GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect();");
  const THREE = [NAME, "capture-manifest.json", "health-dark-desktop.png"];
  const content = (name) => `content of ${name} `.repeat(9000); // more than one 64 KiB part
  // Writes three files; at every step, what `meddle` can do to those finished.
  const finishThree = async (source, meddle) => {
    const l = layout();
    const o = await startConfinement(source);
    const finished = [];
    const steps = [];
    let result;
    const step = (phase) => async (s) => {
      steps.push(`${phase} ${s}`);
      if (finished.length) await meddle({ l, at: `${phase} ${s}`, finished });
    };
    try {
      await o.open(l.out, [], step("open"));
      await o.prove(step("prove"));
      for (const name of THREE) {
        assert.equal(await o.write(name, content(name), step(`write ${finished.length + 1}`)), createHash("sha256").update(content(name)).digest("hex"));
        finished.push(name);
      }
      result = await o.close(THREE, step("close")).then((names) => names, (e) => `refused: ${e.message}`);
    } finally {
      await o.stop();
    }
    return { l, steps, result };
  };

  test("a finished file stays held through forced collections, and until the final inventory is confirmed", async () => {
    const attacker = await startAttacker();
    let tried = 0;
    try {
      const r = await finishThree(collecting(CONFINE_SOURCE), async ({ l, at, finished }) => {
        for (const name of finished) {
          const file = path.join(l.out, name);
          const decoy = path.join(l.away, "decoy");
          fs.writeFileSync(decoy, "replaced");
          const ways = {
            "renamed into a checkout": () => fs.renameSync(file, path.join(l.checkout, "taken")),
            "renamed in place": () => fs.renameSync(file, `${file}-2`),
            "replaced by another file": () => fs.renameSync(decoy, file),
            deleted: () => fs.unlinkSync(file),
            "opened for writing": () => fs.closeSync(fs.openSync(file, "r+")),
          };
          for (const [way, fn] of Object.entries(ways)) assert.equal(attempt(fn), false, `${at}: ${name} was ${way}`);
          const answers = await attacker.act(["posix", file, path.join(l.checkout, "taken")], ["posix", decoy, file]);
          assert.ok(answers.every((a) => a !== 0), `${at}: ${name} was renamed or replaced (POSIX)`);
          assert.equal(fs.readFileSync(file, "utf8"), content(name));
          tried += Object.keys(ways).length + answers.length;
        }
      });
      assert.equal(r.result, THREE.join("|"), "the hold file is not part of the inventory");
      for (const s of ["write 2 before-create", "write 3 after-write", "close before-inventory", "close before-hold-release", "close before-last-look"]) assert.ok(r.steps.includes(s), s);
      assert.deepEqual(files(r.l.out), [...THREE].sort());
      for (const name of THREE) assert.equal(fs.readFileSync(path.join(r.l.out, name), "utf8"), content(name));
      untouched(r.l);
      console.log(JSON.stringify({ finishedFiles: { steps: r.steps.filter((s) => !/^(open|prove|write 1)/.test(s)).length, tried, succeeded: 0 } }));
    } finally {
      await attacker.stop();
    }
  });

  test("the controls: a FileStream loses that hold to a collection, and releasing before the inventory loses it at the close", async () => {
    const take = (when) => {
      const taken = [];
      return { taken, meddle: ({ l, at }) => void (at === when && attempt(() => fs.renameSync(path.join(l.out, NAME), path.join(l.away, "taken"))) && taken.push(at)) };
    };
    const STREAM = replaced(CONFINE_SOURCE, "      Put(h, data);", "      FileStream s = new FileStream(h, FileAccess.Write, 65536, false); s.Write(data, 0, data.Length); s.Flush(true); s = null;");
    const RELEASED_EARLY = replaced(CONFINE_SOURCE, `Step("before-inventory");`, `foreach (Level f in finished) f.H.Dispose(); Step("before-inventory");`);
    const [stream, early] = [take("write 2 before-create"), take("close before-inventory")];
    const results = await Promise.all([finishThree(collecting(STREAM), stream.meddle), finishThree(RELEASED_EARLY, early.meddle)]);
    assert.deepEqual([stream.taken.length, early.taken.length], [1, 1], "the attack did not work, so the test above proves less than it says");
    // Even then the inventory notices.
    for (const r of results) assert.match(r.result, /^refused: .*exactly the files/);
  });

  test("the final inventory is exact: an added file is refused, before and after the hold file goes", async () => {
    await Promise.all(["close before-inventory", "close before-last-look"].map(async (when) => {
      const r = await finishThree(CONFINE_SOURCE, ({ l, at }) => void (at === when && fs.writeFileSync(path.join(l.out, "added"), "x")));
      assert.match(r.result, /^refused: .*exactly the files/, when);
    }));
    // The same through the interface the rehearsal uses.
    const l = layout();
    const o = await openOutput({ path: l.out, repository: [] });
    await o.write(NAME, "x");
    fs.writeFileSync(path.join(l.out, "added"), "x");
    await assert.rejects(o.close(), /exactly the files/);
  });

  test("an existing file is never overwritten, and no other name can be written", async () => {
    const l = layout();
    const o = await openOutput({ path: l.out, repository: [] });
    await o.write(NAME, "first");
    await o.close();
    // The helper itself, which does not stop at the first refusal.
    const h = await startConfinement();
    await h.open(path.join(l.dir, "away"), []);
    await h.write(NAME, "first");
    await assert.rejects(h.write(NAME, "second"));
    for (const name of ["other.json", `${NAME}:stream`, `..\\${NAME}`, `../${NAME}`, path.join(l.checkout, "x.png"), "", "gates-absent-dark-desktop.png\n", "GATES-dark-desktop.png", "NUL", `${NAME}.`]) await assert.rejects(h.write(name, "x"), JSON.stringify(name));
    assert.equal(await h.close([NAME]), NAME);
    await h.stop();
    for (const d of [l.out, l.away]) {
      assert.deepEqual(files(d), [NAME]);
      assert.equal(fs.readFileSync(path.join(d, NAME), "utf8"), "first");
    }
    untouched(l);
  });

  test("the helper judges the directory again: links, content, checkouts and their other names", async () => {
    const refusedOpen = async (out, repo, re) => {
      const o = await startConfinement();
      try {
        await assert.rejects(o.open(out, repo), re);
      } finally {
        await o.stop();
      }
    };
    const l = layout();
    junction(path.join(l.dir, "link"), l.checkout);
    const before = files(l.dir);
    await Promise.all([
      refusedOpen(path.join(l.dir, "link"), [], /reparse|held/),
      refusedOpen(path.join(l.dir, "link", "new"), [], /reparse|held/),
      refusedOpen(path.join(l.dir, "none", "new"), [], /held/),
      refusedOpen(l.checkout, [], /not empty/),
      refusedOpen(path.join(l.checkout, "new"), [l.checkout], /repository/),
      // The checkout is known only by a junction to it: same identity.
      refusedOpen(path.join(l.checkout, "new-2"), [path.join(l.dir, "link")], /repository/),
    ]);
    assert.deepEqual(files(l.dir), before);
    assert.deepEqual(fs.readdirSync(l.checkout).sort(), ["existing", "out"], "a refused directory was left behind");
  });

  test("a directory that does not exist is created under its held parent; a volume that fails the proof is refused", async () => {
    const dir = folder();
    const o = await openOutput({ path: path.join(dir, "new"), repository: [] });
    await o.write(NAME, "x");
    await o.close();
    assert.deepEqual(files(dir), [`new/${NAME}`]);
    await assert.rejects(openOutput({ path: path.join(dir, "unproved"), repository: [] }, UNHELD), /fails the hold's proof/);
    assert.deepEqual(fs.readdirSync(dir), ["new"]);
  });

  test("the held directory cannot be turned into a junction in place", async () => {
    const l = layout();
    const attacker = await startAttacker();
    const o = await openOutput({ path: l.out, repository: [] });
    try {
      assert.notEqual((await attacker.act(["junction", l.out, l.checkout]))[0], 0);
    } finally {
      await attacker.stop();
    }
    await o.write(NAME, "x");
    await o.close();
    untouched(l);
  });

  test("a secret of the run is never written, in any usual encoding", async () => {
    const secret = randomBytes(32).toString("base64");
    assert.ok(findSecret(`<a href="?t=${encodeURIComponent(secret)}">`, [secret]));
    await Promise.all([secret, encodeURIComponent(secret), Buffer.from(secret).toString("base64")].map(async (s) => {
      const l = layout();
      const o = await openOutput({ path: l.out, repository: [] });
      o.protect([secret]);
      await assert.rejects(o.write(NAME, JSON.stringify({ detail: `x${s}y` })), /secret/);
      await assert.rejects(o.write(NAME, "{}"), /nothing more is written/);
      assert.deepEqual(files(l.out), []);
    }));
  });

  test("the first failed write is final, whatever its cause: nothing valid is written after it, and the close fails", async () => {
    const [OK, NEXT, LATER] = ["sign-in-dark-desktop.png", "health-dark-desktop.png", "health-light-desktop.png"];
    const inWrite = (code) => replaced(CONFINE_SOURCE, `Step("before-confirm");`, `Step("before-confirm"); if (name == "${NEXT}") { ${code} }`);
    const causes = {
      "a file already there": { before: (l) => fs.writeFileSync(path.join(l.out, NEXT), "planted"), re: /cannot be created/, left: [NEXT, OK] },
      "a name that is not allowed": { name: "other.png", re: /not an output file name/ },
      "a secret": { name: "capture-manifest.json", data: "x".repeat(20), protect: "x".repeat(20), re: /secret/ },
      "a folder that changed identity": { source: inWrite('throw new Refused("a held folder changed identity");'), re: /changed identity/ },
      "an error inside the helper": { source: inWrite("throw new IOException();"), re: /unexpected IOException/ },
      "the helper gone": { source: inWrite("Environment.Exit(1);"), re: /stopped/, left: null },
      "a wrong answer": { source: replaced(CONFINE_SOURCE, `reply = "OK\\t" + Write(text(2), Convert.FromBase64String(a[3]));`, `reply = "OK\\t" + Write(text(2), Convert.FromBase64String(a[3])); if (text(2) == "${NEXT}") reply = "OK\\tnonsense";`), re: /intact/, left: [NEXT, OK] },
    };
    await Promise.all(Object.entries(causes).map(async ([cause, c]) => {
      const l = layout();
      const o = await openOutput({ path: l.out, repository: [] }, c.source);
      assert.equal(o.failure(), null);
      await o.write(OK, "x");
      c.before?.(l);
      if (c.protect) o.protect([c.protect]);
      await assert.rejects(o.write(c.name ?? NEXT, c.data ?? "x"), c.re, cause);
      assert.match(o.failure(), c.re, cause);
      const after = files(l.out);
      if (c.left !== null) assert.deepEqual(after, c.left ?? [OK], cause);
      for (const name of [LATER, "capture-manifest.json", NAME]) await assert.rejects(o.write(name, "{}"), /nothing more is written/, `${cause}: ${name}`);
      await assert.rejects(o.close(), /nothing more is written/, cause);
      assert.deepEqual(files(l.out), after, `${cause}: something was written after the failure`);
      assert.match(o.failure(), c.re, "the first cause is kept");
      untouched(l);
    }));
  });
});

describe("the relay", () => {
  const page = "/flight-deck/gates";
  test("only the state's page and static files are allowed; everything else never reaches the server", async () => {
    const ok = [{ url: `${ORIGIN}${page}`, method: "GET", type: "Document" }, { url: `${ORIGIN}/_next/static/chunks/0a-b_c~1.js`, method: "GET", type: "Script" }];
    const refused = {
      "another host": "https://example.invalid/flight-deck/gates",
      "a host that only begins like it": `https://${HOST}.example.invalid${page}`,
      "a host that only ends like it": `https://x${HOST}${page}`,
      "another port": `https://${HOST}:8443${page}`,
      "the default port, written": `https://${HOST}:443${page}`,
      http: `http://${HOST}${page}`,
      "a user name": `https://user@${HOST}${page}`,
      "a query string": `${ORIGIN}${page}?notice=x`,
      "a prefetch": `${ORIGIN}/flight-deck/health?_rsc=abc`,
      "an encoded path": `${ORIGIN}/flight-deck/%67ates`,
      "a dotted path": `${ORIGIN}/_next/static/../../flight-deck/gates`,
      "an encoded dotted path": `${ORIGIN}/_next/static/%2e%2e/%2e%2e/flight-deck/export/x`,
      "a backslash": `${ORIGIN}/_next/static\\..\\x`,
      "a doubled slash": `${ORIGIN}//flight-deck/gates`,
      "a page the state does not need": `${ORIGIN}/flight-deck/health`,
      "the page with a slash": `${ORIGIN}${page}/`,
      "the image optimizer": `${ORIGIN}/_next/image`,
      "static, but no file": `${ORIGIN}/_next/static/`,
      "sign-in route": `${ORIGIN}/flight-deck/auth/login`,
      "export route": `${ORIGIN}/flight-deck/export/prs_x`,
      "internal route": `${ORIGIN}/flight-deck/internal/status`,
      "internal route, encoded twice": `${ORIGIN}/flight-deck/%2569nternal/status`,
    };
    for (const r of ok) assert.ok(judgeRequest(r, page).allow, r.url);
    for (const [name, url] of Object.entries(refused)) for (const type of ["Document", "Fetch"]) assert.equal(judgeRequest({ url, method: "GET", type }, page).allow, null, name);
    for (const name of ["another host", "a host that only begins like it", "a host that only ends like it", "another port", "http", "a user name", "sign-in route", "export route", "internal route", "internal route, encoded twice", "an encoded dotted path"]) assert.equal(judgeRequest({ url: refused[name], method: "GET" }, page).fatal, true, `${name} must fail the run`);
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "get", "TRACE", "CONNECT"]) {
      const v = judgeRequest({ url: `${ORIGIN}${page}`, method, type: "Document" }, page);
      assert.equal(v.allow, null, method);
      assert.equal(v.fatal, true, method);
    }
    assert.equal(judgeRequest({ url: `${ORIGIN}${page}`, method: "GET", type: "Fetch" }, page).allow, null, "the page only as a navigation");
    assert.equal(judgeRequest(ok[1], null).allow, null, "nothing while no page is open");

    const asked = [];
    const relay = createRelay({ port: 1, onFatal: () => undefined, ask: async (_p, target) => (asked.push(target), { status: 200, headers: [], body: Buffer.from(""), setsCookie: false }) });
    relay.openPage(page, "__Host-fd_session=token");
    const replies = [];
    const send = async (method) => replies.push(method);
    for (const url of Object.values(refused)) await relay.handle({ requestId: "1", request: { url, method: "GET" }, resourceType: "Document" }, send);
    assert.deepEqual(asked, []);
    assert.ok(replies.every((m) => m === "Fetch.failRequest"));
    assert.equal(relay.refused.length, Object.keys(refused).length);
  });

  test("the cookie goes to the state's one page request only; a response that sets a cookie fails the run", async () => {
    const seen = [];
    let setCookie = false;
    const server = http.createServer((req, res) => {
      seen.push({ url: req.url, host: req.headers.host, cookie: req.headers.cookie ?? null });
      res.writeHead(200, setCookie ? { "Set-Cookie": "a=b" } : { "X-Kept": "yes" });
      res.end("body");
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    try {
      const fatal = [];
      const relay = createRelay({ port: server.address().port, onFatal: (r) => fatal.push(r) });
      const sent = [];
      const send = async (method, params) => sent.push({ method, params });
      const ask = (target, resourceType) => relay.handle({ requestId: "1", request: { url: `${ORIGIN}${target}`, method: "GET" }, resourceType }, send);
      relay.openPage(page, "__Host-fd_session=token");
      await ask(page, "Document");
      await ask("/_next/static/a.js", "Script");
      await ask("/flight-deck/health", "Document");
      assert.deepEqual(seen, [{ url: page, host: HOST, cookie: "__Host-fd_session=token" }, { url: "/_next/static/a.js", host: HOST, cookie: null }]);
      assert.equal(JSON.stringify(sent).includes("token"), false, "the token went towards the browser");
      assert.equal(JSON.stringify(relay.refused).includes("token"), false);
      assert.ok(sent[0].params.responseHeaders.some((h) => h.name === "X-Kept"));
      assert.equal(relay.answer().status, 200);
      assert.deepEqual(fatal, []);
      await ask(page, "Document");
      assert.equal(seen.length, 2, "the page is served once");
      assert.equal(fatal.length, 1);
      setCookie = true;
      relay.openPage(page, null);
      await ask(page, "Document");
      assert.match(fatal.at(-1), /cookie/);
      assert.equal(sent.at(-1).method, "Fetch.failRequest");
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });
});

describe("the guard", () => {
  test("the only browser is Google Chrome, the one the controls were proved with", () => {
    assert.ok(BROWSERS.length && BROWSERS.every((p) => /\\Google\\Chrome\\Application\\chrome\.exe$/.test(p)));
  });

  test("refuses and counts plain requests, tunnels and WebSocket upgrades, and opens no connection", async () => {
    let reached = 0;
    const target = net.createServer((c) => (reached++, c.destroy()));
    await new Promise((r) => target.listen(0, "127.0.0.1", r));
    const at = `127.0.0.1:${target.address().port}`;
    const guard = await startGuard();
    const say = (text) =>
      new Promise((resolve) => {
        const c = net.connect(guard.port, "127.0.0.1", () => c.write(text));
        let got = "";
        c.on("data", (d) => (got += d));
        c.on("error", () => undefined);
        c.on("close", () => resolve(got));
      });
    try {
      assert.match(await say(`GET http://${at}/x HTTP/1.1\r\nHost: ${at}\r\n\r\n`), /^HTTP\/1\.1 403/);
      assert.match(await say(`CONNECT ${at} HTTP/1.1\r\nHost: ${at}\r\n\r\n`), /^HTTP\/1\.1 403/);
      assert.match(await say(`GET http://${at}/ws HTTP/1.1\r\nHost: ${at}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`), /^HTTP\/1\.1 403/);
      await say("nonsense\r\n\r\n");
      assert.deepEqual(guard.log.map((e) => e.kind), ["request", "connect", "upgrade", "unreadable"]);
      assert.equal(reached, 0);
    } finally {
      await guard.stop();
      target.close();
    }
  });

  test("after the controls only public background names are tolerated", () => {
    for (const target of [`${HOST}:443`, `https://${HOST}/x`, "x.invalid:443", "localhost:80", "http://127.0.0.1:3300/", "10.0.0.1:443", "192.168.1.1:80", "[::1]:3300", "[2001:db8::1]:443", "8.8.8.8:443", "intranet:80", "printer.local:80", ""]) assert.equal(guardEntryIsFatal({ target }), true, target);
    for (const target of ["www.google.com:443", "http://clients2.google.com/time"]) assert.equal(guardEntryIsFatal({ target }), false, target);
  });

  test("a browser start without the guard, or with anything exempted or weakened, is refused", async () => {
    const guard = await startGuard();
    const profile = "C:\\profile";
    const good = browserArguments(guard.port, profile);
    try {
      assert.doesNotThrow(() => assertGuarded(good, { guard, profile }));
      const bad = [
        ...good.map((_, i) => good.filter((__, j) => j !== i)),
        ...["--proxy-bypass-list=127.0.0.1", "--proxy-bypass-list=<-loopback>;localhost", "--no-proxy-server", "--proxy-pac-url=x", "--no-sandbox", "--disable-web-security", "--ignore-certificate-errors", "--host-resolver-rules=MAP * 127.0.0.1"].map((x) => [...good, x]),
        good.map((a) => (a.startsWith("--proxy-server") ? "--proxy-server=direct://" : a)),
      ];
      for (const args of bad) {
        assert.throws(() => assertGuarded(args, { guard, profile }), /refused/, args.join(" "));
        await assert.rejects(startBrowser({ guard, workDir: base, args }), /refused/);
      }
    } finally {
      await guard.stop();
    }
    assert.throws(() => assertGuarded(good, { guard, profile }), /not running/);
    await assert.rejects(startBrowser({ guard: null, workDir: base }), /./);
  });

  test("in the browser, step 1 passes with the guard; with the loopback exemption put back, it fails", onWindows, async () => {
    const run = async (loopbackExemptionTest) => {
      const guard = await startGuard();
      let browser = null;
      try {
        browser = await startBrowser({ guard, workDir: folder(), loopbackExemptionTest });
        return await proveIsolation({ browser, guard, steps: [1] });
      } finally {
        await browser?.close();
        await guard.stop();
      }
    };
    const [guarded, exempted] = await Promise.all([run(false), run(true)]);
    console.log(JSON.stringify({ guarded: guarded.counts.listeners, exempted: exempted.counts.listeners }));
    assert.equal(guarded.ok, true, guarded.failures.join("\n"));
    assert.deepEqual(guarded.counts.listeners, { tcp: 0, udp: 0 });
    assert.equal(exempted.ok, false, "the controls did not notice the gap");
    assert.ok(exempted.counts.listeners.tcp > 0);
  });
});

describe("after the controls, in the browser", onWindows, () => {
  test("a new worker or window is held before it runs, reported, and asks for nothing", async () => {
    const guard = await startGuard();
    let browser = null;
    try {
      browser = await startBrowser({ guard, workDir: folder() });
      const relay = createRelay({ port: 1, onFatal: () => undefined });
      await browser.startIntercepting(relay);
      // Chrome starts two built-in extension workers of its own at launch.
      const opened = [];
      browser.holdNewTargets((t) => t.url.startsWith("chrome-extension://") || opened.push(t.type));
      await browser.go("about:blank");
      await browser.evaluate(`new Worker(URL.createObjectURL(new Blob(["fetch(\\"http://192.0.2.10/late\\")"]))); 1`);
      for (let i = 0; i < 40 && opened.length < 1; i++) await sleep(50);
      // The opener waits for the window it opened, so this has no answer until it is closed.
      // Without a user gesture Chrome opens none at all.
      browser.send("Runtime.evaluate", { expression: `window.open("http://192.0.2.10/late"); 1`, userGesture: true }).catch(() => undefined);
      for (let i = 0; i < 40 && opened.length < 2; i++) await sleep(50);
      await sleep(700);
      assert.deepEqual(opened, ["worker", "page"]);
      assert.equal([...guard.log.map((e) => e.target), ...relay.refused.map((e) => e.url)].some((u) => u.includes("192.0.2.10")), false);
    } finally {
      await browser?.close();
      await guard.stop();
    }
  });
});

describe("the end of the captures", onWindows, () => {
  const complete = () => ({ images: expectedImages().map((file) => ({ file })), failures: [], missing: [], complete: true });
  // The real end of a run, with a real guard and relay and any browser.
  const conclude = async ({ guard, relay, browser, broken, output = null, matrix = complete(), since = { guard: guard.log.length, refused: relay.refused.length } }) => {
    const checks = [];
    const written = [];
    const isBroken = () => broken[0] ?? (guard.log.slice(since.guard).some(guardEntryIsFatal) ? "a request reached the guard" : null);
    await concludeCapture({
      check: (name, ok, detail = "") => checks.push({ name, ok, detail }),
      output: output ?? { failure: () => null, write: async (name, text) => void written.push({ name, manifest: JSON.parse(text), browserClosed: browser.closed?.() ?? null }) },
      browser, relay, guard, since, isBroken, matrix, restored: true, unchanged: () => true, facts: {}, controls: { counts: {}, rows: [] },
    });
    return { ok: checks.every((c) => c.ok), checks, written };
  };
  const forbidden = { requestId: "1", request: { url: `${ORIGIN}/flight-deck/auth/login`, method: "GET" }, resourceType: "Fetch" };
  const toGuard = (guard, target) => new Promise((r) => net.connect(guard.port, "127.0.0.1", function () { this.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`); }).on("error", () => undefined).on("close", r).resume());

  test("a fault that arrives only while the browser closes, or just after, still makes the set incomplete", async () => {
    const cases = {
      "nothing late": { ok: true },
      "a public background request while closing": { ok: true, during: ({ guard }) => toGuard(guard, "clients2.google.com:443") },
      "a forbidden path as the page is emptied": { emptying: ({ relay }) => setTimeout(() => relay.handle(forbidden, async () => undefined), 200) },
      "a page that cannot be emptied": { emptying: () => Promise.reject(new Error("no answer")) },
      "a forbidden path while closing": { during: ({ relay }) => relay.handle(forbidden, async () => undefined) },
      "a forbidden path just after": { after: ({ relay }) => relay.handle(forbidden, async () => undefined) },
      "a loopback request to the guard while closing": { during: ({ guard }) => toGuard(guard, "127.0.0.1:9") },
      "a loopback request to the guard just after": { after: ({ guard }) => toGuard(guard, "127.0.0.1:9") },
      "a new window while closing": { during: ({ broken }) => broken.push("the browser opened a new page") },
      "a browser that had to be killed": { result: { clean: false, removed: true } },
      "a profile still in use": { result: { clean: true, removed: false } },
    };
    await Promise.all(Object.entries(cases).map(async ([name, c]) => {
      const guard = await startGuard();
      try {
        const broken = [];
        const relay = createRelay({ port: 1, onFatal: (r) => broken.push(r) });
        const world = { guard, relay, broken };
        let closed = false;
        const browser = {
          closed: () => closed,
          go: async (url) => {
            assert.equal(url, "about:blank");
            assert.equal(closed, false);
            await c.emptying?.(world);
            return null;
          },
          close: async () => {
            await sleep(150);
            await c.during?.(world);
            closed = true;
            if (c.after) setTimeout(() => c.after(world), 200);
            return c.result ?? { clean: true, removed: true };
          },
        };
        const r = await conclude({ ...world, browser });
        assert.equal(r.ok, !!c.ok, `${name}: ${JSON.stringify(r.checks)}`);
        assert.equal(r.written.length, 1, name);
        assert.equal(r.written[0].manifest.complete, !!c.ok, name);
        assert.equal(r.written[0].browserClosed, true, `${name}: the manifest was written while the browser was open`);
      } finally {
        await guard.stop();
      }
    }));
  });

  test("in the browser: a request, worker or window started right before the close is not missed, and a quiet page is complete", async () => {
    const cases = {
      quiet: { ok: true, code: "1" },
      "a delayed request": { code: `setTimeout(() => fetch("/flight-deck/auth/login").catch(() => {}), 1); 1` },
      "a beacon as the page goes away": { code: `addEventListener("pagehide", () => navigator.sendBeacon("/flight-deck/auth/login")); 1` },
      "a request that outlives its page": { code: `addEventListener("pagehide", () => fetch("/flight-deck/auth/login", { keepalive: true })); 1` },
      "a beacon as the page reloads": { code: `addEventListener("pagehide", () => navigator.sendBeacon("/flight-deck/auth/login")); setTimeout(() => location.reload(), 1); 1` },
      "a worker": { code: `setTimeout(() => new Worker(URL.createObjectURL(new Blob(["1"]))), 1); 1` },
      "a window": { gesture: true, code: `window.open("about:blank"); 1` },
    };
    const outcomes = {};
    await Promise.all(Object.entries(cases).map(async ([name, c]) => {
      const guard = await startGuard();
      let browser = null;
      try {
        const broken = [];
        browser = await startBrowser({ guard, workDir: folder() });
        const relay = createRelay({ port: 1, onFatal: (r) => broken.push(r) });
        await browser.startIntercepting(relay);
        relay.controlsOn(true);
        assert.equal(await browser.go(`${ORIGIN}${CONTROL_PAGE}`), null);
        relay.controlsOn(false);
        await sleep(1500); // Chrome's own extension workers start in the first half second
        browser.holdNewTargets((t) => broken.push(`the browser opened a new ${t.type}`));
        // Not waited for: the close follows at once, as after the last image.
        browser.send("Runtime.evaluate", { expression: c.code, userGesture: !!c.gesture }).catch(() => undefined);
        const r = await conclude({ guard, relay, browser, broken });
        outcomes[name] = r.written[0].manifest.complete ? "complete" : r.checks[0].detail;
        assert.equal(r.written[0].manifest.complete, !!c.ok, `${name}: ${JSON.stringify(r.checks)}`);
        assert.equal(r.ok, !!c.ok, name);
      } finally {
        await browser?.close();
        await guard.stop();
      }
    }));
    console.log(JSON.stringify({ lateEvents: outcomes }));
  });

  test("after a failed write there is no manifest and no result, and the end of the run is still judged", async () => {
    const dir = folder("out");
    const guard = await startGuard();
    try {
      const output = await openOutput({ path: path.join(dir, "out"), repository: [] });
      await assert.rejects(output.write("not-allowed.txt", "x"));
      const relay = createRelay({ port: 1, onFatal: () => undefined });
      const r = await conclude({ guard, relay, broken: [], output, browser: { go: async () => null, close: async () => ({ clean: true, removed: true }) } });
      assert.equal(r.ok, false);
      assert.match(r.checks.at(-1).detail, /no manifest, because a write failed/);
      await assert.rejects(output.write("production-rehearsal.json", "{}"), /nothing more is written/);
      assert.deepEqual(files(dir), []);
    } finally {
      await guard.stop();
    }
  });
});

describe("the matrix is complete or the run fails", () => {
  const right = (state) => ({
    path: state.path,
    origin: ORIGIN,
    theme: "dark",
    navigation: state.navigation,
    text: state.page.join(" "),
    sections: state.sections.map((s) => ({ title: s.title, text: s.text.join(" "), buttons: s.buttons, selects: s.selects ?? 0 })),
  });
  const png = Buffer.from("x");
  const shot = (state) => ({ wrong: judgePage(state, right(state), { status: 200, theme: "dark" }), png, status: 200, size: { width: 1, height: 1 } });
  const run = async (visit, more = {}) => {
    const written = [];
    const r = await runMatrix({ prepare: async () => null, visit, write: async (name) => (written.push(name), "hash"), ...more });
    return { ...r, written };
  };

  test("twelve states, 48 images, every invalid reason", async () => {
    assert.equal(STATES.length, 12);
    assert.equal(new Set(expectedImages()).size, 48);
    const r = await run(async (s) => shot(s));
    assert.equal(r.complete, true, r.failures.join("\n"));
    assert.deepEqual([...r.written].sort(), expectedImages().sort());
    assert.deepEqual(r.images.filter((i) => i.note).map((i) => i.state), Array(4).fill("gates-notice-changed"));
  });

  test("a missing image, a wrong status, a wrong gate state or a broken isolation is never complete", async () => {
    const at = (name, v) => async (s, theme, viewport) => (s.name === name && theme === "light" && viewport === "mobile" ? v(s) : shot(s));
    const cases = {
      missing: at("health", () => { throw new Error("no image"); }),
      status: at("sign-in", (s) => ({ wrong: judgePage(s, right(s), { status: 404, theme: "dark" }) })),
      gate: at("gates-unsigned", (s) => ({ wrong: judgePage(s, right(STATES.find((x) => x.name === "gates-approved")), { status: 200, theme: "dark" }) })),
    };
    for (const [name, visit] of Object.entries(cases)) {
      const r = await run(visit);
      assert.equal(r.complete, false, name);
      assert.equal(r.failures.length, 1, name);
      assert.equal(r.missing.length, 4, `${name}: no image of a failed state is saved`);
      assert.equal(r.written.length, 44, name);
    }
    let broken = null;
    const r = await run(async (s) => { if (s.name === "gates-approved") broken = "a leak"; return shot(s); }, { broken: () => broken });
    assert.equal(r.complete, false);
    assert.equal(r.written.length, 8, "nothing is saved once the isolation is broken");
  });

  test("each fact of a page is judged", () => {
    const s = STATES.find((x) => x.name === "health");
    const ok = right(s);
    assert.deepEqual(judgePage(s, ok, { status: 200, theme: "dark" }), []);
    for (const change of [{ path: "/flight-deck/sign-in" }, { origin: "http://127.0.0.1" }, { theme: "light" }, { navigation: false }, { text: "" }, { text: `${ok.text} Reset to synthetic seed` }, { sections: [] }, { sections: [...ok.sections, ok.sections[0]] }, { sections: ok.sections.map((x) => ({ ...x, buttons: [] })) }]) assert.ok(judgePage(s, { ...ok, ...change }, { status: 200, theme: "dark" }).length, JSON.stringify(change).slice(0, 60));
  });
});

// ---------- With a throwaway PostgreSQL and test log, as in the rehearsal ----------

describe("the database and the fixture helper", { ...onWindows, timeout: 240_000 }, () => {
  let world = null;
  const start = async () => {
    const gitTools = "C:\\Program Files\\Git\\usr\\bin";
    const PATH = fs.existsSync(gitTools) ? `${process.env.PATH};${gitTools}` : process.env.PATH;
    const hex = () => randomBytes(32).toString("hex");
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "fd-rehearsal-"));
    fs.mkdirSync(path.join(workDir, "tls"));
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1", "-keyout", path.join(workDir, "tls/server.key"), "-out", path.join(workDir, "tls/server.crt")], { ...quiet, env: { ...process.env, PATH } });
    const ca = fs.readFileSync(path.join(workDir, "tls/server.crt"), "utf8");
    const { default: EmbeddedPostgres } = await import("embedded-postgres");
    const port = 59000 + randomInt(0, 900);
    const password = hex();
    const data = path.join(workDir, "data");
    const server = new EmbeddedPostgres({ databaseDir: data, user: "fd_owner", password, port, persistent: false, onLog: () => {}, onError: () => {} });
    await server.initialise();
    for (const f of ["server.crt", "server.key"]) fs.copyFileSync(path.join(workDir, "tls", f), path.join(data, f));
    fs.appendFileSync(path.join(data, "postgresql.conf"), "\nssl = on\nssl_cert_file = 'server.crt'\nssl_key_file = 'server.key'\n");
    await server.start();
    await server.createDatabase(DATABASE);
    const s3 = await startFakeS3();
    const env = {
      ...FIXED_SETTINGS,
      FLIGHT_DECK_DATABASE_URL: `postgresql://fd_owner:${password}@localhost:${port}/${DATABASE}?sslmode=verify-full`,
      FLIGHT_DECK_DATABASE_CA_PEM: ca,
      FLIGHT_DECK_EMAIL_HASH_PEPPER: hex(),
      FLIGHT_DECK_SESSION_SECRET: hex(),
      FLIGHT_DECK_WORKER_TOKEN: hex(),
      FLIGHT_DECK_MONITOR_TOKEN: hex(),
      FLIGHT_DECK_COGNITO_CLIENT_SECRET: hex(),
      FLIGHT_DECK_PROTECTIVE_ENDPOINT: s3.endpoint,
    };
    const system = Object.fromEntries(["SystemRoot", "TEMP", "TMP"].map((k) => [k, process.env[k]]));
    const ts = (script, ...args) =>
      new Promise((resolve, reject) => {
        const c = spawn(process.execPath, [path.join(ROOT, "node_modules/tsx/dist/cli.mjs"), "--import", "./scripts/test/server-only-hook.mjs", script, ...args], { cwd: ROOT, env: { ...system, ...env }, stdio: ["ignore", "pipe", "pipe"] });
        let out = "";
        c.stdout.on("data", (d) => (out += d));
        c.stderr.on("data", (d) => (out += d));
        c.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${script}: ${out}`))));
      });
    await ts("scripts/flight-deck/admin.ts", "migrate");
    await ts("scripts/flight-deck/admin.ts", "init", "--real");
    await ts("scripts/flight-deck/admin.ts", "add-operator", "--email", APPROVER.email, "--name", APPROVER.name, "--role", "founder");
    await ts("scripts/flight-deck/rehearse-approve-gate.ts", APPROVER.email, APPROVER.subject);
    const client = new pg.Client(connectionFor({ ca, password, port }));
    client.on("error", () => undefined);
    await client.connect();
    return { workDir, ca, port, password, server, s3, env, system, client, fixtures: { client, workDir, port, s3, sessionSecret: env.FLIGHT_DECK_SESSION_SECRET } };
  };
  const ready = async () => (world ??= await start());
  after(async () => {
    if (!world) return;
    await world.client.end().catch(() => undefined);
    await world.s3.stop();
    await world.server.stop().catch(() => undefined);
    fs.rmSync(world.workDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  const rows = async (c) => JSON.stringify(await Promise.all(["fd_operators", "fd_activation_gates", "fd_sessions", "fd_audit", "fd_worker_runs", "fd_protective_head"].map(async (t) => (await c.query(`select to_jsonb(t)::text as r from ${t} t order by 1`)).rows)));

  // Starts the helper directly, reporting every application module it loads.
  const TRACE = `data:text/javascript,${encodeURIComponent('import { registerHooks } from "node:module"; registerHooks({ load(url, c, n) { if (/\\/src\\/(lib|app)\\//.test(url)) process.stderr.write("LOADED " + url + "\\n"); return n(url, c); } });')}`;
  const helper = (w, { env = {}, unset = [], args = [], channel = true, requests = [] } = {}) =>
    new Promise((resolve) => {
      const url = (p) => pathToFileURL(path.join(ROOT, p)).href;
      const merged = { ...w.system, ...w.env, [RUN_DIR_VARIABLE]: w.workDir, ...env };
      for (const k of unset) delete merged[k];
      const c = spawn(process.execPath, ["--import", TRACE, "--import", url("node_modules/tsx/dist/loader.mjs"), "--import", url("scripts/test/server-only-hook.mjs"), path.join(ROOT, "scripts/flight-deck/rehearsal-capture-fixtures.ts"), ...args], { cwd: ROOT, env: merged, stdio: ["ignore", "ignore", "pipe", ...(channel ? ["ipc"] : [])] });
      let err = "";
      const messages = [];
      const timer = setTimeout(() => {
        messages.push("TIMED OUT");
        c.kill();
      }, 30_000);
      c.stderr.on("data", (d) => (err += d));
      c.on("message", (m) => {
        messages.push(m);
        if (m.ready || m.value) {
          const next = requests.shift();
          if (next === undefined) c.disconnect();
          else c.send(next);
        }
      });
      // "exit", not "close": Node does not always report "close" after disconnect().
      c.on("exit", async (code) => {
        clearTimeout(timer);
        await sleep(150); // what is still in the pipe
        resolve({ code, messages, loaded: err.includes("LOADED"), values: messages.filter((m) => m.value) });
      });
    });

  test("a database that is not this run's is refused before any row changes", async () => {
    const w = await ready();
    const before = await rows(w.client);
    await verifyOwnDatabase(w.client, w);
    const other = fs.mkdtempSync(path.join(os.tmpdir(), "fd-rehearsal-"));
    fs.mkdirSync(path.join(other, "data"));
    let ran = false;
    try {
      await assert.rejects(withFixtures({ ...w.fixtures, workDir: other }, async () => (ran = true)), /not this run's database/);
      await assert.rejects(withFixtures({ ...w.fixtures, port: w.port + 1 }, async () => (ran = true)), /port/);
      const postgres = new pg.Client({ ...connectionFor({ ca: w.ca, password: w.password, port: w.port }), connectionString: `postgresql://fd_owner:${w.password}@localhost:${w.port}/postgres` });
      await postgres.connect();
      await assert.rejects(withFixtures({ ...w.fixtures, client: postgres }, async () => (ran = true)), /name/);
      await postgres.end();
    } finally {
      fs.rmSync(other, { recursive: true, force: true });
    }
    assert.equal(ran, false);
    assert.equal(await rows(w.client), before);
    verifySettings(w.env, w.s3);
    for (const change of [{ AWS_PROFILE: "x" }, { FLIGHT_DECK_AWS_ROLE_ARN: "x" }, { FLIGHT_DECK_COGNITO_CLIENT_ID: "real0000000000000000000001" }, { FLIGHT_DECK_PROTECTIVE_ENDPOINT: "https://s3.eu-west-2.amazonaws.com" }]) assert.throws(() => verifySettings({ ...w.env, ...change }, w.s3), /not the rehearsal's/);
  });

  test("the helper answers its three requests, and the test record can never be valid", async () => {
    const w = await ready();
    const r = await withFixtures(w.fixtures, async () => {
      const h = await startFixtureHelper({ root: ROOT, workDir: w.workDir, env: w.env });
      try {
        const fresh = await h.request("fresh-session");
        const stale = await h.request("stale-session");
        const { rows: s } = await w.client.query("select id_hash, operator_id, extract(epoch from now() - auth_time)::int as age from fd_sessions where operator_id = $1", [VIEWER.id]);
        const age = (token) => s.find((x) => x.id_hash === createHash("sha256").update(token).digest("hex")).age;
        assert.equal(s.length, 2);
        assert.ok(age(fresh) < 60 && age(stale) > 600);
        const record = await h.request("notice-changed-record");
        // Judged by the application's own rule, in the shape it would be read.
        const check = path.join(folder(), "check.mts");
        fs.writeFileSync(check, `import { verifyGate } from ${JSON.stringify(pathToFileURL(path.join(ROOT, "src/lib/flightDeck/gates.ts")).href)};
          const { record, secret, op } = JSON.parse(process.env.INPUT!);
          const id = { findOperator: async () => op } as never; const at = new Date().toISOString();
          const out = []; for (const gate of ["public-form", "console"] as const) out.push(await verifyGate({ gate, approvedBy: op.id, approvedAt: at, detail: { record } }, secret, id));
          console.log(JSON.stringify(out));`);
        const op = { id: VIEWER.id, active: true, role: "founder", cognitoSub: VIEWER.subject };
        const out = execFileSync(process.execPath, ["--import", pathToFileURL(path.join(ROOT, "node_modules/tsx/dist/loader.mjs")).href, check], { cwd: ROOT, encoding: "utf8", env: { ...w.system, INPUT: JSON.stringify({ record, secret: w.env.FLIGHT_DECK_SESSION_SECRET, op }) } });
        assert.deepEqual(JSON.parse(out), [{ ok: false, reason: "notice-changed" }, { ok: false, reason: "wrong-gate" }]);
        assert.match(record, /TEST RECORD/);
      } finally {
        await h.stop();
      }
    });
    assert.equal(r.error, null, r.error?.stack);
    assert.equal(r.restored, true, r.restoreError?.message);
  });

  test("the helper refuses anything that is not the rehearsal, without loading application code", async () => {
    const w = await ready();
    const before = await rows(w.client);
    // No marker anywhere yet: nothing vouches for the run.
    const bare = await helper(w);
    assert.deepEqual([bare.code, bare.loaded, bare.values.length], [2, false, 0]);
    const r = await withFixtures(w.fixtures, async () => {
      const markerFile = path.join(w.workDir, MARKER_FILE);
      const marker = fs.readFileSync(markerFile, "utf8");
      const good = await helper(w);
      assert.deepEqual([good.code, good.loaded], [0, true], JSON.stringify(good.messages));
      const cases = {
        "started by itself": { channel: false },
        "any argument": { args: ["--fresh"] },
        "another session secret": { env: { FLIGHT_DECK_SESSION_SECRET: randomBytes(32).toString("hex") } },
        "a role": { env: { FLIGHT_DECK_AWS_ROLE_ARN: "arn:aws:iam::000000000000:role/example" } },
        "an AWS profile": { env: { AWS_PROFILE: "example" } },
        "an AWS session": { env: { AWS_SESSION_TOKEN: "example" } },
        "other AWS keys": { env: { AWS_ACCESS_KEY_ID: "AKIAEXAMPLEEXAMPLE00" } },
        "another Cognito pool": { env: { FLIGHT_DECK_COGNITO_USER_POOL_ID: "eu-west-2_Another01" } },
        "a staging deployment": { env: { FLIGHT_DECK_DEPLOYMENT: "staging" } },
        "a log elsewhere": { env: { FLIGHT_DECK_PROTECTIVE_ENDPOINT: "https://s3.eu-west-2.amazonaws.com" } },
        "a log that does not answer": { env: { FLIGHT_DECK_PROTECTIVE_ENDPOINT: "http://127.0.0.1:9" } },
        "a database elsewhere": { env: { FLIGHT_DECK_DATABASE_URL: w.env.FLIGHT_DECK_DATABASE_URL.replace("localhost", "db.example.invalid") } },
        "another database name": { env: { FLIGHT_DECK_DATABASE_URL: w.env.FLIGHT_DECK_DATABASE_URL.replace(DATABASE, "postgres") } },
        "a database without TLS": { env: { FLIGHT_DECK_DATABASE_URL: w.env.FLIGHT_DECK_DATABASE_URL.replace("verify-full", "disable") } },
        "no run folder": { unset: [RUN_DIR_VARIABLE] },
        "another run folder": { env: { [RUN_DIR_VARIABLE]: base } },
      };
      const names = Object.keys(cases);
      const outcomes = await Promise.all(names.map((k) => helper(w, cases[k])));
      outcomes.forEach((o, i) => assert.deepEqual([o.code, o.loaded, o.values.length], [2, false, 0], `${names[i]}: ${JSON.stringify(o.messages)}`));

      // The marker, missing or different, in any one of the three places.
      const forged = markerText(randomBytes(32).toString("hex"), w.env.FLIGHT_DECK_SESSION_SECRET);
      const places = {
        folder: [(v) => (v === null ? fs.rmSync(markerFile) : fs.writeFileSync(markerFile, v))],
        log: [(v) => (v === null ? w.s3.objects.delete(MARKER_OBJECT) : w.s3.objects.set(MARKER_OBJECT, Buffer.from(v)))],
        database: [(v) => w.client.query(`comment on database ${DATABASE} is ${v === null ? "null" : `'${v}'`}`)],
      };
      for (const [place, [put]] of Object.entries(places)) {
        for (const value of [null, forged]) {
          await put(value);
          const o = await helper(w);
          await put(marker);
          assert.deepEqual([o.code, o.loaded, o.values.length], [2, false, 0], `${place}, ${value ? "different" : "missing"}: ${JSON.stringify(o.messages)}`);
        }
      }

      // Identities.
      const changes = [
        ["a third operator", "insert into fd_operators (id, email, display_name, role, active, created_at) values ('usr_Third', 'third@rehearsal.invalid', 'x', 'operator', true, now())", "delete from fd_operators where id = 'usr_Third'"],
        ["another address", "update fd_operators set email = 'someone@example.invalid' where id = (select approved_by from fd_activation_gates)", `update fd_operators set email = '${APPROVER.email}' where email = 'someone@example.invalid'`],
        ["another relationship", "update fd_prospects set doc = jsonb_set(doc, '{displayName}', '\"Someone\"')", "update fd_prospects set doc = jsonb_set(doc, '{displayName}', '\"Rehearsal Person\"')"],
      ];
      for (const [name, change, undo] of changes) {
        await w.client.query(change);
        const o = await helper(w);
        await w.client.query(undo);
        assert.deepEqual([o.code, o.loaded, o.values.length], [2, false, 0], `${name}: ${JSON.stringify(o.messages)}`);
      }

      // Unknown requests: refused, and the helper ends.
      const bad = await Promise.all([{ request: "session" }, { request: "fresh-session", operator: "usr_x" }, "fresh-session", null, { request: ["fresh-session"] }, { gate: "console" }].map((m) => helper(w, { requests: [m] })));
      for (const o of bad) assert.deepEqual([o.code, o.values.length], [2, 0], JSON.stringify(o.messages));
      const sessions = (await w.client.query("select count(*)::int as n from fd_sessions where operator_id = $1", [VIEWER.id])).rows[0].n;
      assert.equal(sessions, 0, "a refused helper created a session");
    });
    assert.equal(r.error, null, r.error?.stack);
    assert.equal(r.restored, true, r.restoreError?.message);
    assert.equal(await rows(w.client), before);
  });

  test("after a failure in the middle of the matrix, every row is put back exactly", async () => {
    const w = await ready();
    const before = await rows(w.client);
    let visited = 0;
    const r = await withFixtures(w.fixtures, async ({ setRows }) => {
      for (const s of STATES) {
        await setRows({ ...s.rows, publicForm: s.rows.publicForm === "test-record" ? '{"approval":{},"sig":"x"}' : s.rows.publicForm });
        visited++;
        assert.notEqual(await rows(w.client), before);
        if (s.name === "gates-unsigned") throw new Error("injected failure");
      }
    });
    assert.equal(visited, 11);
    assert.match(r.error.message, /injected/);
    assert.equal(r.restored, true, r.restoreError?.message);
    assert.equal(await rows(w.client), before);
    assert.equal(fs.existsSync(path.join(w.workDir, MARKER_FILE)), false);
    assert.equal(w.s3.objects.has(MARKER_OBJECT), false);
    // The same when a write fails: no later state is prepared, opened or
    // written, and the rows still come back.
    const out = path.join(folder("out"), "out");
    const output = await openOutput({ path: out, repository: [] });
    fs.writeFileSync(path.join(out, "gates-approved-light-desktop.png"), "planted");
    const prepared = [];
    let visits = 0;
    const failedWrite = await withFixtures(w.fixtures, async ({ setRows }) =>
      runMatrix({
        prepare: async (s) => {
          prepared.push(s.name);
          await setRows({ ...s.rows, publicForm: s.rows.publicForm === "test-record" ? '{"approval":{},"sig":"x"}' : s.rows.publicForm });
        },
        visit: async () => (visits++, { wrong: [], png: Buffer.from("x"), status: 200, size: { width: 1, height: 1 } }),
        write: (name, png) => output.write(name, png),
      }),
    );
    assert.equal(failedWrite.error, null);
    assert.deepEqual(prepared, ["sign-in", "health", "gates-approved"]);
    assert.equal(visits, 12);
    assert.equal(failedWrite.value.complete, false);
    assert.deepEqual(failedWrite.value.failures, [`gates-approved: ${output.failure()}`]);
    // Two whole states, two images of the third, and the planted file.
    assert.equal(files(out).length, 4 + 4 + 2 + 1);
    await assert.rejects(output.write("capture-manifest.json", "{}"), /nothing more is written/);
    assert.equal(files(out).length, 11);
    assert.equal(failedWrite.restored, true, failedWrite.restoreError?.message);
    assert.equal(await rows(w.client), before);
    // A change the captures must never make is noticed, not hidden.
    const changed = await withFixtures(w.fixtures, async () => w.s3.objects.set("fd-rehearsal-protective-log/x", Buffer.from("x")));
    w.s3.objects.delete("fd-rehearsal-protective-log/x");
    assert.equal(changed.restored, false);
  });
});
