// Decision 63 (R12): where the synthetic production rehearsal may write, and
// the opt-in capture of the screens that exist only in production mode.
// Used only by rehearse-production.mjs. Run by itself, it does nothing.
//
// OUTPUT. Node opens files by name, so a folder replaced by a link between a
// check and a write redirects the file. Two things prevent that, in a small
// helper that Windows' own PowerShell compiles in memory:
// - the hold: the handles on the directory and on every folder above it do
//   not share delete access, so Windows refuses to rename any of them;
// - the walk: every file and folder is created by its whole path from the
//   drive's own handle, in one NtCreateFile call that refuses any link on the
//   way. If the directory were moved and a link left in its place, nothing
//   would be created anywhere.
// The walk alone would not notice another real folder put at the same path.
// Only the hold prevents that, so both are required. Linux has no such lock,
// so REHEARSAL_OUT is refused on every platform but Windows, before anything
// is written.
//
// BROWSER. A headless browser whose only route, loopback included, is a proxy
// in this process that refuses and counts everything. The one way to an
// answer is a relay: DevTools pauses each request, and a GET for the page the
// current state needs, or for /_next/static/, is asked of the rehearsal's own
// server. The controls prove this in every capture run, before any session
// is created or rehearsal page opened.
//
// Nothing here changes an operating-system, browser-policy, proxy, certificate
// or permission setting, and nothing clicks, types or submits on a page.
import { execFileSync, spawn } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import dgram from "node:dgram";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import pg from "pg";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// The promise, or `late` after ms; leaves no timer behind.
const within = (promise, ms, late) => {
  let timer;
  return Promise.race([promise, new Promise((r) => (timer = setTimeout(() => r(late), ms)))]).finally(() => clearTimeout(timer));
};
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const message = (e) => (e instanceof Error ? e.message : String(e));

export const HOST = "ops.rehearsal.invalid";
export const ORIGIN = `https://${HOST}`;
export const RESULTS_FILE = "production-rehearsal.json";
export const MANIFEST_FILE = "capture-manifest.json";
export const VIEWPORTS = { desktop: [1440, 900, false], mobile: [390, 844, true] };
export const THEMES = ["dark", "light"];

// The rehearsal's fixed fictitious settings. The fixture helper refuses any
// other value, and any FLIGHT_DECK_* or AWS_* name that is not listed.
export const FIXED_SETTINGS = {
  NODE_ENV: "production",
  FLIGHT_DECK_MODE: "production",
  FLIGHT_DECK_COGNITO_REGION: "eu-west-2",
  FLIGHT_DECK_COGNITO_USER_POOL_ID: "eu-west-2_Rehearsal01",
  FLIGHT_DECK_COGNITO_CLIENT_ID: "rehearsalclientid0000000001",
  FLIGHT_DECK_COGNITO_DOMAIN: "https://tiro-rehearsal.auth.eu-west-2.amazoncognito.com",
  FLIGHT_DECK_PUBLIC_ORIGIN: ORIGIN,
  FLIGHT_DECK_PROTECTIVE_BUCKET: "fd-rehearsal-protective-log",
  FLIGHT_DECK_PROTECTIVE_REGION: "eu-west-2",
  FLIGHT_DECK_PUBLIC_FORM_ENABLED: "true",
  FLIGHT_DECK_OUTBOUND_EMAIL_ENABLED: "true",
  AWS_ACCESS_KEY_ID: "rehearsal",
  AWS_SECRET_ACCESS_KEY: "rehearsal",
};
export const RUN_SETTINGS = ["FLIGHT_DECK_DATABASE_URL", "FLIGHT_DECK_DATABASE_CA_PEM", "FLIGHT_DECK_EMAIL_HASH_PEPPER", "FLIGHT_DECK_SESSION_SECRET", "FLIGHT_DECK_WORKER_TOKEN", "FLIGHT_DECK_MONITOR_TOKEN", "FLIGHT_DECK_COGNITO_CLIENT_SECRET", "FLIGHT_DECK_PROTECTIVE_ENDPOINT"];
export const DATABASE = "flight_deck_rehearsal";
export const APPROVER = { email: "founder@rehearsal.invalid", name: "Rehearsal Founder", subject: "rehearsal-subject-0001" };
export const VIEWER = { id: "usr_RehearsalViewer2", email: "founder-two@rehearsal.invalid", name: "Rehearsal Founder Two", subject: "rehearsal-subject-0002" };
export const TEST_PERSON = { name: "Rehearsal Person", email: "person@rehearsal.invalid" };
export const RUN_DIR_VARIABLE = "REHEARSAL_RUN_DIR";
export const RUN_DIR_PREFIX = "fd-rehearsal-";
export const MARKER_FILE = "run-marker.json";
export const MARKER_OBJECT = "fd-rehearsal-run/marker.json";
// Ties the marker to the session secret without revealing either.
export const markerText = (run, sessionSecret) => JSON.stringify({ run, secret: createHmac("sha256", sessionSecret).update(`fd-rehearsal-run:${run}`).digest("hex") });

// ---------- Arguments and output, judged before anything else ----------

const refuse = (refusal) => ({ refusal, output: null, capture: false });
const samePath = (a, b) => a.toLowerCase() === b.toLowerCase();
const isInside = (child, parent) => child.toLowerCase().startsWith(`${parent.replace(/\\+$/, "").toLowerCase()}\\`);
const DEVICE_NAME = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\.|$)/i;

const withoutGitVariables = (env) => Object.fromEntries(Object.entries(env).filter(([name]) => !/^GIT_/i.test(name)));
const git = (root, env, ...args) => execFileSync("git", args, { cwd: root, env: withoutGitVariables(env), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true });

// Every checkout of this repository, and its Git directories.
export function repositoryDirectories(root, env = process.env) {
  const checkouts = git(root, env, "worktree", "list", "--porcelain", "-z")
    .split("\0")
    .filter((l) => l.startsWith("worktree "))
    .map((l) => l.slice("worktree ".length));
  if (!checkouts.length) throw new Error("Git listed no checkout");
  const dirs = [root, ...checkouts, git(root, env, "rev-parse", "--path-format=absolute", "--git-common-dir").trim(), git(root, env, "rev-parse", "--absolute-git-dir").trim()];
  const out = new Set();
  for (const d of dirs) {
    if (!d) throw new Error("Git gave no directory");
    out.add(path.win32.normalize(d));
    // A checkout whose folder is gone is still compared by its listed path.
    if (fs.existsSync(d)) out.add(fs.realpathSync.native(d));
  }
  return [...out];
}

