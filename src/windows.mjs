import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class Groups {
  [StructLayout(LayoutKind.Sequential)] struct Basic { public long a; public long b; public uint LimitFlags; public UIntPtr c; public UIntPtr d; public uint e; public UIntPtr f; public uint g; public uint h; }
  [StructLayout(LayoutKind.Sequential)] struct Counters { public ulong a; public ulong b; public ulong c; public ulong d; public ulong e; public ulong f; }
  [StructLayout(LayoutKind.Sequential)] struct Extended { public Basic Basic; public Counters Io; public UIntPtr a; public UIntPtr b; public UIntPtr c; public UIntPtr d; }
  [StructLayout(LayoutKind.Sequential)] struct Accounting {
    public long User, Kernel, PeriodUser, PeriodKernel;
    public uint Faults, Total, Active, Terminated;
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Entry {
    public uint Size, Usage, Pid;
    public UIntPtr Heap;
    public uint Module, Threads, Parent;
    public int Priority;
    public uint Flags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Name;
  }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr security, string name);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, ref Extended info, uint size);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll")] static extern bool TerminateJobObject(IntPtr job, uint code);
  [DllImport("kernel32.dll")] static extern bool QueryInformationJobObject(IntPtr job, int kind, out Accounting info, uint size, IntPtr returned);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32First(IntPtr snapshot, ref Entry entry);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32Next(IntPtr snapshot, ref Entry entry);
  static readonly Dictionary<string, IntPtr> jobs = new Dictionary<string, IntPtr>();
  public static bool Add(string name, uint pid) {
    IntPtr job = CreateJobObject(IntPtr.Zero, null);
    Extended info = new Extended();
    info.Basic.LimitFlags = 0x2000;
    if (job == IntPtr.Zero) return false;
    if (!SetInformationJobObject(job, 9, ref info, (uint)Marshal.SizeOf(typeof(Extended)))) {
      CloseHandle(job);
      return false;
    }
    IntPtr process = OpenProcess(0x0101, false, pid);
    bool held = process != IntPtr.Zero && AssignProcessToJobObject(job, process);
    if (process != IntPtr.Zero) CloseHandle(process);
    if (held) jobs[name] = job; else CloseHandle(job);
    return held;
  }
  public static bool End(string name) {
    IntPtr job;
    if (!jobs.TryGetValue(name, out job)) return false;
    jobs.Remove(name);
    try {
      if (!TerminateJobObject(job, 1)) return false;
      var waited = Stopwatch.StartNew();
      do {
        Accounting info;
        if (!QueryInformationJobObject(job, 1, out info, (uint)Marshal.SizeOf(typeof(Accounting)), IntPtr.Zero)) return false;
        if (info.Active == 0) return true;
        System.Threading.Thread.Sleep(20);
      } while (waited.ElapsedMilliseconds < 3000);
      return false;
    } finally { CloseHandle(job); }
  }
  public static string Processes() {
    IntPtr snapshot = CreateToolhelp32Snapshot(2, 0);
    if (snapshot == new IntPtr(-1)) return "False";
    var lines = new List<string>();
    try {
      Entry entry = new Entry();
      entry.Size = (uint)Marshal.SizeOf(typeof(Entry));
      for (bool more = Process32First(snapshot, ref entry); more; more = Process32Next(snapshot, ref entry)) {
        try {
          using (Process process = Process.GetProcessById((int)entry.Pid)) {
            long started = new DateTimeOffset(process.StartTime).ToUnixTimeMilliseconds();
            lines.Add(String.Format("{0} {1} {2} {3}", entry.Pid, entry.Parent, process.WorkingSet64 / 1024, started));
          }
        } catch (InvalidOperationException) {} catch (ArgumentException) {} catch (System.ComponentModel.Win32Exception) {}
      }
    } finally { CloseHandle(snapshot); }
    return String.Join("|", lines);
  }
  public static void Serve() {
    Console.Out.WriteLine("ready");
    for (string line; (line = Console.In.ReadLine()) != null; ) {
      string[] words = line.Split(' ');
      if (words[0] == "list") Console.Out.WriteLine(Processes());
      else Console.Out.WriteLine(words[0] == "add" ? Add(words[1], uint.Parse(words[2])) : End(words[1]));
    }
  }
}
'@
[Groups]::Serve()
`;

let helper;

async function awake(work) {
  const timer = setInterval(() => {}, 60_000);
  try {
    return await work;
  } finally {
    clearInterval(timer);
  }
}

function start() {
  const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(SCRIPT, "utf16le").toString("base64")], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
  const waiting = [];
  let ready;
  const opened = new Promise((resolve) => (ready = resolve));
  const over = () => {
    ready(false);
    for (const answer of waiting.splice(0)) answer(false);
    if (helper?.child === child) helper = undefined;
  };
  child.on("error", over);
  child.on("exit", over);
  child.stdin.on("error", () => {});
  createInterface({ input: child.stdout }).on("line", (line) => (line === "ready" ? ready(true) : waiting.shift()?.(line)));
  for (const part of [child, child.stdin, child.stdout]) part.unref?.();
  return {
    child,
    opened,
    ask: (line) => awake(new Promise((resolve) => {
      waiting.push(resolve);
      child.stdin.write(`${line}\r\n`);
    })),
  };
}

export async function openGroups() {
  helper ??= start();
  const mine = helper;
  return (await awake(mine.opened)) ? mine : undefined;
}

export const addToGroup = async (name, pid) => (await (await openGroups())?.ask(`add ${name} ${pid}`)) === "True";
export const endGroup = async (name) => (await helper?.ask(`end ${name}`)) === "True";

export async function windowsProcesses() {
  const rows = await (await openGroups())?.ask("list");
  if (typeof rows !== "string" || rows === "False") throw new Error("Achentic could not list Windows processes.");
  return rows.split("|").filter(Boolean).map((line) => {
    const [pid, parent, kb, started] = line.split(" ").map(Number);
    return { pid, parent, kb, started };
  });
}

const WAIT_FOR_JOB = `
const disconnected = () => { process.exitCode = 1; };
process.once("disconnect", disconnected);
process.once("message", () => {
  process.removeListener("disconnect", disconnected);
  const [file, ...args] = process.argv.slice(1);
  const child = require("node:child_process").spawn(file, args, { stdio: "inherit", windowsHide: true });
  process.send(child.pid ?? null, () => { if (process.connected) process.disconnect(); });
  child.on("error", (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  child.on("exit", (code) => { process.exitCode = code ?? 1; });
});
`;

export const gated = (file, args) => [process.execPath, ["--input-type=commonjs", "-e", WAIT_FOR_JOB, "--", file, ...args]];
