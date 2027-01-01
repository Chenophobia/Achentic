import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class Groups {
  [StructLayout(LayoutKind.Sequential)] struct Basic { public long a; public long b; public uint LimitFlags; public UIntPtr c; public UIntPtr d; public uint e; public UIntPtr f; public uint g; public uint h; }
  [StructLayout(LayoutKind.Sequential)] struct Counters { public ulong a; public ulong b; public ulong c; public ulong d; public ulong e; public ulong f; }
  [StructLayout(LayoutKind.Sequential)] struct Extended { public Basic Basic; public Counters Io; public UIntPtr a; public UIntPtr b; public UIntPtr c; public UIntPtr d; }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr security, string name);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, ref Extended info, uint size);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll")] static extern bool TerminateJobObject(IntPtr job, uint code);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  static readonly Dictionary<string, IntPtr> jobs = new Dictionary<string, IntPtr>();
  public static bool Add(string name, uint pid) {
    IntPtr job = CreateJobObject(IntPtr.Zero, null);
    Extended info = new Extended();
    info.Basic.LimitFlags = 0x2000;
    SetInformationJobObject(job, 9, ref info, (uint)Marshal.SizeOf(typeof(Extended)));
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
    bool ended = TerminateJobObject(job, 1);
    CloseHandle(job);
    return ended;
  }
  public static void Serve() {
    Console.Out.WriteLine("ready");
    for (string line; (line = Console.In.ReadLine()) != null; ) {
      string[] words = line.Split(' ');
      Console.Out.WriteLine(words[0] == "add" ? Add(words[1], uint.Parse(words[2])) : End(words[1]));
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
  createInterface({ input: child.stdout }).on("line", (line) => (line === "ready" ? ready(true) : waiting.shift()?.(line === "True")));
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

export const addToGroup = async (name, pid) => (await openGroups())?.ask(`add ${name} ${pid}`);
export const endGroup = async (name) => (await helper?.ask(`end ${name}`)) ?? false;