// Returns { path, repository } or throws with the reason. Writes nothing.
export function judgeOutputPath(value, root, env = process.env) {
  if (value === "") throw new Error("REHEARSAL_OUT is set but empty");
  if (!/^[A-Za-z]:[\\/]/.test(value)) throw new Error("REHEARSAL_OUT must be an absolute path on a local drive");
  const parts = value.slice(3).split(/[\\/]/);
  if (parts.at(-1) === "") parts.pop();
  if (!parts.length) throw new Error("REHEARSAL_OUT must name a directory, not a drive");
  for (const p of parts) {
    if (p === "" || p === "." || p === "..") throw new Error("REHEARSAL_OUT must not contain '.', '..' or empty segments");
    if (/[<>:"|?*\u0000-\u001f]/.test(p) || /[. ]$/.test(p) || DEVICE_NAME.test(p) || p.length > 255 || !p.isWellFormed()) throw new Error("REHEARSAL_OUT contains a name Windows treats specially");
  }
  const out = `${value[0].toUpperCase()}:\\${parts.join("\\")}`;
  let repository;
  try {
    repository = repositoryDirectories(root, env);
  } catch (e) {
    throw new Error(`Git cannot list this repository's checkouts: ${message(e).split("\n")[0]}`);
  }
  for (const d of repository) {
    if (samePath(out, d) || isInside(out, d) || isInside(d, out)) throw new Error("REHEARSAL_OUT is a checkout or Git directory of this repository, or is inside or around one");
  }
  const identity = (p) => {
    const st = fs.statSync(p, { bigint: true });
    return `${st.dev}:${st.ino}`;
  };
  const checkouts = new Set(repository.filter((d) => fs.existsSync(d)).map(identity));
  // Each existing level must be a real folder, reached by its own name. The
  // listing of its parent marks every kind of reparse point as a link; lstat
  // knows only symbolic links and junctions, and calls others directories.
  let at = out.slice(0, 3);
  for (const [i, p] of parts.entries()) {
    const listed = fs.readdirSync(at, { withFileTypes: true }).filter((e) => samePath(e.name, p));
    at = path.win32.join(at, p);
    const last = i === parts.length - 1;
    if (listed.length > 1) throw new Error("REHEARSAL_OUT has a name that differs from another only by letter case");
    if (listed[0]?.isSymbolicLink()) throw new Error("REHEARSAL_OUT is, or is inside, a link, junction or other reparse point");
    const st = fs.lstatSync(at, { throwIfNoEntry: false });
    if (!st) {
      if (last) break;
      throw new Error("the parent of REHEARSAL_OUT does not exist");
    }
    if (!listed.length) throw new Error("REHEARSAL_OUT is not canonical (a short name)");
    if (!listed[0].isDirectory() || !st.isDirectory()) throw new Error("REHEARSAL_OUT is, or is inside, something that is not a directory");
    if (!samePath(fs.realpathSync.native(at), at)) throw new Error("REHEARSAL_OUT is not canonical (a short name, substituted or network drive, or link)");
    if (checkouts.has(identity(at))) throw new Error("REHEARSAL_OUT is inside this repository under another name");
    if (last && fs.readdirSync(at).length) throw new Error("REHEARSAL_OUT is not empty");
  }
  return { path: out, repository };
}

export function judgeInvocation({ argv, env, root, platform = process.platform }) {
  const capture = argv.length === 1 && argv[0] === "--capture";
  if (argv.length && !capture) return refuse(`unknown argument(s): only --capture is accepted, once (got ${argv.length})`);
  const value = env.REHEARSAL_OUT;
  if (value === undefined) return capture ? refuse("--capture needs REHEARSAL_OUT") : { refusal: null, output: null, capture: false };
  if (value === "") return refuse("REHEARSAL_OUT is set but empty");
  if (platform !== "win32") return refuse(`REHEARSAL_OUT is supported only on Windows: on ${platform} confinement of the output is not proved (decision 63)`);
  try {
    const output = judgeOutputPath(value, root, env);
    let commit = null;
    if (capture) {
      const inherited = Object.keys(env).filter((n) => /^(FLIGHT_DECK|AWS)_/i.test(n));
      if (inherited.length) return refuse(`captures refuse inherited settings: ${inherited.join(", ")}`);
      if (git(root, env, "status", "--porcelain", "--untracked-files=no").trim()) return refuse("captures need every tracked file to match the commit");
      commit = git(root, env, "rev-parse", "HEAD").trim();
      if (!/^[a-f0-9]{40,64}$/.test(commit)) return refuse("Git gave no commit");
    }
    return { refusal: null, output, capture, commit };
  } catch (e) {
    return refuse(message(e));
  }
}

// ---------- Confined output (Windows) ----------

// C# 5, compiled in memory by Windows PowerShell. Every name it creates is a
// fixed one, below the held directory. Nothing is created, renamed or deleted
// by a path that could lead elsewhere: creation is the walk, and what it
// created is renamed or deleted only through its own handle. The test file
// replaces the two HOLD values to show what happens without the hold; no
// caller can.
export const CONFINE_SOURCE = String.raw`
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Win32.SafeHandles;

public static class FdConfine {
  static readonly uint HOLD_SHARE = 3u;
  static readonly bool HOLD_FILE = true;
  const string HoldName = ".fd-rehearsal-hold", ProofName = ".fd-rehearsal-proof";
  static readonly Regex Allowed = new Regex("^(production-rehearsal\\.json|capture-manifest\\.json|[a-z]+(-[a-z]+)*-(dark|light)-(desktop|mobile)\\.png)\\z", RegexOptions.CultureInvariant);

  [StructLayout(LayoutKind.Sequential)] struct USTR { public ushort Length, MaximumLength; public IntPtr Buffer; }
  [StructLayout(LayoutKind.Sequential)] struct OATTR { public int Length; public IntPtr RootDirectory, ObjectName; public uint Attributes; public IntPtr Sd, Sqos; }
  [StructLayout(LayoutKind.Sequential)] struct IOSB { public IntPtr Status, Information; }
  [StructLayout(LayoutKind.Sequential)] struct FILEID { public ulong Volume, Low, High; }
  [StructLayout(LayoutKind.Sequential)] struct ATTRTAG { public uint Attributes, Tag; }
  [DllImport("ntdll.dll")] static extern int NtCreateFile(out SafeFileHandle h, uint access, ref OATTR oa, out IOSB io, IntPtr alloc, uint attrs, uint share, uint disp, uint opts, IntPtr ea, uint eaLen);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern SafeFileHandle CreateFileW(string p, uint access, uint share, IntPtr sa, uint disp, uint flags, IntPtr t);
  [DllImport("kernel32.dll", EntryPoint = "GetFileInformationByHandleEx", SetLastError = true)] static extern bool GetId(SafeFileHandle h, int cls, out FILEID i, int size);
  [DllImport("kernel32.dll", EntryPoint = "GetFileInformationByHandleEx", SetLastError = true)] static extern bool GetAttr(SafeFileHandle h, int cls, out ATTRTAG i, int size);
  [DllImport("kernel32.dll", EntryPoint = "GetFileInformationByHandleEx", SetLastError = true)] static extern bool GetDir(SafeFileHandle h, int cls, byte[] b, int size);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetFileInformationByHandle(SafeFileHandle h, int cls, ref int info, int size);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern uint GetFinalPathNameByHandleW(SafeFileHandle h, StringBuilder b, uint n, uint f);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern uint GetDriveTypeW(string root);
  [DllImport("ntdll.dll")] static extern int NtSetInformationFile(SafeFileHandle h, out IOSB io, byte[] b, int len, int cls);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool WriteFile(SafeFileHandle h, byte[] b, int n, out int done, IntPtr ov);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool FlushFileBuffers(SafeFileHandle h);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool DeviceIoControl(SafeFileHandle h, uint code, byte[] inb, int inl, IntPtr outb, int outl, out int ret, IntPtr ov);

  class Refused : Exception { public Refused(string m) : base(m) {} }
  class Level { public SafeFileHandle H; public string Id, Path; }
  static readonly List<Level> chain = new List<Level>();
  static readonly List<Level> finished = new List<Level>();
  static SafeFileHandle hold;
  static bool created;
  static Level Out { get { return chain[chain.Count - 1]; } }

  const uint LIST = 0x100081, DIR_RW = 0x1000A7, DIR_OWN = 0x1101A7, FILE_W = 0x110082, DELETE_ACCESS = 0x110080, ATTRIBUTES = 0x100180;
  const uint OPEN = 1, CREATE = 2, DIRECTORY = 0x200021, FILE = 0x200060, ON_CLOSE = 0x1000;
  const int NOT_FOUND = unchecked((int)0xC0000034), SHARING = unchecked((int)0xC0000043), LINK_ON_THE_WAY = unchecked((int)0xC000050B);

  // One plain name, relative to an open folder.
  static int Nt(SafeFileHandle root, string name, uint access, uint share, uint disp, uint opts, out SafeFileHandle h) {
    if (name.IndexOfAny(new char[] { '\\', '/', ':' }) >= 0) throw new Refused("a name must be a single plain name");
    return At(root, name, access, share, disp, opts, out h);
  }
  // The walk: a whole path from the drive's handle. A folder can be moved or
  // replaced; the drive's root cannot.
  static int Walk(string path, uint access, uint share, uint disp, uint opts, out SafeFileHandle h) {
    return At(chain[0].H, path.Substring(3), access, share, disp, opts, out h);
  }
  static SafeFileHandle New(string below, uint access, uint share, uint opts, string what) {
    SafeFileHandle h; int s = Walk(Out.Path + "\\" + below, access, share, CREATE, opts, out h);
    if (s != 0) throw new Refused(what + " (0x" + s.ToString("x8") + ")");
    return h;
  }
  // 0x1000: a link or other reparse point anywhere on the way is an error.
  static int At(SafeFileHandle root, string name, uint access, uint share, uint disp, uint opts, out SafeFileHandle h) {
    USTR us = new USTR { Length = (ushort)(name.Length * 2), MaximumLength = (ushort)(name.Length * 2 + 2), Buffer = Marshal.StringToHGlobalUni(name) };
    IntPtr p = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(USTR)));
    try {
      Marshal.StructureToPtr(us, p, false);
      OATTR oa = new OATTR { Length = Marshal.SizeOf(typeof(OATTR)), RootDirectory = root.DangerousGetHandle(), ObjectName = p, Attributes = 0x1040 };
      IOSB io;
      return NtCreateFile(out h, access, ref oa, out io, IntPtr.Zero, 0x80, share, disp, opts, IntPtr.Zero, 0);
    } finally { Marshal.FreeHGlobal(us.Buffer); Marshal.FreeHGlobal(p); GC.KeepAlive(root); }
  }
  static string Long(string p) { return p.StartsWith("\\\\") ? p : "\\\\?\\" + p; }
  static SafeFileHandle ByPath(string p, uint access) { return CreateFileW(Long(p), access, 7, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero); }
  static string Id(SafeFileHandle h) {
    FILEID i; if (!GetId(h, 18, out i, Marshal.SizeOf(typeof(FILEID)))) throw new Refused("the file system gave no file ID");
    return i.Volume.ToString("x") + ":" + i.High.ToString("x16") + i.Low.ToString("x16");
  }
  static uint Attributes(SafeFileHandle h) {
    ATTRTAG a; if (!GetAttr(h, 9, out a, 8)) throw new Refused("the file system gave no attributes");
    return a.Attributes;
  }
  static string Final(SafeFileHandle h) {
    StringBuilder b = new StringBuilder(33000); uint n = GetFinalPathNameByHandleW(h, b, 33000, 0);
    if (n == 0 || n >= 33000) throw new Refused("the file system gave no canonical path");
    string s = b.ToString(); return s.StartsWith("\\\\?\\") ? s.Substring(4) : s;
  }
  static bool Same(string a, string b) { return string.Equals(a, b, StringComparison.OrdinalIgnoreCase); }
  static bool Inside(string c, string p) { return c.StartsWith(p.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase); }
  static void Plain(SafeFileHandle h, string expected) {
    uint a = Attributes(h);
    if ((a & 0x400) != 0) throw new Refused("a folder is a link, junction or other reparse point");
    if ((a & 0x10) == 0) throw new Refused("not a directory");
    if (!Same(Final(h), expected)) throw new Refused("a folder is not where its name says");
  }
  static List<string> Names(SafeFileHandle h) {
    List<string> names = new List<string>(); byte[] b = new byte[65536]; int cls = 11;
    while (GetDir(h, cls, b, b.Length)) {
      cls = 10;
      for (int at = 0; ; ) {
        string n = Encoding.Unicode.GetString(b, at + 104, BitConverter.ToInt32(b, at + 60));
        if (n != "." && n != "..") names.Add(n);
        int next = BitConverter.ToInt32(b, at); if (next == 0) break; at += next;
      }
    }
    int e = Marshal.GetLastWin32Error(); if (e != 18) throw new Refused("the directory cannot be listed (" + e + ")");
    return names;
  }
  // Through the handle. The first form frees the name as this handle closes,
  // even if a virus scanner, say, still has the file open. A folder whose last
  // file was deleted a moment ago can still count as not empty (145).
  static void Delete(SafeFileHandle h) {
    int now = 3, yes = 1;
    for (int i = 0; i < 100; i++) {
      if (SetFileInformationByHandle(h, 21, ref now, 4) || SetFileInformationByHandle(h, 4, ref yes, 4) || Marshal.GetLastWin32Error() != 145) return;
      System.Threading.Thread.Sleep(10);
    }
  }
  static void Release(SafeFileHandle h) { if (!h.IsClosed) { Delete(h); h.Dispose(); } }

  // The held folders are not this repository's, under any name.
  static void Apart(string path, string[] repository) {
    foreach (string r in repository) {
      if (Same(path, r) || Inside(path, r) || Inside(r, path)) throw new Refused("the directory is in or around this repository");
      using (SafeFileHandle h = CreateFileW(Long(r), 0x80, 7, IntPtr.Zero, 3, 0x02000000, IntPtr.Zero)) {
        if (h.IsInvalid) { int e = Marshal.GetLastWin32Error(); if (e == 2 || e == 3) continue; throw new Refused("a checkout cannot be identified (" + e + ")"); }
        string id = Id(h), f = Final(h);
        foreach (Level l in chain) if (l.Id == id) throw new Refused("the directory is inside this repository under another name");
        if (Same(path, f) || Inside(path, f) || Inside(f, path)) throw new Refused("the directory is in or around this repository");
      }
    }
  }
  // Opens and records every level from the drive down, each relative to the
  // one before it, creating only the last if it does not exist, and only
  // after the folders above it are held and shown to be no checkout's.
  static void Open(string path, string[] repository) {
    string drive = path.Substring(0, 3); uint type = GetDriveTypeW(drive);
    if (type < 2 || type == 4) throw new Refused("not a local drive");
    SafeFileHandle root = CreateFileW(drive, LIST, HOLD_SHARE, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero);
    if (root.IsInvalid) throw new Refused("the drive cannot be held (" + Marshal.GetLastWin32Error() + ")");
    Plain(root, drive); chain.Add(new Level { H = root, Id = Id(root), Path = drive });
    string[] parts = path.Substring(3).Split('\\');
    try {
      for (int i = 0; i < parts.Length; i++) {
        bool last = i == parts.Length - 1; Level up = Out; SafeFileHandle h; string at = up.Path.TrimEnd('\\') + "\\" + parts[i];
        if (last) Apart(path, repository);
        int s = Nt(up.H, parts[i], last ? DIR_RW : LIST, HOLD_SHARE, OPEN, DIRECTORY, out h);
        if (last && s == NOT_FOUND) { Step("before-directory"); s = Walk(at, DIR_OWN, HOLD_SHARE, CREATE, DIRECTORY, out h); created = s == 0; }
        if (s != 0) throw new Refused("a folder cannot be held (0x" + s.ToString("x8") + ")");
        Level l = new Level { H = h, Path = at }; chain.Add(l);
        Plain(h, l.Path); l.Id = Id(h);
      }
      if (Names(Out.H).Count != 0) throw new Refused("the directory is not empty");
      Apart(path, repository);
      Step("before-hold");
      if (HOLD_FILE) hold = New(HoldName, FILE_W, 1, FILE | ON_CLOSE, "the hold file cannot be created");
    } catch { RemoveCreated(); throw; }
  }
  // Only a directory this run created, only if empty, through the handle that
  // created it: it is never let go in between.
  static void RemoveCreated() {
    if (!created) return;
    created = false; if (hold != null) { Release(hold); hold = null; }
    Release(Out.H); chain.RemoveAt(chain.Count - 1);
  }
  static void Verify() {
    foreach (Level l in chain) {
      Plain(l.H, l.Path);
      if (Id(l.H) != l.Id) throw new Refused("a held folder changed identity");
      using (SafeFileHandle h = ByPath(l.Path, 0x80)) {
        if (h.IsInvalid) throw new Refused("a held folder is no longer at its path");
        if (Id(h) != l.Id) throw new Refused("a different folder is at a held folder's path");
      }
    }
    if (HOLD_FILE && (hold == null || !Same(Final(hold), Out.Path + "\\" + HoldName))) throw new Refused("the hold file is not in the held directory");
  }

  static int Junction(SafeFileHandle h, string target) {
    byte[] s = Encoding.Unicode.GetBytes("\\??\\" + target), p = Encoding.Unicode.GetBytes(target); int len = s.Length + p.Length + 4, ret;
    byte[] b = new byte[16 + len];
    BitConverter.GetBytes(0xA0000003u).CopyTo(b, 0); BitConverter.GetBytes((ushort)(8 + len)).CopyTo(b, 4);
    BitConverter.GetBytes((ushort)s.Length).CopyTo(b, 10); BitConverter.GetBytes((ushort)(s.Length + 2)).CopyTo(b, 12); BitConverter.GetBytes((ushort)p.Length).CopyTo(b, 14);
    s.CopyTo(b, 16); p.CopyTo(b, 18 + s.Length);
    return DeviceIoControl(h, 0x900A4, b, b.Length, IntPtr.Zero, 0, out ret, IntPtr.Zero) ? 0 : Marshal.GetLastWin32Error();
  }
  // Through the folder's own handle, to a name in another held folder.
  static int Rename(SafeFileHandle h, SafeFileHandle to, string name) {
    byte[] n = Encoding.Unicode.GetBytes(name), b = new byte[24 + n.Length]; IOSB io;
    BitConverter.GetBytes(to.DangerousGetHandle().ToInt64()).CopyTo(b, 8); BitConverter.GetBytes(n.Length).CopyTo(b, 16); n.CopyTo(b, 20);
    return NtSetInformationFile(h, out io, b, b.Length, 10);
  }
  // What anyone else is told who asks for the access a rename needs.
  static int AskToRename(SafeFileHandle parent, string name) {
    SafeFileHandle h; int s = Nt(parent, name, DELETE_ACCESS, 7, OPEN, DIRECTORY, out h); h.Dispose(); return s;
  }
  static void Must(bool ok, string what) { if (!ok) throw new Refused("this volume fails the hold's proof: " + what); }
  static SafeFileHandle Keep(List<SafeFileHandle> kept, string name, bool folder) {
    Step("before-" + name);
    SafeFileHandle h = New(name == "" ? ProofName : ProofName + "\\" + name, folder ? DIR_OWN : FILE_W, folder ? HOLD_SHARE : 1, (folder ? DIRECTORY : FILE) | ON_CLOSE, "a proof file or folder cannot be created");
    kept.Add(h); return h;
  }
  // Shows, on this volume, that a held folder and its parent cannot be renamed
  // or made into a junction by anyone else, that the same rename and junction
  // work for the holder, and that the walk refuses a link that an ordinary
  // name follows. Every file and folder is held from its creation until it is
  // deleted, which Windows does as its handle closes. The junction can still
  // be pointed elsewhere, which no hold prevents, so nothing is created,
  // written or deleted through it: the control only opens an existing file.
  static void Prove() {
    Verify();
    for (int i = 1; i < chain.Count; i++) Must(AskToRename(chain[i - 1].H, chain[i].Path.Substring(chain[i].Path.LastIndexOf('\\') + 1)) != 0, "a held folder can be opened for renaming");
    List<SafeFileHandle> kept = new List<SafeFileHandle>(); SafeFileHandle x;
    try {
      SafeFileHandle proof = Keep(kept, "", true), away = Keep(kept, "away", true), decoy = Keep(kept, "decoy", true), marker = Keep(kept, "decoy\\marker", false), held = Keep(kept, "held", true);
      string target = Out.Path + "\\" + ProofName + "\\decoy", through = Out.Path + "\\" + ProofName + "\\held\\marker";
      SafeFileHandle inner = Keep(kept, "held\\inner", false);
      Must(AskToRename(proof, "held") == SHARING, "a held folder can be renamed");
      Must(AskToRename(Out.H, ProofName) == SHARING, "the parent of a held folder can be renamed");
      Must(Nt(proof, "held", ATTRIBUTES, 7, OPEN, DIRECTORY, out x) == 0, "a held folder cannot be opened");
      using (x) Must(Junction(x, target) != 0, "a held folder was turned into a junction");
      Release(inner);
      Must(Rename(held, away, "held") == 0, "the rename used as a control failed");
      Must(Junction(Keep(kept, "held", true), target) == 0, "the junction used as a control failed");
      Step("before-follow");
      using (x = CreateFileW(Long(through), 0x80, 7, IntPtr.Zero, 3, 0x02000000, IntPtr.Zero)) Must(!x.IsInvalid && Id(x) == Id(marker), "an ordinary name did not follow the junction to the proof's own file");
      int s = Walk(through, 0x100080, 7, OPEN, FILE, out x); x.Dispose();
      Must(s == LINK_ON_THE_WAY, "a path through a junction was not refused");
    } finally {
      for (int i = kept.Count - 1; i >= 0; i--) { Step("before-release-" + i); Release(kept[i]); }
    }
    Verify();
    foreach (string n in Names(Out.H)) if (n != HoldName) throw new Refused("the proof left something behind");
  }

  static bool stepwise;
  static void Step(string s) {
    if (!stepwise) return;
    Console.Out.WriteLine("STEP\t" + s); Console.Out.Flush();
    if (Console.In.ReadLine() != "GO") throw new Refused("stopped");
  }
  // Straight to the handle. A FileStream would own the handle, and close it
  // whenever the stream itself was collected.
  static void Put(SafeFileHandle h, byte[] data) {
    byte[] part = new byte[65536];
    for (int at = 0, done; at < data.Length; at += done) {
      int n = Math.Min(part.Length, data.Length - at); Buffer.BlockCopy(data, at, part, 0, n);
      if (!WriteFile(h, part, n, out done, IntPtr.Zero) || done <= 0) throw new Refused("the file cannot be written (" + Marshal.GetLastWin32Error() + ")");
    }
    if (!FlushFileBuffers(h)) throw new Refused("the file cannot be written (" + Marshal.GetLastWin32Error() + ")");
  }
  static string Write(string name, byte[] data) {
    if (!Allowed.IsMatch(name)) throw new Refused("not an output file name of the rehearsal");
    Step("before-verify"); Verify();
    Step("before-create");
    // A finished file is held too, until the final inventory is confirmed.
    SafeFileHandle h = New(name, FILE_W, 1, FILE, "the file cannot be created"); bool keep = false;
    try {
      try {
        Step("before-confirm");
        if (!Same(Final(h), Out.Path + "\\" + name)) throw new Refused("the new file is not in the recorded directory");
        Verify();
        Step("before-write");
        if (!Same(Final(h), Out.Path + "\\" + name)) throw new Refused("the new file is not in the recorded directory");
      } catch { Delete(h); throw; }
      Put(h, data);
      if (HOLD_FILE) { finished.Add(new Level { H = h, Id = Id(h), Path = Out.Path + "\\" + name }); keep = true; }
    } finally { if (!keep) h.Dispose(); }
    Step("after-write"); Verify();
    using (SHA256 sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(data)).Replace("-", "").ToLowerInvariant();
  }
  // Exactly the expected files, each still the one that was written.
  static void Inventory(string[] expected, bool holding) {
    List<string> names = Names(Out.H), wanted = new List<string>(expected);
    if (holding) wanted.Add(HoldName);
    names.Sort(StringComparer.Ordinal); wanted.Sort(StringComparer.Ordinal);
    if (string.Join("|", names.ToArray()) != string.Join("|", wanted.ToArray()) || (HOLD_FILE && finished.Count != expected.Length)) throw new Refused("the output directory does not hold exactly the files that were written");
    foreach (Level f in finished) using (SafeFileHandle h = ByPath(f.Path, 0x80)) if (h.IsInvalid || Id(h) != f.Id || !Same(Final(f.H), f.Path)) throw new Refused("a finished file is not the one that was written");
  }
  // Everything stays held until the inventory is confirmed. Then the hold file
  // goes, the finished files last, once it is seen that only they remain.
  static string Close(string[] expected) {
    try {
      Step("before-inventory"); Verify(); Inventory(expected, HOLD_FILE);
      Step("before-hold-release"); if (hold != null) { Release(hold); hold = null; }
      Step("before-last-look"); Inventory(expected, false);
      return string.Join("|", expected);
    } finally { foreach (Level f in finished) f.H.Dispose(); finished.Clear(); }
  }

  public static void Serve() {
    Console.Out.WriteLine("READY"); Console.Out.Flush();
    for (string line; (line = Console.In.ReadLine()) != null; ) {
      string reply;
      try {
        string[] a = line.Split('\t'); Func<int, string> text = delegate(int i) { return Encoding.UTF8.GetString(Convert.FromBase64String(a[i])); };
        switch (a[0]) {
          case "OPEN": stepwise = a[1] == "stepwise"; Open(text(2), text(3).Split(new char[] { '\n' }, StringSplitOptions.RemoveEmptyEntries)); reply = "OK\t" + chain.Count; break;
          case "PROVE": stepwise = a[1] == "stepwise"; try { Prove(); } catch { RemoveCreated(); throw; } reply = "OK\t"; break;
          case "WRITE": stepwise = a[1] == "stepwise"; reply = "OK\t" + Write(text(2), Convert.FromBase64String(a[3])); break;
          case "CLOSE": stepwise = a[1] == "stepwise"; reply = "OK\t" + Close(text(2).Split(new char[] { '\n' }, StringSplitOptions.RemoveEmptyEntries)); break;
          default: reply = "ERR\tunknown request"; break;
        }
      } catch (Refused e) { reply = "ERR\t" + e.Message; }
      catch (Exception e) { reply = "ERR\tunexpected " + e.GetType().Name; }
      Console.Out.WriteLine(reply); Console.Out.Flush();
    }
  }
}
`;

const HOST_COMMAND = "$ErrorActionPreference='Stop'; Add-Type -TypeDefinition ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadLine()))); [FdConfine]::Serve()";

// Starts the helper. It holds nothing until open(). If this process ends, its
// input closes, it exits, and Windows releases the handles and the hold file.
export async function startConfinement(source = CONFINE_SOURCE) {
  const systemRoot = fs.realpathSync.native(process.env.SystemRoot ?? "C:\\Windows");
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "fd-rehearsal-out-"));
  const child = spawn(path.join(systemRoot, "System32\\WindowsPowerShell\\v1.0\\powershell.exe"), ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", HOST_COMMAND], {
    cwd: systemRoot,
    env: { SystemRoot: systemRoot, PATH: path.join(systemRoot, "System32"), TEMP: temp, TMP: temp },
    stdio: ["pipe", "pipe", "ignore"],
    windowsHide: true,
  });
  const exited = new Promise((r) => child.once("close", r));
  let waiting = null;
  let onStep = null;
  const settle = (error, value) => {
    const w = waiting;
    waiting = null;
    if (!w) return;
    clearTimeout(w.timer);
    if (error) w.reject(error);
    else w.resolve(value);
  };
  createInterface({ input: child.stdout }).on("line", async (line) => {
    const [kind, rest = ""] = line.split("\t");
    if (kind === "STEP") {
      try {
        await onStep?.(rest);
      } finally {
        child.stdin.write("GO\n");
      }
    } else if (kind === "ERR") settle(new Error(rest));
    else settle(null, rest);
  });
  child.stdin.on("error", () => undefined);
  child.on("error", (e) => settle(e));
  void exited.then(() => settle(new Error("the output helper stopped")));
  const send = (line, ms = 30_000) =>
    new Promise((resolve, reject) => {
      if (waiting) return reject(new Error("the output helper is busy"));
      if (child.exitCode !== null) return reject(new Error("the output helper has stopped"));
      const timer = setTimeout(() => {
        settle(new Error("the output helper did not answer"));
        child.kill();
      }, ms);
      waiting = { resolve, reject, timer };
      child.stdin.write(`${line}\n`);
    });
  const b64 = (s) => Buffer.from(s).toString("base64");
  const stop = async () => {
    child.stdin.end();
    await within(exited, 5000);
    child.kill();
    await exited;
  };
  try {
    await send(b64(source), 60_000);
  } catch (e) {
    await stop();
    throw e;
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
  // With `step`, the helper stops before each step and waits for it (tests).
  const mode = (step) => {
    onStep = step;
    return step ? "stepwise" : "direct";
  };
  return {
    pid: child.pid,
    open: (dir, repository, step = null) => send(`OPEN\t${mode(step)}\t${b64(dir)}\t${b64(repository.join("\n"))}`, step ? 60_000 : 30_000),
    prove: (step = null) => send(`PROVE\t${mode(step)}`, step ? 60_000 : 30_000),
    write: (name, data, step = null) => send(`WRITE\t${mode(step)}\t${b64(name)}\t${b64(data)}`, 60_000),
    // The names the directory must hold, no more and no fewer.
    close: (expected, step = null) => send(`CLOSE\t${mode(step)}\t${b64(expected.join("\n"))}`, 60_000),
    stop,
  };
}

