import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";
import { withFamily } from "./proc.mjs";
import { note } from "./ticketlog.mjs";
import { holdsKey } from "../../sensors/lib/keys.mjs";

const EVERY_MS = 2000;
const ANSWER_MS = 5000;
const DEFAULT_LIMIT_GB = 4;
const GB = 1024 ** 3;
const SHOWN_CHARS = 300;
const SYSTEM_STARTER = 1;
const NO_KEY_IN = [/^-[A-Za-z]{1,2}$/, /^--[a-z][a-z-]*$/, /^[\w./-]+\.(?:[cm]?[jt]sx?|json|sh|py|md|txt|log|ya?ml|html|css|rb|go|rs|swift)$/];

const LAUNCH = `
import ctypes, os, signal, sys
locale, file, argv = sys.argv[1], sys.argv[2], sys.argv[2:]
os.environ.pop("LC_CTYPE", None)
if locale:
    os.environ["LC_CTYPE"] = locale
for one in (signal.SIGPIPE, signal.SIGXFSZ):
    signal.signal(one, signal.SIG_DFL)
try:
    system = ctypes.CDLL(None)
    attr = ctypes.c_void_p()
    system.posix_spawnattr_init(ctypes.byref(attr))
    system.posix_spawnattr_setflags(ctypes.byref(attr), 0x40)
    system.responsibility_spawnattrs_setdisclaim(ctypes.byref(attr), 1)
    words = (ctypes.c_char_p * (len(argv) + 1))(*map(os.fsencode, argv), None)
    system.posix_spawnp(None, os.fsencode(file), None, ctypes.byref(attr), words, ctypes.c_void_p.in_dll(system, "environ"))
except (AttributeError, OSError, ValueError):
    pass
os.execvp(file, argv)
`;

let python;

function realPython() {
  python ??= spawnSync("/usr/bin/python3", ["-IS", "-c", "import sys; print(sys.executable)"], { encoding: "utf8" }).stdout?.trim() ?? "";
  return python;
}

export function asAgent(command, args, env = process.env) {
  const launcher = process.platform === "darwin" && realPython();
  return launcher ? [launcher, ["-IS", "-c", LAUNCH, env.LC_CTYPE ?? "", command, ...args]] : [command, args];
}

const DARWIN_READER = `
import ctypes, json, os, sys
libproc = ctypes.CDLL("/usr/lib/libproc.dylib")
system = ctypes.CDLL(None)
pids = (ctypes.c_int * 16384)()
info = (ctypes.c_uint32 * 34)()
usage = (ctypes.c_uint64 * 64)()
lasting = (ctypes.c_uint64 * 7)()
responsible = getattr(libproc, "responsibility_get_pid_responsible_for_pid", None) or getattr(system, "responsibility_get_pid_responsible_for_pid", None)

def session(pid):
    try:
        return os.getsid(pid)
    except OSError:
        return None

def look(_):
    rows = []
    for pid in pids[:libproc.proc_listallpids(pids, ctypes.sizeof(pids))]:
        if libproc.proc_pidinfo(pid, 3, ctypes.c_uint64(0), info, 136) != 136:
            continue
        read = libproc.proc_pid_rusage(pid, 2, usage) == 0
        row = {"pid": pid, "ppid": info[4], "pgid": info[25], "sid": session(pid), "owner": responsible and responsible(pid), "start": usage[10] if read else 0, "bytes": usage[9] if read else None}
        if libproc.proc_pidinfo(pid, 17, ctypes.c_uint64(0), lasting, 56) == 56:
            row["id"], row["starter"] = lasting[2], lasting[3]
        rows.append(row)
    return rows

def argv(about):
    size = ctypes.c_size_t(1 << 20)
    text = ctypes.create_string_buffer(size.value)
    if system.sysctl((ctypes.c_int * 3)(1, 49, int(about)), 3, text, ctypes.byref(size), None, ctypes.c_size_t(0)) != 0:
        return []
    raw = text.raw[:size.value]
    parts = raw[4:].split(b"\\0")[1:]
    while parts and not parts[0]:
        parts.pop(0)
    return [part.decode("utf-8", "replace") for part in parts[:int.from_bytes(raw[:4], sys.byteorder)]]

for line in sys.stdin:
    what, _, about = line.strip().partition(" ")
    print(json.dumps({"look": look, "argv": argv}[what](about)), flush=True)
`;

