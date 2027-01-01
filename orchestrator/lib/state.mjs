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

export const aboutTicket = (text, id) => text.startsWith(`${id} `) || text.startsWith(`${id}:`) || text.includes(` ${id}:`) || text.includes(` ${id} `);

export function writeLog(dir, message, at = new Date()) {
  const line = `${at.toISOString()} ${redact(message)}`;
  try {
    appendFileSync(join(dir, "orchestrator.log"), `${line}\n`);
  } catch (error) {
    console.error(`log not written: ${error.message}`);
  }
  return line;
}

const LEFT = { blocked: "the ticket is blocked", resume: "the ticket went back to work", merged: "the pull request was merged", rejected: "the ticket was cancelled" };

const goesOn = ({ status, verifying, judged, passed }) => status === "merging" || status === "review" || (status === "resume" && (verifying ?? judged ?? passed) !== undefined);

function took(since, now) {
  const seconds = Math.max(0, Math.round((now - Date.parse(since)) / 1000));
  return seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

export function openState(dir, { now = () => new Date() } = {}) {
  mkdirSync(join(dir, "logs"), { recursive: true });
  const file = join(dir, "state.json");
  const lock = lockOf(dir);
  const waitingFile = join(dir, "waiting.json");
  const today = () => now().toLocaleDateString("sv-SE");
  const data = { tickets: {}, working: {}, days: {}, rounds: {} };
  let known;
  const refill = (held, found) => {
    for (const key of Object.keys(held)) delete held[key];
    return Object.assign(held, found);
  };
  const reload = () => {
    const text = existsSync(file) ? readFileSync(file, "utf8") : undefined;
    if (text === known) return;
    known = text;
    const found = text === undefined ? { tickets: {}, days: {} } : JSON.parse(text);
    refill(data, { ...found, tickets: refill(data.tickets, found.tickets), working: refill(data.working, found.working), rounds: refill(data.rounds, found.rounds) });
  };
  reload();
  const save = () => {
    const next = `${file}.tmp`;
    const text = `${JSON.stringify(data, null, 2)}\n`;
    try {
      writeFileSync(next, text);
      renameSync(next, file);
    } catch (error) {
      rmSync(next, { force: true });
      throw error;
    }
    known = text;
  };

  return {
    dir,
    changing: join(dir, "changing"),
    tickets: data.tickets,
    working: data.working,
    rounds: data.rounds,
    setRound(id, round) {
      data.rounds[id] = round;
      save();
    },
    endRound(id, how) {
      const round = data.rounds[id];
      if (round === undefined || round.ended) return;
      this.log(`${id}: round at GitHub on ${round.sha.slice(0, 7)}, started by ${round.why}, ${how} after ${took(round.since, now())}`);
      this.setRound(id, { ...round, ended: true });
    },
    leaveRound(id, why) {
      const round = data.rounds[id];
      if (round === undefined || round.ended) return;
      this.endRound(id, `was left running, ${why},`);
      this.setRound(id, { ...data.rounds[id], left: true, reopen: undefined });
    },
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
      if (!lockAt(lock, as).take()) return false;
      reload();
      return true;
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
      if (stillWorking === undefined && !goesOn(entry)) this.leaveRound(id, LEFT[entry.status] ?? "the ticket changed");
    },
    forgetTicket(id) {
      this.leaveRound(id, "the ticket starts over");
      delete data.rounds[id];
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
    get turn() {
      return data.turn;
    },
    setTurn(id) {
      data.turn = id;
      save();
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