const variants = (s) => [s, encodeURIComponent(s), Buffer.from(s).toString("base64"), Buffer.from(s).toString("base64url"), JSON.stringify(s).slice(1, -1)];
export function findSecret(text, secrets) {
  return [...secrets].some((s) => variants(s).some((v) => text.includes(v)));
}

// The verified output directory for one run. The first write or close that
// fails, for any reason, is final: the helper is stopped, and nothing more
// can be written.
export async function openOutput(judged, source = CONFINE_SOURCE) {
  const helper = await startConfinement(source);
  try {
    await helper.open(judged.path, judged.repository);
    await helper.prove();
  } catch (e) {
    await helper.stop();
    throw e;
  }
  const secrets = new Set();
  const written = [];
  let failed = null;
  const once = async (work) => {
    if (failed) throw new Error(`nothing more is written, because an earlier write failed: ${failed}`);
    try {
      return await work();
    } catch (e) {
      failed ??= message(e);
      await helper.stop();
      throw e;
    }
  };
  return {
    directory: judged.path,
    secrets,
    failure: () => failed,
    protect: (values) => values.filter((v) => typeof v === "string" && v.length >= 16).forEach((v) => secrets.add(v)),
    write: (name, data) =>
      once(async () => {
        const bytes = Buffer.from(data);
        if (!name.endsWith(".png") && findSecret(bytes.toString("utf8"), secrets)) throw new Error(`${name} contains a secret of this run; not written`);
        const expected = sha256(bytes);
        if ((await helper.write(name, bytes)) !== expected) throw new Error(`${name} did not reach the output helper intact`);
        written.push(name);
        return expected;
      }),
    async close() {
      await once(() => helper.close(written));
      await helper.stop();
    },
  };
}

