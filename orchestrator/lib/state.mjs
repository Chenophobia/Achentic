import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function openState(dir, { now = () => new Date() } = {}) {
  mkdirSync(join(dir, "logs"), { recursive: true });
  const file = join(dir, "state.json");
  const lock = join(dir, "lock");
  const pidFile = join(lock, "pid");
  const waitingFile = join(dir, "waiting.json");
  const today = () => now().toLocaleDateString("sv-SE");
  const data = existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : { tickets: {}, days: {} };
  const save = () => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);

  const takeLock = () => {
    mkdirSync(lock);
    writeFileSync(pidFile, String(process.pid));
    return true;
  };

  return {
    dir,
    tickets: data.tickets,
    now,
    lock() {
      try {
        return takeLock();
      } catch {
        const holder = existsSync(pidFile) ? Number(readFileSync(pidFile, "utf8")) : 0;
        if (holder > 0 && alive(holder)) return false;
        rmSync(lock, { recursive: true, force: true });
        return takeLock();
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
    writeWaiting(info) {
      writeFileSync(waitingFile, `${JSON.stringify(info, null, 2)}\n`);
    },
    clearWaiting() {
      rmSync(waitingFile, { force: true });
    },
  };
}