export function darwinReader(python = "/usr/bin/python3") {
  const child = spawn(python, ["-c", DARWIN_READER], { cwd: "/", detached: true, stdio: ["pipe", "pipe", "ignore"] });
  const waiting = [];
  let gone;
  const fail = (why) => {
    gone ??= new Error(why);
    for (const { reject } of waiting.splice(0)) reject(gone);
  };
  const exited = new Promise((resolve) => child.once("close", resolve).once("error", resolve));
  child.once("error", (error) => fail(error.message));
  child.once("exit", () => fail(`${python} ended`));
  child.stdin.on("error", () => {});
  createInterface({ input: child.stdout }).on("line", (line) => waiting.shift()?.resolve(JSON.parse(line)));
  const ask = (request) => new Promise((resolve, reject) => {
    if (gone) return reject(gone);
    const timer = setTimeout(() => {
      fail(`${python} does not answer`);
      child.kill("SIGKILL");
    }, ANSWER_MS);
    const done = (settle) => (value) => {
      clearTimeout(timer);
      settle(value);
    };
    waiting.push({ resolve: done(resolve), reject: done(reject) });
    child.stdin.write(`${request}\n`);
  });
  return {
    look: () => ask("look"),
    argv: (pid) => ask(`argv ${pid}`),
    close: () => {
      child.stdin.end();
      return exited;
    },
  };
}

export function linuxReader(root = "/proc") {
  const text = (pid, file) => {
    try {
      return readFileSync(join(root, String(pid), file), "utf8");
    } catch {
      return "";
    }
  };
  const kilobytes = (status, name) => Number(new RegExp(`^${name}:\\s+(\\d+) kB`, "m").exec(status)?.[1] ?? 0);
  const row = (name) => {
    const stat = text(name, "stat");
    if (stat === "") return [];
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    const status = text(name, "status");
    const bytes = status === "" ? null : (kilobytes(status, "VmRSS") + kilobytes(status, "VmSwap")) * 1024;
    return [{ pid: Number(name), ppid: Number(fields[1]), pgid: Number(fields[2]), sid: Number(fields[3]), start: Number(fields[19]), bytes }];
  };
  return {
    look: async () => readdirSync(root).filter((name) => /^\d+$/.test(name)).flatMap(row),
    argv: async (pid) => text(pid, "cmdline").split("\0").filter(Boolean),
    close: async () => {},
  };
}

export const systemReader = () => (process.platform === "darwin" ? darwinReader() : linuxReader());

export function shownCommand([first = "", ...rest]) {
  const name = basename(first.trim().split(/\s/)[0]);
  if (name === "") return "a program whose command line was not readable";
  const words = rest.map((word) => (NO_KEY_IN.some((shape) => shape.test(word)) || (word.startsWith("/") && existsSync(word)) ? word : "…"));
  const line = [name, ...words.filter((word, at) => word !== "…" || words[at - 1] !== "…")].join(" ");
  if (holdsKey(line)) return `${name} …`;
  return line.length > SHOWN_CHARS ? `${line.slice(0, SHOWN_CHARS)}…` : line;
}

const keyOf = ({ id, pid, start }) => id ?? `${pid}:${start}`;

function rootOf(joined, key) {
  while (joined.has(key)) key = joined.get(key);
  return key;
}

function linkTogether(joined, one, other) {
  const [from, to] = [rootOf(joined, one), rootOf(joined, other)];
  if (from !== to) joined.set(from, to);
}

function commandsOf(agent, table) {
  const self = table.find(({ pid }) => pid === agent.pid);
  if (self === undefined || (agent.start ??= self.start) !== self.start) return [];
  const rest = table.filter(({ pid }) => pid !== agent.pid);
  const seeds = rest.filter((one) => agent.members.has(keyOf(one)) || one.ppid === agent.pid || (one.owner === agent.pid && one.start >= agent.start));
  const family = withFamily(new Set(seeds.map(({ pid }) => pid)), rest);
  const parents = new Map(family.map((one) => [one.pid, keyOf(one)]));
  for (const one of family) {
    const key = keyOf(one);
    const starter = one.starter ?? parents.get(one.ppid);
    agent.members.add(key);
    if (starter !== undefined && starter !== SYSTEM_STARTER && starter !== keyOf(self)) linkTogether(agent.joined, key, starter);
    for (const lead of [one.pgid, one.sid]) if (lead && lead !== agent.pid) linkTogether(agent.joined, key, `group ${lead}`);
  }
  return [...Map.groupBy(family, (one) => rootOf(agent.joined, keyOf(one)))].map(([key, members]) => ({ key, family: members }));
}