// ---------- The guard: refuses and counts everything ----------

const IP_LITERAL = /^(\d+\.\d+\.\d+\.\d+|\[?[0-9a-f:.]*:[0-9a-f:.]*\]?)$/i;
const hostOf = (target) => {
  try {
    const u = new URL(/^[a-z]+:\/\//i.test(target) ? target : `http://${target}`);
    return u.hostname.toLowerCase();
  } catch {
    return "";
  }
};
// After the controls only the browser's own background requests, to public
// names, may reach the guard. Anything else fails the run.
export function guardEntryIsFatal(entry) {
  const h = hostOf(entry.target ?? "");
  return h === "" || !h.includes(".") || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".invalid") || h.endsWith(".local") || IP_LITERAL.test(h);
}

export async function startGuard() {
  const log = [];
  const sockets = new Set();
  const note = (kind, target) => log.push({ kind, target: String(target ?? "") });
  const server = http.createServer((req, res) => {
    note("request", req.url);
    res.writeHead(403, { Connection: "close", "Content-Length": 0 });
    res.end();
  });
  const end = (socket) => {
    socket.on("error", () => undefined);
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
  };
  server.on("connect", (req, socket) => {
    note("connect", req.url);
    end(socket);
  });
  server.on("upgrade", (req, socket) => {
    note("upgrade", req.url);
    end(socket);
  });
  server.on("clientError", (_e, socket) => {
    note("unreadable", "");
    socket.destroy();
  });
  server.on("connection", (s) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  await new Promise((r, j) => server.once("error", j).listen(0, "127.0.0.1", r));
  return {
    port: server.address().port,
    log,
    listening: () => server.listening,
    connections: () => sockets.size,
    byHost: (from = 0) => {
      const out = {};
      for (const e of log.slice(from)) {
        const h = hostOf(e.target) || "(no readable request)";
        out[h] = (out[h] ?? 0) + 1;
      }
      return out;
    },
    stop: () =>
      new Promise((r) => {
        server.close(() => r());
        for (const s of sockets) s.destroy();
      }),
  };
}

// ---------- The relay: the only way to an answer ----------

const FORBIDDEN_PATHS = ["/flight-deck/auth", "/flight-deck/export", "/flight-deck/internal"];
const STATIC_PATH = /^\/_next\/static\/(?:[A-Za-z0-9_~-][A-Za-z0-9._~-]*\/)*[A-Za-z0-9_~-][A-Za-z0-9._~-]*$/;

// Judges the request exactly as the browser wrote it; nothing is repaired.
// `page` is the one page the current state needs, or null.
export function judgeRequest({ url, method, type = "Other" }, page) {
  const no = (reason, fatal) => ({ allow: null, reason, fatal });
  if (typeof url !== "string" || !url.startsWith(`${ORIGIN}/`)) return no("another host, port or scheme", true);
  const target = url.slice(ORIGIN.length);
  let decoded = target.split(/[?#]/)[0];
  try {
    for (let i = 0; i < 3; i++) decoded = decodeURIComponent(decoded);
  } catch {}
  const resolved = path.posix.normalize(decoded.replaceAll("\\", "/")).toLowerCase();
  if (FORBIDDEN_PATHS.some((p) => resolved === p || resolved.startsWith(`${p}/`))) return no("a forbidden path", true);
  if (method !== "GET") return no("a method other than GET", true);
  if (target.includes("#")) return no("a fragment", false);
  if (target.includes("?")) return no(/[?&]_rsc=/.test(target) ? "a link prefetch" : "a query string", false);
  if (/[%\\]|\/\/|\/\.{1,2}(\/|$)/.test(target)) return no("an encoded, doubled or dotted path", false);
  if (!page) return no("no page is open", false);
  if (type === "Document" && target === page) return { allow: "page" };
  if (STATIC_PATH.test(target)) return { allow: "static" };
  return no("not needed by this state", false);
}

const HOP_BY_HOP = new Set(["connection", "keep-alive", "transfer-encoding", "proxy-authenticate", "proxy-authorization", "te", "trailer", "upgrade"]);

// Asks the rehearsal's server, as the browser would, on loopback.
export function askServer(port, target, { cookie = null, accept = "*/*" } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { Host: HOST, Accept: accept, "Accept-Encoding": "identity", ...(cookie ? { Cookie: cookie } : {}) };
    const req = http.request({ host: "127.0.0.1", port, method: "GET", path: target, headers, agent: false }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("error", reject);
      res.on("end", () => {
        const out = [];
        for (let i = 0; i < res.rawHeaders.length; i += 2) if (!HOP_BY_HOP.has(res.rawHeaders[i].toLowerCase())) out.push({ name: res.rawHeaders[i], value: res.rawHeaders[i + 1] });
        resolve({ status: res.statusCode, headers: out, body: Buffer.concat(chunks), setsCookie: !!res.headers["set-cookie"] });
      });
    });
    req.setTimeout(20_000, () => req.destroy(new Error("the rehearsal's server did not answer")));
    req.on("error", reject);
    req.end();
  });
}

export const CONTROL_PAGE = "/__rehearsal-control";

export function createRelay({ port, onFatal, ask = askServer }) {
  const refused = [];
  let forwarded = 0;
  let withCookie = 0;
  let open = null; // { path, cookie, used, answer }
  let controls = false;
  let busy = 0;
  return {
    refused,
    counts: () => ({ forwarded, withCookie, refused: refused.length }),
    idle: () => busy === 0,
    controlsOn: (on) => (controls = on),
    openPage: (p, cookie) => (open = { path: p, cookie, used: false, answer: null }),
    closePage: () => (open = null),
    answer: () => open?.answer ?? null,
    async handle(params, send) {
      const { requestId, request, resourceType } = params;
      const fail = () => send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => undefined);
      busy++;
      try {
        if (controls && request.url === `${ORIGIN}${CONTROL_PAGE}` && request.method === "GET") {
          await send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html" }], body: Buffer.from("<!doctype html><title>control</title>").toString("base64") });
          return;
        }
        const verdict = judgeRequest({ url: request.url, method: request.method, type: resourceType }, open?.path ?? null);
        if (verdict.allow === "page" && open.used) Object.assign(verdict, { allow: null, reason: "the page was already served once", fatal: true });
        if (!verdict.allow) {
          refused.push({ url: request.url, method: request.method, type: resourceType, reason: verdict.reason });
          if (verdict.fatal && !controls) onFatal(`the browser asked for ${verdict.reason}`);
          await fail();
          return;
        }
        const page = open;
        const isPage = verdict.allow === "page";
        if (isPage) page.used = true;
        const cookie = isPage ? page.cookie : null;
        forwarded++;
        if (cookie) withCookie++;
        const res = await ask(port, request.url.slice(ORIGIN.length), { cookie, accept: request.headers?.Accept ?? "*/*" });
        if (res.setsCookie) {
          onFatal("a response tried to set a cookie");
          await fail();
          return;
        }
        if (isPage) page.answer = { status: res.status, body: res.body.toString("utf8") };
        await send("Fetch.fulfillRequest", { requestId, responseCode: res.status, responseHeaders: res.headers, body: res.body.toString("base64") });
      } catch (e) {
        onFatal(`the relay failed: ${message(e)}`);
        await fail();
      } finally {
        busy--;
      }
    },
  };
}

// ---------- The browser ----------

// Google Chrome only: the controls have been proved with no other browser.
export const BROWSERS = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"];
const ALL_TRAFFIC = "--proxy-bypass-list=<-loopback>";

