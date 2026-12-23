import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

export function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

const lockOf = (dir) => join(dir, "lock");
const pidOf = (dir) => join(lockOf(dir), "pid");
const errandOf = (dir) => join(lockOf(dir), "errand");

function holds(dir) {
  const pid = existsSync(pidOf(dir)) ? Number(readFileSync(pidOf(dir), "utf8")) : 0;
  return pid > 0 && alive(pid);
}

export function runHolds(dir) {
  return holds(dir) && !existsSync(errandOf(dir));
}

export function openState(dir, { now = () => new Date() } = {}) {
  mkdirSync(join(dir, "logs"), { recursive: true });
  const file = join(dir, "state.json");
  const lock = lockOf(dir);
  const waitingFile = join(dir, "waiting.json");
  const today = () => now().toLocaleDateString("sv-SE");
  const data = existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : { tickets: {}, days: {} };
  const save = () => {
    const next = `${file}.tmp`;
    try {
      writeFileSync(next, `${JSON.stringify(data, null, 2)}\n`);
      renameSync(next, file);
    } catch (error) {
      rmSync(next, { force: true });
      throw error;
    }
  };

  const takeLock = (run) => {
    mkdirSync(lock);
    if (!run) writeFileSync(errandOf(dir), "");
    writeFileSync(pidOf(dir), String(process.pid));
    return true;
  };

  return {
    dir,
    tickets: data.tickets,
    now,
    lock({ run = false } = {}) {
      try {
        return takeLock(run);
      } catch {
        if (holds(dir)) return false;
        rmSync(lock, { recursive: true, force: true });
        return takeLock(run);
      }
    },
    unlock() {
      rmSync(lock, { recursive: true, force: true });
    },
    startedToday() {
      return data.days[today()] ?? 0;
    },
    countStart() {
      data.days[today()] = (data.days[today()] ?? 0) + 1;
      save();
    },
    setTicket(id, entry) {
      data.tickets[id] = { ...entry, updatedAt: now().toISOString() };
      save();
    },
    forgetTicket(id) {
      delete data.tickets[id];
      save();
    },
    log(message) {
      const line = `${now().toISOString()} ${message}`;
      console.log(line);
      appendFileSync(join(dir, "orchestrator.log"), `${line}\n`);
    },
    recordRun(run) {
      appendFileSync(
        join(dir, "runs.jsonl"),
        `${JSON.stringify({ at: now().toISOString(), ...run })}\n`,
      );
    },
    saveOutput(name, text) {
      writeFileSync(join(dir, "logs", name), text);
    },
    getPublished() {
      return data.publish;
    },
    setPublished(info) {
      data.publish = info;
      save();
    },
    getBringOver() {
      return data.bringOver;
    },
    setBringOver(info) {
      data.bringOver = info;
      save();
    },
    writeWaiting(info) {
      writeFileSync(waitingFile, `${JSON.stringify(info, null, 2)}\n`);
    },
    clearWaiting() {
      rmSync(waitingFile, { force: true });
    },
  };
}
