import assert from "node:assert/strict";
import { test } from "node:test";
import { finding } from "../lib/proc.mjs";

test("the failing line and the five detail lines after it lead the finding, before any passing line", () => {
  const before = Array.from({ length: 19 }, (_, i) => `[flow-${i}] PASS`);
  const failure = "[responsive-phone] FAILED: expected the button to reach the bottom of a phone screen";
  const detail = Array.from({ length: 5 }, (_, i) => `  detail line ${i + 1}`);
  const after = Array.from({ length: 280 }, (_, i) => `[other-${i}] PASS`);
  const raw = [...before, failure, ...detail, ...after].join("\n");
  const result = finding(raw);
  const lines = result.split("\n");
  assert.equal(lines[0], failure);
  assert.deepEqual(lines.slice(1, 6), detail);
  assert.ok(!lines.slice(0, 6).some((line) => line.includes("PASS")));
});

test("several failures appear in the finding in the order they were printed, without the passing lines between or around them", () => {
  const mid = Array.from({ length: 25 }, (_, i) => `[mid-${i}] PASS`);
  const end = Array.from({ length: 25 }, (_, i) => `[end-${i}] PASS`);
  const raw = ["[a] FAIL: first", ...mid, "[c] FAIL: second", ...end].join("\n");
  const result = finding(raw);
  assert.ok(result.indexOf("[a] FAIL: first") < result.indexOf("[c] FAIL: second"));
  assert.ok(!result.includes("[mid-"));
});

test("a failure part over 120 lines is cut, with one line saying how many were left out", () => {
  const failures = Array.from({ length: 10 }, (_, i) => [`[flow-${i}] FAIL: broke`, ...Array.from({ length: 19 }, (_, j) => `  detail ${i}.${j}`)]).flat();
  const raw = failures.join("\n");
  const result = finding(raw);
  const lines = result.split("\n");
  assert.equal(lines[120], "(80 more failing line(s) left out)");
  assert.ok(lines.length <= 136);
});

test("FAILED, not ok, Error:, AssertionError and the cross mark node --test prints all count as failure lines, in any case", () => {
  for (const line of ["[x] failed: oops", "not ok 1 - oops", "boom\nError: oops", "AssertionError [ERR]: 1 == 2", "✖ oops (1ms)"]) {
    const result = finding(`passing line one\npassing line two\n${line}\npassing line three`);
    assert.ok(result.includes(line.split("\n").at(-1)), `${JSON.stringify(line)} did not trigger a finding:\n${result}`);
  }
});

test("a summary that says 0 failed, in either order, is not a failure line", () => {
  const raw = Array.from({ length: 70 }, (_, i) => `[flow-${i}] PASS`).join("\n") + "\n0 failed, 70 passed\nfail 0, pass 70\nall gates ok";
  const result = finding(raw);
  assert.doesNotMatch(result, /\[flow-0\] PASS/);
  assert.match(result, /all gates ok/);
});

test("nothing that looks like a failure falls back to the last 60 lines, as before", () => {
  const raw = Array.from({ length: 90 }, (_, i) => `line ${i + 1}`).join("\n");
  const result = finding(raw);
  assert.equal(result, Array.from({ length: 60 }, (_, i) => `line ${i + 31}`).join("\n"));
});

test("after the failure part, the finding holds the last 15 lines without repeating a line already shown", () => {
  const raw = ["[a] FAIL: broke", "  detail", ...Array.from({ length: 30 }, (_, i) => `[other-${i}] PASS`), "all gates ok"].join("\n");
  const result = finding(raw);
  const lines = result.split("\n");
  assert.equal(lines.filter((line) => line === "[a] FAIL: broke").length, 1);
  assert.equal(lines.at(-1), "all gates ok");
  assert.equal(lines.filter((line) => line === "[other-29] PASS").length, 1);
});