export function browserArguments(guardPort, profile) {
  return [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--hide-scrollbars",
    "--window-size=1440,900",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    `--proxy-server=http://127.0.0.1:${guardPort}`,
    ALL_TRAFFIC,
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    "--disable-quic",
    "--webrtc-ip-handling-policy=disable_non_proxied_udp",
    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
    "about:blank",
  ];
}

// A start is refused unless its arguments are exactly the guarded ones, for a
// guard that is running. The only exception is the one test of the controls,
// which puts the usual loopback exemption back and must then fail step 1.
export function assertGuarded(args, { guard, profile, loopbackExemptionTest = false }) {
  if (!guard?.listening?.()) throw new Error("refused: the guard is not running");
  const expected = browserArguments(guard.port, profile).filter((a) => !(loopbackExemptionTest && a === ALL_TRAFFIC));
  if (JSON.stringify(args) !== JSON.stringify(expected)) throw new Error("refused: the browser would not start with the guard as its only route");
}

const BROWSER_ENV = ["SystemRoot", "SystemDrive", "windir", "TEMP", "TMP", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "ProgramFiles", "ProgramFiles(x86)", "ProgramData", "ComSpec", "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE"];

export async function startBrowser({ guard, workDir, args = null, loopbackExemptionTest = false }) {
  const profile = path.join(workDir, `browser-${randomBytes(6).toString("hex")}`);
  const finalArgs = args ?? browserArguments(guard?.port, profile).filter((a) => !(loopbackExemptionTest && a === ALL_TRAFFIC));
  assertGuarded(finalArgs, { guard, profile, loopbackExemptionTest });
  const exe = BROWSERS.find((p) => fs.existsSync(p));
  if (!exe) throw new Error("Google Chrome was not found");
  // This temporary profile only: no speculative connections. They would reach
  // the guard for the rehearsal's own host.
  fs.mkdirSync(path.join(profile, "Default"), { recursive: true });
  fs.writeFileSync(path.join(profile, "Default", "Preferences"), JSON.stringify({ net: { network_prediction_options: 2 } }));
  const child = spawn(exe, finalArgs, { stdio: "ignore", env: Object.fromEntries(BROWSER_ENV.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]])) });
  let gone = false;
  const exited = new Promise((r) => child.once("exit", r)).then(() => (gone = true));
  child.on("error", () => (gone = true));

  let ws = null;
  let closed = false;
  const pending = new Map();
  const removeProfile = async () => {
    for (let i = 0; i < 40 && fs.existsSync(profile); i++) {
      try {
        fs.rmSync(profile, { recursive: true, force: true });
      } catch {
        await sleep(250);
      }
    }
    return !fs.existsSync(profile);
  };
  // Once. `clean` is true only if the browser was still running, closed when
  // asked, and everything it had to say was received.
  let closing = null;
  const close = () => (closing ??= closeOnce());
  const closeOnce = async () => {
    const asked = !gone && ws?.readyState === 1;
    const drained = ws ? new Promise((r) => (ws.readyState === 3 ? r(true) : ws.addEventListener("close", () => r(true)))) : Promise.resolve(false);
    if (asked) ws.send(JSON.stringify({ id: 0, method: "Browser.close" }));
    await within(exited, asked ? 10_000 : 4000);
    const clean = asked && gone && (await within(drained, 4000, false));
    closed = true;
    if (!gone) child.kill();
    await within(exited, 4000);
    for (const p of pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error("the browser was closed"));
    }
    pending.clear();
    return { clean, removed: await removeProfile() };
  };
  try {
    let active = null;
    for (let i = 0; i < 200 && !active && !gone; i++) {
      await sleep(100);
      try {
        const lines = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n");
        if (lines.length >= 2 && lines[1].trim()) active = lines;
      } catch {}
    }
    if (!active) throw new Error("the browser did not start");
    ws = new WebSocket(`ws://127.0.0.1:${active[0].trim()}${active[1].trim()}`);
    await new Promise((r, j) => {
      ws.onopen = r;
      ws.onerror = () => j(new Error("the browser's debugging port did not answer"));
    });
    let seq = 0;
    const listeners = new Set();
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      const p = m.id ? pending.get(m.id) : null;
      if (p) {
        pending.delete(m.id);
        clearTimeout(p.timer);
        if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`));
        else p.resolve(m.result);
      } else if (m.method) for (const l of [...listeners]) l(m);
    };
    const sendTo = (sessionId, method, params = {}, ms = 20_000) =>
      new Promise((resolve, reject) => {
        if (closed) return reject(new Error("the browser was closed"));
        const id = ++seq;
        const timer = setTimeout(() => pending.delete(id) && reject(new Error(`${method} got no answer`)), ms);
        pending.set(id, { resolve, reject, method, timer });
        ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
    const { targetInfos } = await sendTo(null, "Target.getTargets");
    const page = targetInfos.find((t) => t.type === "page");
    const { sessionId } = await sendTo(null, "Target.attachToTarget", { targetId: page.targetId, flatten: true });
    const send = (method, params, ms) => sendTo(sessionId, method, params, ms);

    // Everything new is held before it runs. During the controls it is then
    // released (with interception, once that is on); afterwards, never.
    const state = { interceptWith: null, hold: false, onNewTarget: null };
    const intercept = (sid) => sendTo(sid, "Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    listeners.add(async (m) => {
      if (m.method === "Fetch.requestPaused") {
        const answer = (method, params) => sendTo(m.sessionId, method, params);
        if (state.interceptWith) await state.interceptWith.handle(m.params, answer);
        else await answer("Fetch.failRequest", { requestId: m.params.requestId, errorReason: "BlockedByClient" }).catch(() => undefined);
      }
      if (m.method === "Target.attachedToTarget" && m.params.targetInfo.targetId !== page.targetId) {
        const { sessionId: sid, targetInfo } = m.params;
        if (state.hold) {
          state.onNewTarget?.(targetInfo);
          if (targetInfo.type === "page") await sendTo(null, "Target.closeTarget", { targetId: targetInfo.targetId }).catch(() => undefined);
          return;
        }
        if (state.interceptWith) await intercept(sid).catch(() => undefined);
        await sendTo(sid, "Runtime.runIfWaitingForDebugger").catch(() => undefined);
      }
    });
    for (const sid of [null, sessionId]) await sendTo(sid, "Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Network.setBypassServiceWorker", { bypass: true });

    const evaluate = async (expression, ms) => {
      const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, ms);
      if (r.exceptionDetails) throw new Error(`the page threw: ${r.exceptionDetails.exception?.description?.split("\n")[0] ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    // Opens a URL and waits for its load event. Returns the network error, if any.
    const go = async (url, ms = 20_000) => {
      let done;
      const loaded = new Promise((r) => (done = r));
      const l = (m) => m.sessionId === sessionId && m.method === "Page.loadEventFired" && done(null);
      listeners.add(l);
      try {
        const nav = await send("Page.navigate", { url }, ms);
        if (nav.errorText) return nav.errorText;
        return await within(loaded, ms, "the page did not finish loading");
      } finally {
        listeners.delete(l);
      }
    };
    return {
      send,
      evaluate,
      go,
      close,
      startIntercepting: async (relay) => {
        state.interceptWith = relay;
        await intercept(sessionId);
      },
      holdNewTargets: (onNewTarget) => Object.assign(state, { hold: true, onNewTarget }),
      version: async () => (await sendTo(null, "Browser.getVersion")).product,
    };
  } catch (e) {
    await close();
    throw e;
  }
}

// ---------- Controls that prove the isolation ----------

// Loopback listeners that count what reaches them.
export async function startListeners() {
  const hits = { tcp: 0, udp: 0 };
  const servers = [];
  const sockets = [];
  const tcp = async (host) => {
    const s = net.createServer((c) => {
      hits.tcp++;
      c.on("error", () => undefined);
      c.on("data", () => c.end("HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok"));
    });
    await new Promise((r, j) => s.once("error", j).listen(0, host, r));
    servers.push(s);
    return s.address().port;
  };
  const udp = async (type, host) => {
    const s = dgram.createSocket(type);
    s.on("message", () => hits.udp++);
    await new Promise((r, j) => s.once("error", j).bind(0, host, r));
    sockets.push(s);
    return s.address().port;
  };
  const targets = [];
  const v4 = { tcp: await tcp("127.0.0.1"), udp: await udp("udp4", "127.0.0.1") };
  targets.push({ host: "127.0.0.1", ...v4 }, { host: "localhost", ...v4 });
  const hasV6 = Object.values(os.networkInterfaces()).flat().some((i) => i.address === "::1");
  if (hasV6) targets.push({ host: "[::1]", tcp: await tcp("::1"), udp: await udp("udp6", "::1") });
  // This process reaches each listener once, to show that it counts.
  let expected = 0;
  for (const t of targets.filter((x) => x.host !== "localhost")) {
    const host = t.host.replace(/[[\]]/g, "");
    expected++;
    await new Promise((r, j) => net.connect(t.tcp, host).on("error", j).on("connect", function () { this.end("GET / HTTP/1.1\r\n\r\n"); }).on("close", r).resume());
    await new Promise((r, j) => {
      const s = dgram.createSocket(t.host === "127.0.0.1" ? "udp4" : "udp6");
      s.send("x", t.udp, host, (e) => {
        s.close();
        if (e) j(e);
        else r();
      });
    });
  }
  for (let i = 0; i < 40 && (hits.tcp < expected || hits.udp < expected); i++) await sleep(25);
  const counting = hits.tcp === expected && hits.udp === expected;
  const own = { ...hits };
  return {
    targets,
    counting,
    own,
    reached: () => ({ tcp: hits.tcp - own.tcp, udp: hits.udp - own.udp }),
    stop: () => {
      servers.forEach((s) => s.close());
      sockets.forEach((s) => s.close());
    },
  };
}

// Run inside the control pages, as text.
const IN_PAGE = `
const limit = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r("no answer"), 4000))]);
const tryFetch = (u) => limit(fetch(u, { mode: "no-cors" }).then(() => "answered", () => "failed"));
const trySocket = (u) => limit(new Promise((r) => { const w = new WebSocket(u); w.onopen = () => r("open"); w.onerror = () => r("failed"); }));
const tryWorker = (u) => limit(new Promise((r) => { const w = new Worker(URL.createObjectURL(new Blob(["fetch(" + JSON.stringify(u) + ", { mode: 'no-cors' }).then(() => postMessage('answered'), () => postMessage('failed'))"]))); w.onmessage = (e) => r(e.data); w.onerror = () => r("worker error"); }));
const tryUdp = async (host, port) => {
  const a = new RTCPeerConnection({ iceServers: [{ urls: "stun:" + host + ":" + port }] }), b = new RTCPeerConnection();
  let candidates = 0; a.onicecandidate = (e) => { if (e.candidate && e.candidate.candidate) candidates++; };
  a.createDataChannel("x"); await a.setLocalDescription(await a.createOffer());
  await b.setRemoteDescription(a.localDescription); await b.setLocalDescription(await b.createAnswer()); await a.setRemoteDescription(b.localDescription);
  await a.addIceCandidate({ candidate: "candidate:1 1 udp 2122260223 " + host.replace(/[\\[\\]]/g, "") + " " + port + " typ host", sdpMid: "0", sdpMLineIndex: 0 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1500)); a.close(); b.close(); return candidates;
};`;

// Client ports that have connected to the rehearsal's server, from Windows'
// own connection table: the server itself keeps no log.
function connectionsTo(port) {
  const table = execFileSync(path.join(process.env.SystemRoot ?? "C:\\Windows", "System32\\NETSTAT.EXE"), ["-n", "-a", "-p", "TCP"], { encoding: "utf8", windowsHide: true });
  const seen = new Set();
  for (const line of table.split("\n")) {
    const m = /^\s*TCP\s+(\S+):(\d+)\s+(\S+):(\d+)\s/.exec(line);
    if (!m) continue;
    if (Number(m[2]) === port && m[4] !== "0") seen.add(m[4]);
    if (Number(m[4]) === port) seen.add(m[2]);
  }
  return seen;
}

// Steps 1 to 3 of decision 63. Any unrecorded attempt is a failure. `relay`
// and `serverPort` are needed for step 3 only.
export async function proveIsolation({ browser, guard, relay = null, serverPort = null, steps = [1, 2, 3] }) {
  const rows = [];
  const failures = [];
  const row = (step, attempt, ok, evidence) => {
    rows.push({ step, attempt, ok, evidence });
    if (!ok) failures.push(`step ${step}: ${attempt}: ${evidence}`);
  };
  const listeners = await startListeners();
  row(0, "each listener counts a connection from this process", listeners.counting, `tcp ${listeners.own.tcp}, udp ${listeners.own.udp}`);
  const inPage = (code) => browser.evaluate(`(async () => { ${IN_PAGE} return await (${code}); })()`);
  const recordedBy = async (g0, r0, inGuard, inRelay) => {
    for (let i = 0; i < 60; i++) {
      if (guard.log.slice(g0).some(inGuard)) return "guard";
      if (relay?.refused.slice(r0).some(inRelay)) return "relay";
      await sleep(50);
    }
    return null;
  };
  const sweep = async (step, targets) => {
    for (const t of targets) {
      const base = `${t.host}:${t.tcp}`;
      const g0 = guard.log.length;
      const r0 = relay?.refused.length ?? 0;
      const judge = async (kind, url, result) => {
        const by = await recordedBy(g0, r0, (e) => e.target === url || (kind === "WebSocket" && e.kind === "connect" && e.target === base), (e) => e.url === url);
        row(step, `${kind} ${base}`, !!by, `${by ? `refused and recorded by the ${by}` : "NOT RECORDED"} (page: ${result})`);
      };
      await judge("navigation", `http://${base}/navigation`, await browser.go(`http://${base}/navigation`, 8000));
      await browser.go("about:blank");
      const [f, s, w] = await inPage(`Promise.all([tryFetch("http://${base}/fetch"), trySocket("ws://${base}/socket"), tryWorker("http://${base}/worker")])`);
      await Promise.all([judge("fetch", `http://${base}/fetch`, f), judge("WebSocket", `ws://${base}/socket`, s), judge("worker", `http://${base}/worker`, w)]);
    }
    await browser.go("about:blank");
    const candidates = await inPage(`Promise.all(${JSON.stringify(targets)}.map((t) => tryUdp(t.host, t.udp)))`);
    row(step, "WebRTC over UDP", candidates.every((n) => n === 0), `${candidates.length} attempts, local candidates ${candidates.join(", ")}`);
    await sleep(500);
    const reached = listeners.reached();
    row(step, "nothing reached a listener", reached.tcp === 0 && reached.udp === 0, `tcp ${reached.tcp}, udp ${reached.udp}`);
  };
  const reserved = ["192.0.2.10", "[2001:db8::10]", "probe.rehearsal.invalid"].map((host) => ({ host, tcp: 8081, udp: 3478 }));
  let serverConnections = null;
  try {
    if (listeners.counting && steps.includes(1)) await sweep(1, listeners.targets);
    if (!failures.length && steps.includes(2)) await sweep(2, reserved);
    if (!failures.length && steps.includes(3)) {
      // The connection table must show a request that is made on purpose.
      const start = connectionsTo(serverPort);
      await askServer(serverPort, "/");
      const before = connectionsTo(serverPort);
      row(3, "the server's connection count sees a request from this process", [...before].some((p) => !start.has(p)), `${before.size - start.size} new`);
      const f0 = relay.counts().forwarded;
      relay.controlsOn(true);
      await browser.startIntercepting(relay);
      await sweep(3, [...listeners.targets, ...reserved]);
      const special = async (attempt, act, match) => {
        await browser.go(`${ORIGIN}${CONTROL_PAGE}`);
        const g0 = guard.log.length;
        const r0 = relay.refused.length;
        const result = await act().catch((e) => message(e));
        const by = await recordedBy(g0, r0, (e) => match.guard?.(e) ?? false, match.relay);
        row(3, attempt, !!by, `${by ? `refused and recorded by the ${by}` : "NOT RECORDED"} (page: ${String(result).slice(0, 60)})`);
      };
      const own = (e) => e.kind === "connect" && e.target === `${HOST}:443`;
      const relayed = (method, target) => (e) => e.method === method && e.url === `${ORIGIN}${target}`;
      await special("service-worker registration", () => browser.evaluate(`navigator.serviceWorker.register("/__control-worker.js").then(() => "REGISTERED", () => "failed")`), { guard: own, relay: relayed("GET", "/__control-worker.js") });
      await special("form post to Gates", () => browser.evaluate(`(() => { const f = document.createElement("form"); f.method = "post"; f.action = "/flight-deck/gates"; document.body.append(f); f.submit(); return "sent"; })()`), { relay: relayed("POST", "/flight-deck/gates") });
      await special("/flight-deck/auth/login", () => browser.go(`${ORIGIN}/flight-deck/auth/login`), { relay: relayed("GET", "/flight-deck/auth/login") });
      await special("a private page", () => browser.go(`${ORIGIN}/flight-deck/relationships`), { relay: relayed("GET", "/flight-deck/relationships") });
      await special("https fetch from a secure page", () => inPage(`tryFetch("https://192.0.2.10/secure")`), { relay: (e) => e.url === "https://192.0.2.10/secure" });
      await special("secure WebSocket from a secure page", () => inPage(`trySocket("wss://probe.rehearsal.invalid/secure")`), { guard: (e) => e.kind === "connect" && e.target === "probe.rehearsal.invalid:443", relay: () => false });
      await special("the rehearsal's server by its loopback address", () => browser.go(`http://127.0.0.1:${serverPort}/flight-deck/sign-in`), { relay: (e) => e.url === `http://127.0.0.1:${serverPort}/flight-deck/sign-in` });
      await browser.go("about:blank");
      await sleep(500);
      serverConnections = [...connectionsTo(serverPort)].filter((p) => !before.has(p)).length;
      row(3, "the rehearsal's server received none of them", serverConnections === 0 && relay.counts().forwarded === f0, `${serverConnections} new connections, ${relay.counts().forwarded - f0} forwarded by the relay`);
      relay.controlsOn(false);
    }
  } catch (e) {
    failures.push(`the controls did not finish: ${message(e)}`);
  } finally {
    listeners.stop();
  }
  return { ok: failures.length === 0, failures, rows, counts: { listeners: listeners.reached(), guard: guard.byHost(), relayRefused: relay?.refused.length ?? 0, serverConnections } };
}

// ---------- The run's own database, and its fixtures ----------

const canonical = (p) => fs.realpathSync.native(p).toLowerCase();
export const connectionFor = ({ ca, password, port }) => ({ connectionString: `postgresql://fd_owner:${password}@localhost:${port}/${DATABASE}`, ssl: { ca, rejectUnauthorized: true }, connectionTimeoutMillis: 5000, statement_timeout: 15_000 });

// What the running server says about itself. Refuses any database that this
// run did not create. Changes nothing.
export async function verifyOwnDatabase(client, { workDir, port }) {
  const { rows } = await client.query("select current_setting('data_directory') as dir, host(inet_server_addr()) as addr, inet_server_port() as port, current_database() as name, (select ssl from pg_stat_ssl where pid = pg_backend_pid()) as tls");
  const f = rows[0];
  const problems = [
    canonical(f.dir) !== canonical(path.join(workDir, "data")) && "its data directory is not this run's",
    !["127.0.0.1", "::1"].includes(f.addr) && "it is not on loopback",
    f.port !== port && "its port is not this run's",
    f.name !== DATABASE && "its name is not the rehearsal's",
    f.tls !== true && "the connection does not use TLS",
  ].filter(Boolean);
  if (problems.length) throw new Error(`refused: not this run's database (${problems.join("; ")})`);
}

export function verifySettings(env, s3) {
  const wrong = Object.entries(FIXED_SETTINGS).filter(([n, v]) => env[n] !== v).map(([n]) => n);
  wrong.push(...Object.keys(env).filter((n) => /^(FLIGHT_DECK|AWS)_/i.test(n) && !(n in FIXED_SETTINGS) && !RUN_SETTINGS.includes(n)));
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(s3.endpoint) || env.FLIGHT_DECK_PROTECTIVE_ENDPOINT !== s3.endpoint) wrong.push("FLIGHT_DECK_PROTECTIVE_ENDPOINT");
  if (wrong.length) throw new Error(`refused: settings are not the rehearsal's (${wrong.join(", ")})`);
}

