import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { kept } from "./kept.mjs";
import { redact } from "./keys.mjs";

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

const CLAIM = /^claim-(\d+)$/;

function listed(folder) {
  try {
    return readdirSync(folder);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

function numberIn(file) {
  const text = kept(file);
  return text === undefined ? undefined : Number(text);
}

const living = (pid) => pid > 0 && alive(pid);

export const lockHeld = (dir) => living(numberIn(pidOf(dir)));

export function runHolds(dir) {
  const pid = numberIn(pidOf(dir));
  return living(pid) && !existsSync(errandOf(dir)) && numberIn(pidOf(dir)) === pid;
}

function takeFree(lock, run) {
  const staged = `${lock}.${process.pid}`;
  rmSync(staged, { recursive: true, force: true });
  mkdirSync(staged);
  if (!run) writeFileSync(join(staged, "errand"), "");
  writeFileSync(join(staged, "pid"), String(process.pid));
  try {
    renameSync(staged, lock);
    return true;
  } catch (error) {
    rmSync(staged, { recursive: true, force: true });
    if (error.code === "ENOTEMPTY" || error.code === "EEXIST") return false;
    throw error;
  }
}

function discard(lock) {
  const gone = `${lock}.gone-${process.pid}`;
  rmSync(gone, { recursive: true, force: true });
  try {
    renameSync(lock, gone);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  rmSync(gone, { recursive: true, force: true, maxRetries: 5 });
}

function move(from, to) {
  try {
    renameSync(from, to);
    return true;
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EINVAL") return false;
    throw error;
  }
}

function removeDead(lock) {
  const names = listed(lock);
  const numbers = names.map((name) => numberIn(join(lock, name)));
  if (numbers.includes(undefined) || numbers.some(living) || names.some((name) => living(Number(CLAIM.exec(name)?.[1])))) return false;
  const found = names.find((name) => name === "pid") ?? names.find((name) => CLAIM.test(name));
  if (found === undefined) {
    rmSync(join(lock, "errand"), { force: true });
    return true;
  }
  const claim = join(lock, `claim-${process.pid}`);
  if (!move(join(lock, found), claim)) return false;
  const holder = numberIn(claim);
  if (holder === undefined) return false;
  if (living(holder)) {
    move(claim, join(lock, found));
    return false;
  }
  discard(lock);
  return true;
}

export function lockAt(lock, { run = false } = {}) {
  return {
    take: () => takeFree(lock, run) || (removeDead(lock) && takeFree(lock, run)),
    release: () => discard(lock),
  };
}

const SAID = ["reason", "finding"];

function withoutKeys(entry) {
  const said = SAID.filter((name) => typeof entry[name] === "string").map((name) => [name, redact(entry[name])]);
  return { ...entry, ...Object.fromEntries(said) };
}

export function writeLog(dir, message, at = new Date()) {
  const line = `${at.toISOString()} ${redact(message)}`;
  try {
    appendFileSync(join(dir, "orchestrator.log"), `${line}\n`);
  } catch (error) {
    console.error(`log not written: ${error.message}`);
  }
  return line;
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
  data.working ??= {};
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

  return {
    dir,
    changing: join(dir, "changing"),
    tickets: data.tickets,
    working: data.working,
    now,
    note(id, patch) {
      data.working[id] = { ...data.working[id], ...withoutKeys(patch) };
      save();
    },
    end(id) {
      delete data.working[id];
      save();
    },
    lock(as) {
      return lockAt(lock, as).take();
    },
    unlock() {
      lockAt(lock).release();
    },
    holds() {
      return numberIn(pidOf(dir)) === process.pid;
    },
    startedToday() {
      return data.days[today()] ?? 0;
    },
    countStart() {
      data.days[today()] = (data.days[today()] ?? 0) + 1;
      save();
    },
    setTicket(id, entry, stillWorking) {
      data.tickets[id] = { ...withoutKeys(entry), updatedAt: now().toISOString() };
      if (stillWorking === undefined) delete data.working[id];
      else data.working[id] = stillWorking;
      save();
    },
    forgetTicket(id) {
      delete data.tickets[id];
      delete data.working[id];
      save();
    },
    log(message) {
      console.log(writeLog(dir, message, now()));
    },
    recordRun(run) {
      appendFileSync(
        join(dir, "runs.jsonl"),
        `${JSON.stringify({ at: now().toISOString(), ...run })}\n`,
      );
    },
    saveOutput(name, text) {
      writeFileSync(join(dir, "logs", name), typeof text === "string" ? redact(text) : text);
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
    getUnchecked() {
      return data.unchecked;
    },
    setUnchecked(info) {
      data.unchecked = info;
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
