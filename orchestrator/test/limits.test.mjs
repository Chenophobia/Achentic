import assert from "node:assert/strict";
import { test } from "node:test";
import { nextLimitReset } from "../lib/limits.mjs";

test("a message naming a zone and minutes waits until one minute past the next occurrence of that time", () => {
  const readAt = Date.parse("2026-12-19T22:26:00Z");
  const until = nextLimitReset("You've hit your session limit · resets 1:30am (Europe/Lisbon)", readAt);
  assert.equal(new Date(until).toISOString(), "2026-12-20T01:31:00.000Z");
});

test("a message naming no zone uses the machine's own zone", () => {
  const readAt = Date.parse("2026-12-19T10:00:00Z");
  const until = nextLimitReset("resets 3pm", readAt);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const expected = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).format(new Date(until));
  assert.equal(expected, "15:01");
});

test("a message naming minutes and a zone waits until one minute past that exact time", () => {
  const readAt = Date.parse("2026-12-19T20:00:00-05:00");
  const until = nextLimitReset("resets 11:45pm (America/New_York)", readAt);
  assert.equal(new Date(until).toISOString(), "2026-12-20T04:46:00.000Z");
});

test("a message naming no time falls back to nothing", () => {
  const readAt = Date.parse("2026-12-19T20:00:00Z");
  assert.equal(nextLimitReset("You hit your limit, try later.", readAt), undefined);
});

test("a time more than six hours away falls back to nothing", () => {
  const readAt = Date.parse("2026-12-19T08:00:00Z");
  assert.equal(nextLimitReset("resets 1:30am (Europe/Lisbon)", readAt), undefined);
});

test("a time exactly six hours away is kept, one minute more falls back", () => {
  const atSix = Date.parse("2026-12-19T19:31:00Z");
  assert.equal(new Date(nextLimitReset("resets 1:30am (Europe/Lisbon)", atSix)).toISOString(), "2026-12-20T01:31:00.000Z");
  const overSix = Date.parse("2026-12-19T19:30:00Z");
  assert.equal(nextLimitReset("resets 1:30am (Europe/Lisbon)", overSix), undefined);
});