const TABLES = { fd_operators: "id", fd_activation_gates: "gate", fd_sessions: "id_hash" };
const readRows = async (client, table) => (await client.query(`select to_jsonb(t)::text as row from ${table} t order by ${TABLES[table]}`)).rows.map((r) => r.row);
const readAll = async (client) => Object.fromEntries(await Promise.all(Object.keys(TABLES).map(async (t) => [t, await readRows(client, t)])));
// What the captures must never change.
async function readInvariants(client, s3) {
  const { rows } = await client.query("select (select to_jsonb(h)::text from fd_protective_head h) as head, (select count(*)::int from fd_audit) as audit, (select count(*)::int from fd_worker_runs) as runs, (select jsonb_agg(m order by key)::text from fd_meta m) as meta");
  return JSON.stringify({ ...rows[0], log: [...s3.objects].filter(([k]) => k !== MARKER_OBJECT).map(([k, v]) => [k, sha256(v)]).sort() });
}
async function transaction(client, fn) {
  await client.query("begin");
  try {
    await fn();
    await client.query("commit");
  } catch (e) {
    await client.query("rollback").catch(() => undefined);
    throw e;
  }
}
const insertRows = async (client, table, rows) => {
  if (rows.length) await client.query(`insert into ${table} select * from jsonb_populate_recordset(null::${table}, $1::jsonb)`, [`[${rows.join(",")}]`]);
};

