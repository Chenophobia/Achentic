export const LIMIT = /\b(session|usage|weekly|rate) limit\b/i;
const RESET = /resets\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*\(([^)]+)\))?/i;
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;

function offsetMinutes(zone, atMs) {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset", hour: "2-digit" })
    .formatToParts(new Date(atMs))
    .find((entry) => entry.type === "timeZoneName").value;
  const match = /GMT([+-])(\d{2}):?(\d{2})?/.exec(part);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

function zonedParts(atMs, zone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(atMs));
  const get = (type) => Number(parts.find((entry) => entry.type === type).value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function zonedMs(zone, year, month, day, hour, minute, guessMs) {
  const wallMs = Date.UTC(year, month - 1, day, hour, minute, 0);
  const first = wallMs - offsetMinutes(zone, guessMs) * MINUTE_MS;
  return wallMs - offsetMinutes(zone, first) * MINUTE_MS;
}

function addDay({ year, month, day }) {
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

function nextOccurrence(nowMs, zone, hour, minute) {
  const today = zonedParts(nowMs, zone);
  const atToday = zonedMs(zone, today.year, today.month, today.day, hour, minute, nowMs);
  if (atToday >= nowMs) return atToday;
  const tomorrow = addDay(today);
  return zonedMs(zone, tomorrow.year, tomorrow.month, tomorrow.day, hour, minute, nowMs);
}

export function limitReset(message, nowMs) {
  const match = RESET.exec(message);
  if (!match) return undefined;
  const [, hourText, minuteText, meridiem, zoneText] = match;
  let hour = Number(hourText);
  if (meridiem?.toLowerCase() === "pm" && hour !== 12) hour += 12;
  if (meridiem?.toLowerCase() === "am" && hour === 12) hour = 0;
  const minute = Number(minuteText ?? 0);
  const zone = zoneText ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    return nextOccurrence(nowMs, zone, hour, minute) + MINUTE_MS;
  } catch {
    return undefined;
  }
}

export function nextLimitReset(message, nowMs) {
  const until = limitReset(message, nowMs);
  return until !== undefined && until - nowMs <= SIX_HOURS_MS ? until : undefined;
}
