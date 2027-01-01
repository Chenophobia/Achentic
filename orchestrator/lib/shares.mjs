export const MAX_TOTAL = 100;
const BAD_READINGS = 3;
const GOOD_READINGS = 8;
const HOLD_AFTER_FALL_MS = 10 * 60_000;
const CPU_FULL = 90;
const CPU_EASY = 75;
const MEMORY_FULL = 0.9;
const MEMORY_EASY = 0.75;
const DISK_EASY_GB = 25;

export function fit(wishes, total) {
  const wanted = Object.entries(wishes).filter(([, wish]) => wish > 0);
  const asked = wanted.reduce((sum, [, wish]) => sum + wish, 0);
  if (total === undefined || asked <= total) return { ...wishes };
  wanted.sort(([a, one], [b, other]) => other - one || a.localeCompare(b));
  const given = Object.fromEntries(Object.keys(wishes).map((name) => [name, 0]));
  let left = total;
  for (const [name] of wanted.slice(0, left)) given[name] = 1;
  left -= Math.min(left, wanted.length);
  const short = ([name, wish]) => (wish * total) / asked - given[name];
  for (; left > 0; left -= 1) {
    const [name] = wanted.filter(([name, wish]) => given[name] < wish).reduce((best, next) => (short(next) > short(best) ? next : best));
    given[name] += 1;
  }
  return given;
}

function judged({ level, used, total, cpu, disk }, minFreeGb) {
  const taken = used / total;
  const known = level === "fine" || level === "tight" || level === "critical";
  if (known ? level !== "fine" : taken >= MEMORY_FULL) return "bad";
  if (cpu >= CPU_FULL || disk < minFreeGb) return "bad";
  const easy = (known || taken < MEMORY_EASY) && cpu !== null && cpu < CPU_EASY && disk >= DISK_EASY_GB;
  return easy ? "good" : "between";
}

export function nextTotal(memo, { total, waiting, reading, minFreeGb, now }) {
  const word = judged(reading, minFreeGb);
  const wanted = word === "good" && !waiting ? "between" : word;
  const seen = wanted === memo.word ? memo.seen + 1 : 1;
  const next = { ...memo, word: wanted, seen };
  if (wanted === "bad" && seen >= BAD_READINGS && total > 1) return { memo: { ...next, seen: 0, fell: now }, total: total - 1 };
  const held = next.fell !== undefined && now - next.fell < HOLD_AFTER_FALL_MS;
  if (wanted === "good" && seen >= GOOD_READINGS && !held && total < MAX_TOTAL) return { memo: { ...next, seen: 0 }, total: total + 1 };
  return { memo: next, total };
}