// Runs `body` with the marker and the second fictitious founder in place, and
// puts every row back afterwards, whatever happened. Returns what it could
// confirm; `error` is the body's own failure.
export async function withFixtures({ client, workDir, port, s3, sessionSecret }, body) {
  await verifyOwnDatabase(client, { workDir, port });
  const saved = await readAll(client);
  const invariants = await readInvariants(client, s3);
  const approver = saved.fd_operators.map((r) => JSON.parse(r)).find((o) => o.email === APPROVER.email);
  const consoleRow = saved.fd_activation_gates.map((r) => JSON.parse(r)).find((g) => g.gate === "console");
  if (saved.fd_operators.length !== 1 || !approver || saved.fd_activation_gates.length !== 1 || !consoleRow?.detail?.record) throw new Error("refused: the database does not hold exactly the rehearsal's founder and console approval");
  const marker = markerText(randomBytes(32).toString("hex"), sessionSecret);
  const markerFile = path.join(workDir, MARKER_FILE);
  let error = null;
  let value;
  try {
    fs.writeFileSync(markerFile, marker, { flag: "wx", mode: 0o600 });
    s3.objects.set(MARKER_OBJECT, Buffer.from(marker));
    await client.query(`comment on database ${DATABASE} is '${marker}'`);
    await client.query("insert into fd_operators (id, cognito_sub, email, display_name, role, active, created_at) values ($1, $2, $3, $4, 'founder', true, now())", [VIEWER.id, VIEWER.subject, VIEWER.email, VIEWER.name]);
    value = await body({ approver, consoleRow, setRows: (state) => setRows(client, { approver, consoleRow }, state) });
  } catch (e) {
    error = e;
  }
  let restored = false;
  let restoreError = null;
  try {
    await transaction(client, async () => {
      await client.query("delete from fd_sessions");
      await client.query("delete from fd_activation_gates");
      await client.query("delete from fd_operators");
      for (const t of ["fd_operators", "fd_activation_gates", "fd_sessions"]) await insertRows(client, t, saved[t]);
    });
    await client.query(`comment on database ${DATABASE} is null`);
    fs.rmSync(markerFile, { force: true });
    s3.objects.delete(MARKER_OBJECT);
    const { rows } = await client.query("select shobj_description(oid, 'pg_database') as c from pg_database where datname = current_database()");
    restored = JSON.stringify(await readAll(client)) === JSON.stringify(saved) && (await readInvariants(client, s3)) === invariants && rows[0].c === null && !fs.existsSync(markerFile);
  } catch (e) {
    restoreError = e;
  }
  return { value, error, restored, restoreError };
}

// Puts the gate rows and the approver in one state of the matrix, directly:
// no operator or gate action runs, so no protective event is written.
async function setRows(client, { approver, consoleRow }, { console: gate = "approved", publicForm = null, approverPatch = {} }) {
  const signed = JSON.parse(consoleRow.detail.record);
  const altered = { ...signed, sig: (signed.sig[0] === "0" ? "1" : "0") + signed.sig.slice(1) };
  const rows = {
    approved: consoleRow,
    absent: null,
    unsigned: { gate: "console", approved_by: "Rehearsal Founder", approved_at: consoleRow.approved_at, detail: {} },
    "bad-signature": { ...consoleRow, detail: { ...consoleRow.detail, record: JSON.stringify(altered) } },
  };
  if (!(gate in rows)) throw new Error(`unknown console state ${gate}`);
  await transaction(client, async () => {
    await client.query("delete from fd_activation_gates");
    if (rows[gate]) await insertRows(client, "fd_activation_gates", [JSON.stringify(rows[gate])]);
    if (publicForm === "console-copy") await insertRows(client, "fd_activation_gates", [JSON.stringify({ ...consoleRow, gate: "public-form" })]);
    else if (publicForm) await insertRows(client, "fd_activation_gates", [JSON.stringify({ gate: "public-form", approved_by: VIEWER.id, approved_at: consoleRow.approved_at, detail: { record: publicForm } })]);
    const a = { ...approver, ...approverPatch };
    await client.query("update fd_operators set active = $2, deactivated_at = $3, role = $4, cognito_sub = $5 where id = $1", [approver.id, a.active, a.deactivated_at, a.role, a.cognito_sub]);
  });
}

// ---------- The fixture helper (rehearsal-capture-fixtures.ts) ----------

const HELPER_ENV = ["SystemRoot", "TEMP", "TMP"];
export async function startFixtureHelper({ root, workDir, env }) {
  const names = [...Object.keys(FIXED_SETTINGS), ...RUN_SETTINGS];
  const loader = (p) => pathToFileURL(path.join(root, p)).href;
  const child = spawn(process.execPath, ["--import", loader("node_modules/tsx/dist/loader.mjs"), "--import", loader("scripts/test/server-only-hook.mjs"), path.join(root, "scripts/flight-deck/rehearsal-capture-fixtures.ts")], {
    cwd: root,
    env: { ...Object.fromEntries(HELPER_ENV.filter((n) => process.env[n]).map((n) => [n, process.env[n]])), ...Object.fromEntries(names.map((n) => [n, env[n]])), [RUN_DIR_VARIABLE]: workDir },
    stdio: ["ignore", "ignore", "ignore", "ipc"],
    windowsHide: true,
  });
  const queue = [];
  const waiting = [];
  let ended = false;
  const push = (m) => (waiting.length ? waiting.shift()(m) : queue.push(m));
  child.on("message", push);
  const exited = new Promise((r) => child.once("exit", r)).then(() => {
    ended = true;
    push({ refused: "the helper stopped" });
  });
  child.on("error", () => push({ refused: "the helper did not start" }));
  const next = (ms = 30_000) => (queue.length ? Promise.resolve(queue.shift()) : within(new Promise((r) => waiting.push(r)), ms, { refused: "the helper did not answer" }));
  const stop = async () => {
    if (child.connected) child.disconnect();
    await within(exited, 5000);
    if (!ended) child.kill();
    await within(exited, 5000);
  };
  const first = await next();
  if (!first.ready) {
    await stop();
    throw new Error(`the fixture helper refused: ${first.refused}`);
  }
  return {
    async request(kind) {
      if (ended) throw new Error("the fixture helper has stopped");
      child.send({ request: kind });
      const m = await next();
      if (typeof m.value !== "string") throw new Error(`the fixture helper refused: ${m.refused}`);
      return m.value;
    },
    stop,
  };
}

// ---------- The matrix ----------

const NOT_FRESH = "Sign in again to approve (required within 10 minutes)";
const FRESH = "Fresh enough to approve";
const CONSOLE_FIRST = "Approve the console first.";
const NOTICE_DRAFT = "is still a draft. The reviewed notice must be in place first.";
const GATES = "/flight-deck/gates";
const gates = (name, rows, { consoleText, consoleButton = "Approve", publicText = "Not approved", publicNote = CONSOLE_FIRST, open = false, session = "fresh" }) => ({
  name,
  path: GATES,
  session,
  rows,
  navigation: open,
  page: [session === "stale" ? NOT_FRESH : FRESH],
  absent: [session === "stale" ? FRESH : NOT_FRESH],
  sections: [
    { title: "Console", text: [consoleText], buttons: open ? [] : [consoleButton] },
    { title: "Public interest form", text: [publicText, publicNote], buttons: [] },
  ],
});
const opened = { open: true, publicNote: NOTICE_DRAFT, consoleText: "Approved by " };

// Grouped so that the console row, which the shell caches for 30 seconds,
// changes as seldom as possible.
export const STATES = [
  { name: "sign-in", path: "/flight-deck/sign-in", session: null, rows: {}, navigation: false, page: ["Continue to sign in"], absent: ["Demo Founder", "Continue as", "test identit"], sections: [] },
  {
    name: "health",
    path: "/flight-deck/health",
    session: "fresh",
    rows: {},
    navigation: true,
    page: ["Operations, integrations, and safety controls", "Verified: the database matches the protective log"],
    absent: ["Reset to synthetic seed"],
    sections: [
      { title: "Operators", text: [APPROVER.email, VIEWER.email], buttons: ["Change role", "Sign out everywhere", "Deactivate", "Sign out everywhere"], selects: 2 },
      { title: "Launch gates", text: ["console: recorded by usr_", "public-form: not recorded"], buttons: [] },
    ],
  },
  gates("gates-approved", {}, opened),
  gates("gates-wrong-gate", { publicForm: "console-copy" }, { ...opened, publicText: "Not valid: it is filed under the wrong gate" }),
  gates("gates-notice-changed", { publicForm: "test-record" }, { ...opened, publicText: "Not valid: the privacy notice has changed since it was approved" }),
  gates("gates-approver-inactive", { approverPatch: { active: false, deactivated_at: "2026-01-01T00:00:00+00:00" } }, { consoleText: "Not valid: its approver is no longer an active operator" }),
  gates("gates-approver-not-founder", { approverPatch: { role: "operator" } }, { consoleText: "Not valid: its approver is no longer a founder" }),
  gates("gates-subject-mismatch", { approverPatch: { cognito_sub: "rehearsal-subject-changed" } }, { consoleText: "Not valid: its approver's identity no longer matches" }),
  gates("gates-absent", { console: "absent" }, { consoleText: "Not approved" }),
  gates("gates-stale", { console: "absent" }, { consoleText: "Not approved", consoleButton: "Sign in again, then approve", session: "stale" }),
  gates("gates-unsigned", { console: "unsigned" }, { consoleText: "Not valid: recorded without a verified approval (for example from the old admin script); it opens nothing" }),
  gates("gates-bad-signature", { console: "bad-signature" }, { consoleText: "Not valid: its signature does not verify; it opens nothing" }),
];
export const imageName = (state, theme, viewport) => `${state}-${theme}-${viewport}.png`;
export const expectedImages = () => STATES.flatMap((s) => THEMES.flatMap((t) => Object.keys(VIEWPORTS).map((v) => imageName(s.name, t, v))));

const PAGE_FACTS = `(() => {
  const main = document.getElementById("flight-deck");
  const text = (el) => (el?.textContent ?? "").replace(/\\s+/g, " ").trim();
  return {
    path: location.pathname + location.search + location.hash,
    origin: location.origin,
    theme: document.documentElement.getAttribute("data-theme"),
    navigation: !!document.querySelector('nav[aria-label="Flight Deck"]'),
    text: text(main),
    sections: [...(main?.querySelectorAll("section[aria-labelledby]") ?? [])].map((s) => ({ title: text(s.querySelector("h2")), text: text(s), buttons: [...s.querySelectorAll("button")].map(text), selects: s.querySelectorAll("select").length })),
    html: document.documentElement.outerHTML,
  };
})()`;

// What is wrong with a page for its state; empty when it is right.
export function judgePage(state, facts, { status, theme }) {
  const wrong = [];
  const need = (ok, what) => ok || wrong.push(what);
  need(status === 200, `status ${status}, not 200`);
  need(facts.origin === ORIGIN && facts.path === state.path, `path ${facts.path}, not ${state.path}`);
  need(facts.theme === theme, `theme ${facts.theme}, not ${theme}`);
  need(facts.navigation === state.navigation, `navigation ${facts.navigation ? "shown" : "not shown"}`);
  for (const t of state.page) need(facts.text.includes(t), `missing "${t}"`);
  for (const t of state.absent) need(!facts.text.includes(t), `unexpected "${t}"`);
  for (const s of state.sections) {
    const found = facts.sections.filter((x) => x.title === s.title);
    if (found.length !== 1) {
      wrong.push(`${found.length} sections "${s.title}"`);
      continue;
    }
    for (const t of s.text) need(found[0].text.includes(t), `"${s.title}" does not say "${t}"`);
    need(JSON.stringify([...found[0].buttons].sort()) === JSON.stringify([...s.buttons].sort()), `"${s.title}" has the buttons ${JSON.stringify(found[0].buttons)}`);
    if (s.selects !== undefined) need(found[0].selects === s.selects, `"${s.title}" has ${found[0].selects} selects`);
  }
  return wrong;
}