function signal(family, name) {
  for (const { pid } of family) {
    try {
      process.kill(pid, name);
    } catch {}
  }
}

async function end(agent, reader, key) {
  const again = async () => {
    const commands = commandsOf(agent, await reader.look());
    return commands.find((command) => command.key === rootOf(agent.joined, key))?.family ?? [];
  };
  const first = await again();
  const bytes = sizeOf(first);
  if (bytes <= agent.limit) return;
  const biggest = first.reduce((one, other) => ((other.bytes ?? 0) > (one.bytes ?? 0) ? other : one));
  const argv = await reader.argv(biggest.pid);
  const family = await again();
  if (family.length === 0) return;
  agent.ended({ command: shownCommand(argv), bytes });
  signal(family, "SIGSTOP");
  let all = family;
  try {
    all = await again();
  } finally {
    signal(all, "SIGKILL");
  }
}

const sizeOf = (family) => family.reduce((sum, { bytes }) => sum + (bytes ?? 0), 0);

export function createWatch({ reader = systemReader, everyMs = EVERY_MS } = {}) {
  const agents = new Set();
  let open;
  let timer;
  let looking = Promise.resolve();
  let said = false;

  async function look() {
    try {
      open ??= reader();
      const table = await open.look();
      if (!table.some(({ bytes }) => bytes !== null)) throw new Error("no size of any program could be read");
      for (const agent of agents) {
        for (const { key, family } of commandsOf(agent, table)) {
          if (sizeOf(family) > agent.limit) await end(agent, open, key);
        }
      }
    } catch (error) {
      const [agent] = agents;
      if (!said) agent?.blind(error.message);
      said ||= agent !== undefined;
      await close();
    }
  }

  function close() {
    const closing = open;
    open = undefined;
    return closing?.close();
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      looking = looking.then(look).then(() => {
        if (agents.size > 0) schedule();
      });
    }, everyMs);
  }

  async function stop() {
    agents.clear();
    clearTimeout(timer);
    await looking;
    await close();
  }

  return {
    stop,
    add({ pid, limit, ended, blind }) {
      const agent = { pid, limit, ended, blind, members: new Set(), joined: new Map() };
      agents.add(agent);
      if (agents.size === 1) schedule();
      return async () => {
        agents.delete(agent);
        if (agents.size === 0) return stop();
        await looking;
      };
    },
  };
}

const watch = createWatch();
export const stopWatching = () => watch.stop();
const gigabytes = (bytes) => `${(bytes / GB).toFixed(1)} GB`;

export function guardMemory(config, dir, who) {
  const notes = join(dir, "memory");
  const limit = (config.commandMemoryGb ?? DEFAULT_LIMIT_GB) * GB;
  const about = config.ticket ?? who;
  let count = 0;
  let stop = async () => {};
  const ended = ({ command, bytes }) => {
    const taken = `\`${command}\` had taken ${gigabytes(bytes)}, the limit is ${gigabytes(limit)}`;
    config.log?.(`${about}: ended a command of the ${who} that used too much memory: ${taken}`);
    note(config.home, config.ticket, { type: "memory", who, reason: `Ended a command that used too much memory: ${taken}` });
    try {
      mkdirSync(notes, { recursive: true });
      writeFileSync(join(notes, `${++count}.note`), `Achentic ended a command of this run because it used too much memory: ${taken}. Do the same work with less memory, for example in parts. Started the same way again, it is ended again.`);
    } catch (error) {
      console.error(`memory note not written: ${error.message}`);
    }
  };
  const blind = (why) => config.log?.(`${about}: the memory of the agents' commands cannot be read, so none is ended: ${why}`);
  return {
    env: { ACHENTIC_MEMORY_NOTES: notes },
    watch(pid) {
      stop = watch.add({ pid, limit, ended, blind });
    },
    stop: () => stop(),
  };
}
