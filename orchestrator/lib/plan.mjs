import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { kept } from "./kept.mjs";

const FRESH_MS = 15 * 60_000;
const WINDOWS = { fiveHour: "five_hour", week: "seven_day" };

const fileIn = (home) => join(home, "plan.json");
const read = (home) => kept(fileIn(home), JSON.parse) ?? {};

function eventOf(line) {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

export function answerOf(stdout) {
  const lines = stdout.split("\n").filter((line) => line.trim() !== "");
  const events = lines.map(eventOf);
  const limits = events.filter((event) => event?.type === "rate_limit_event").map((event) => event.rate_limit_info ?? event);
  const last = events.findLastIndex((event) => event?.type === "result");
  if (last >= 0) return { answer: lines[last], limits };
  return { answer: events.some((event) => event?.type !== undefined) ? "" : stdout, limits };
}

export function recordPlan(home, limits, now = Date.now()) {
  if (limits.length === 0) return;
  const plan = { ...read(home) };
  for (const { rateLimitType, utilization, resetsAt } of limits) {
    if (typeof utilization !== "number" || utilization < 0 || utilization > 1) continue;
    plan[rateLimitType] = { percent: Math.round(utilization * 100), at: now, resetsAt };
  }
  mkdirSync(home, { recursive: true });
  const draft = `${fileIn(home)}.${process.pid}.tmp`;
  writeFileSync(draft, JSON.stringify(plan));
  renameSync(draft, fileIn(home));
}

export function planNow(home, now = Date.now()) {
  const plan = read(home);
  const window = (type) => {
    const found = plan[type];
    if (found === undefined) return { percent: null, known: "not known", at: null };
    const fresh = now - found.at < FRESH_MS && !(found.resetsAt * 1000 <= now);
    return { percent: fresh ? found.percent : null, known: fresh ? "known" : "not known", at: new Date(found.at).toISOString() };
  };
  return Object.fromEntries(Object.entries(WINDOWS).map(([name, type]) => [name, window(type)]));
}