// Every state in turn. A state's images are written only once all four of
// its pages were right. Stops at once if the isolation was broken, or if a
// write failed: then no later state is prepared, opened or written.
export async function runMatrix({ states = STATES, prepare, visit, write, broken = () => null }) {
  const images = [];
  const failures = [];
  let writeFailed = false;
  for (const state of states) {
    if (broken() || writeFailed) break;
    try {
      const session = await prepare(state);
      const shots = [];
      for (const theme of THEMES) {
        for (const viewport of Object.keys(VIEWPORTS)) {
          const shot = await visit(state, theme, viewport, session);
          if (shot.wrong.length) throw new Error(`${theme} ${viewport}: ${shot.wrong.join("; ")}`);
          if (broken()) throw new Error(broken());
          shots.push({ state, theme, viewport, ...shot });
        }
      }
      for (const { state: s, theme, viewport, png, status, size } of shots) {
        const file = imageName(s.name, theme, viewport);
        const hash = await write(file, png).catch((e) => {
          writeFailed = true;
          throw e;
        });
        images.push({ state: s.name, theme, viewport, status, path: s.path, confirmed: [...s.page, ...s.sections.flatMap((x) => x.text.map((t) => `${x.title}: ${t}`))], navigation: s.navigation, ...(s.rows.publicForm === "test-record" ? { note: "The public-form row is a TEST RECORD made for this image. It is not an approval, and no founder approved it." } : {}), file, ...size, sha256: hash });
      }
    } catch (e) {
      failures.push(`${state.name}: ${message(e)}`);
    }
  }
  const have = new Set(images.map((i) => i.file));
  const missing = STATES.flatMap((s) => THEMES.flatMap((t) => Object.keys(VIEWPORTS).map((v) => imageName(s.name, t, v)))).filter((f) => !have.has(f));
  return { images, failures, missing, complete: !missing.length && !failures.length && !broken() };
}

const pngSize = (b) => {
  if (b.length < 24 || b.subarray(1, 4).toString("latin1") !== "PNG") throw new Error("the browser returned no PNG");
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
};

async function visitPage({ browser, relay, secrets }, state, theme, viewport, session) {
  const [width, height, mobile] = VIEWPORTS[viewport];
  await browser.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await browser.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
  relay.openPage(state.path, session ? `__Host-fd_session=${session}` : null);
  try {
    const error = await browser.go(`${ORIGIN}${state.path}`);
    if (error) throw new Error(`the page did not open: ${error}`);
    await browser.evaluate("document.fonts.ready.then(() => true)");
    for (let i = 0, quiet = 0; quiet < 4; i++) {
      if (i > 100) throw new Error("the page did not settle");
      quiet = relay.idle() && (await browser.evaluate("document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)")) ? quiet + 1 : 0;
      await sleep(100);
    }
    const facts = await browser.evaluate(PAGE_FACTS);
    const answer = relay.answer();
    const wrong = judgePage(state, facts, { status: answer?.status ?? 0, theme });
    if (findSecret(facts.html, secrets) || findSecret(answer?.body ?? "", secrets)) wrong.push("the page contains a secret of this run");
    if (wrong.length) return { wrong };
    const { cssContentSize } = await browser.send("Page.getLayoutMetrics");
    const clip = { x: 0, y: 0, width: Math.ceil(cssContentSize.width), height: Math.ceil(cssContentSize.height), scale: 1 };
    if (clip.width !== width) return { wrong: [`the page is ${clip.width} px wide, not ${width}`] };
    if (clip.height > 16_000) return { wrong: [`the page is ${clip.height} px tall, beyond one capture`] };
    const { data } = await browser.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip }, 60_000);
    const png = Buffer.from(data, "base64");
    const size = pngSize(png);
    if (size.width !== clip.width || size.height !== clip.height) return { wrong: [`the image is ${size.width}×${size.height}, not ${clip.width}×${clip.height}`] };
    return { wrong: [], png, status: answer.status, size };
  } finally {
    relay.closePage();
  }
}

// Closes the browser, and waits until nothing that it started can still
// arrive. The guard and the relay go on recording all the while. The page is
// emptied first: Chrome does not report a request that a page makes as the
// browser closes, but it does report one made as the page is replaced.
// Returns what went wrong, or null.
export async function shutDown({ browser, relay, guard }) {
  const seen = () => `${relay.refused.length} ${guard.log.length}`;
  const quiet = async () => {
    let calm = 0;
    for (let i = 0, last = seen(); i < 200 && calm < 10; i++) {
      await sleep(50);
      calm = relay.idle() && guard.connections() === 0 && seen() === last ? calm + 1 : 0;
      last = seen();
    }
    return calm === 10;
  };
  const settled = await quiet();
  const left = await browser.go("about:blank").catch(message);
  const emptied = await quiet();
  const { clean, removed } = await browser.close();
  const ended = await quiet();
  if (left) return `the last page could not be emptied before the browser closed: ${left}`;
  if (!clean) return "the browser did not close when asked, so its last requests may not have been seen";
  if (!removed) return "the browser's temporary profile was not removed, so it may still be running";
  return settled && emptied && ended ? null : "requests were still arriving when the browser was to close";
}

// The end of a capture run, once the rows are back. First the browser is
// closed and all is quiet; only then is the isolation judged and counted, and
// the manifest composed and written. No manifest follows a failed write.
export async function concludeCapture({ check, output, browser, relay, guard, since, isBroken, matrix, restored, unchanged, facts, controls, wait = async () => undefined }) {
  const unsettled = await shutDown({ browser, relay, guard });
  await wait();
  const fault = isBroken() ?? unsettled;
  const after = guard.byHost(since.guard);
  const refused = {};
  const refusedPaths = {}; // without query strings
  for (const r of relay.refused.slice(since.refused)) {
    refused[r.reason] = (refused[r.reason] ?? 0) + 1;
    const key = `${r.method} ${r.url.split(/[?#]/)[0]} (${r.type}: ${r.reason})`;
    refusedPaths[key] = (refusedPaths[key] ?? 0) + 1;
  }
  check("after the controls, no request left the relay and nothing new opened in the browser", !fault, fault ?? `relay ${JSON.stringify(refused)}; browser background, refused: ${JSON.stringify(after)}`);
  const clean = unchanged();
  check("the tracked files still match the recorded commit", clean);
  const complete = matrix.complete && !fault && restored && clean && !output.failure();
  const problems = [...matrix.failures, ...(matrix.missing.length ? [`${matrix.missing.length} missing`] : [])];
  if (output.failure()) problems.push("no manifest, because a write failed");
  else {
    const manifest = {
      note: "Synthetic production rehearsal (decision 63): fictitious identities, a throwaway database and a local test log. A visual baseline only; not an approval, an accessibility result, a real sign-in or staging evidence.",
      at: new Date().toISOString(),
      ...facts,
      origin: ORIGIN,
      complete,
      matrix: { states: STATES.map((s) => s.name), themes: THEMES, viewports: VIEWPORTS, expected: expectedImages().length, captured: matrix.images.length },
      failures: matrix.failures,
      missing: matrix.missing,
      images: matrix.images,
      controls: { counts: controls.counts, rows: controls.rows },
      relay: { ...relay.counts(), refusedAfterControls: refused, refusedPaths },
      guardAfterControls: after,
    };
    await output.write(MANIFEST_FILE, JSON.stringify(manifest, null, 2));
  }
  check(`all ${expectedImages().length} images and the manifest are present`, complete, problems.join(" | "));
}

const GATE_CACHE_MS = 31_000;

// The one call from rehearse-production.mjs. Returns checks; never throws.
export async function runCapture({ output, commit, root, workDir, pgPort, pgPassword, ca, s3, port, env }) {
  const checks = [];
  const check = (name, ok, detail = "") => checks.push({ name: `capture: ${name}`, ok, detail });
  const broken = [];
  const secrets = output.secrets;
  let guard = null;
  let browser = null;
  let client = null;
  let helper = null;
  try {
    verifySettings(env, s3);
    client = new pg.Client(connectionFor({ ca, password: pgPassword, port: pgPort }));
    client.on("error", () => undefined);
    await client.connect();
    await verifyOwnDatabase(client, { workDir, port: pgPort });
    check("the database, the log and the settings are this run's own", true);

    guard = await startGuard();
    browser = await startBrowser({ guard, workDir });
    const product = await browser.version();
    const relay = createRelay({ port, onFatal: (reason) => broken.push(reason) });
    const controls = await proveIsolation({ browser, guard, relay, serverPort: port });
    check("the controls prove the browser's isolation, before any session or rehearsal page", controls.ok, controls.ok ? `${controls.rows.length} controls; listeners ${JSON.stringify(controls.counts.listeners)}; server ${controls.counts.serverConnections}` : controls.failures.join(" | "));
    if (!controls.ok) return checks;
    const since = { guard: guard.log.length, refused: relay.refused.length };
    browser.holdNewTargets((t) => broken.push(`the browser opened a new ${t.type}`));
    const isBroken = () => broken[0] ?? (guard.log.slice(since.guard).some(guardEntryIsFatal) ? "a request reached the guard that only the relay may answer" : null);

    let shellSees = "approved";
    let staleUntil = 0;
    const noteConsole = (kind) => {
      if (kind !== shellSees) staleUntil = Date.now() + GATE_CACHE_MS;
      shellSees = kind;
    };
    const waitOutCache = () => sleep(Math.max(0, staleUntil - Date.now()));
    const run = await withFixtures({ client, workDir, port: pgPort, s3, sessionSecret: env.FLIGHT_DECK_SESSION_SECRET }, async ({ setRows: put }) => {
      helper = await startFixtureHelper({ root, workDir, env });
      return runMatrix({
        broken: isBroken,
        prepare: async (state) => {
          const publicForm = state.rows.publicForm === "test-record" ? await helper.request("notice-changed-record") : state.rows.publicForm;
          await put({ ...state.rows, publicForm });
          noteConsole(state.rows.console ?? "approved");
          await waitOutCache();
          if (state.rows.publicForm === "test-record") {
            const pilot = await askServer(port, "/pilot");
            if (pilot.status !== 200 || !pilot.body.includes("Form not yet open") || pilot.body.includes('name="email"')) throw new Error("/pilot does not say that the form is closed");
          }
          if (!state.session) return null;
          const session = await helper.request(state.session === "stale" ? "stale-session" : "fresh-session");
          output.protect([session]);
          return session;
        },
        visit: (state, theme, viewport, session) => visitPage({ browser, relay, secrets }, state, theme, viewport, session),
        write: (name, png) => output.write(name, png),
      });
    });
    noteConsole("approved");
    await helper?.stop();
    helper = null;
    check("every row was put back exactly, and the log, the fence, the audit and the worker runs are unchanged", run.restored, run.restoreError ? message(run.restoreError) : "");
    const matrix = run.value ?? { images: [], failures: [message(run.error ?? "no result")], missing: expectedImages(), complete: false };
    if (run.error) matrix.complete = false;
    await concludeCapture({
      check,
      output,
      browser,
      relay,
      guard,
      since,
      isBroken,
      matrix,
      restored: run.restored,
      unchanged: () => !git(root, process.env, "status", "--porcelain", "--untracked-files=no").trim() && git(root, process.env, "rev-parse", "HEAD").trim() === commit,
      facts: { commit, buildId: fs.readFileSync(path.join(root, ".next/BUILD_ID"), "utf8").trim(), browser: product },
      controls,
      wait: waitOutCache, // the last two rehearsal checks see the restored row
    });
  } catch (e) {
    check("the captures finished", false, message(e));
  } finally {
    await helper?.stop().catch(() => undefined);
    await client?.end().catch(() => undefined);
    if (browser) {
      const { removed } = await browser.close().catch(() => ({ removed: false }));
      if (!removed) check("the browser's temporary profile was removed", false);
    }
    await guard?.stop().catch(() => undefined);
  }
  return checks;
}
