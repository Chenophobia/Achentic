import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { getSystemErrorMap } from "node:util";
import { createHub } from "../src/hub.mjs";
import { builderSaid, checkerSaid } from "../src/prompts.mjs";
import { ticketMoments, ticketNow, ticketState, ticketSummary, ticketTitle } from "../page/tickets.mjs";

test("the plain ticket keeps agent paths, commands and errors in Technical", () => {
  const state = { now: 50, queue: [], requests: [], settings: { pausedProjects: [] }, projects: [] };
  const systemErrors = [...getSystemErrorMap().values()].map(([code]) => code).filter((code) => code !== "UNKNOWN");
  for (const raw of ["Open C:\\repo\\src\\app.js", "Run node --test", "Error: ENOENT", "onCancel mutates the draft in edit.ts.",
    "Saving failed with ENOSPC", "Saving failed with EBUSY", ...systemErrors.map((code) => `Saving failed with ${code}`)]) {
    const one = {
      status: "working", title: raw, tldr: raw, builtTldr: raw, problem: raw, stopReason: raw, summary: raw, note: raw,
      now: { phase: "Building", since: 20, detail: raw }, created: 5,
      steps: [{ at: 10, who: "Builder", what: raw, detail: raw, plain: raw }],
      activity: { commands: [{ text: raw, at: 11 }] },
    };
    for (const status of ["working", "stopped", "merged", "dropped", "idea"]) {
      const ticket = { ...one, status };
      const publicWords = [ticketTitle(ticket), ticketSummary(ticket), ticketNow(ticket, state), ticketMoments(ticket, state), ticketState(ticket, state)];
      assert.equal(JSON.stringify(publicWords).includes(JSON.stringify(raw).slice(1, -1)), false, raw);
    }
    const report = builderSaid(`DONE: ${raw}\nPLAIN: ${raw}`);
    assert.equal(report.summary, raw);
    assert.equal(report.plainDraft, raw);
    assert.equal(report.plain, undefined);
  }
});

test("checker commands stay out of both the stuck box and the timeline", () => {
  const state = { now: 50, queue: [], requests: [], settings: { pausedProjects: [] }, projects: [] };
  for (const raw of ["Running python -m pytest failed.", "Running make test failed.", "Running npm run build failed.",
    "After pnpm test, saving stopped.", "I tried git status.", "The check used node --test.",
    "The checker ran python3 -m unittest.", "Executing cargo test failed.", "Trying make check did not work."]) {
    const report = checkerSaid(`VERDICT: FAIL\nPROBLEM: Saving stopped.\nPLAIN: ${raw}`);
    const one = { status: "stopped", created: 5, problem: "The checker kept finding a problem. Choose whether to try again.",
      steps: [{ at: 10, who: "Checker", bad: true, plain: raw }] };
    assert.equal(ticketNow(one, state).detail, "The same work ran into problems three times.", raw);
    assert.equal(ticketMoments(one, state)[1].words, "Sent it back", raw);
    assert.equal(report.plain, undefined, raw);
    assert.equal(report.plainDraft, raw);
  }
  assert.equal(checkerSaid("PLAIN: Moving a node now works.").plain, "Moving a node now works.");
  assert.equal(checkerSaid("PLAIN: You can now make test payments.").plain, "You can now make test payments.");
});

test("plain reports have their own field and old rounds get fixed words", () => {
  const state = { now: 50, queue: [], requests: [], settings: { pausedProjects: [] }, projects: [] };
  const one = { status: "merged", created: 5, mergedAt: 45, steps: [
    { who: "You", at: 5, what: "Asked" },
    { who: "Builder", at: 10, detail: "file.js" },
    { who: "Checker", at: 20, bad: true, detail: "file.js" },
    { who: "Builder", at: 30, detail: "file.js" },
    { who: "Checker", at: 40, detail: "file.js", what: "It works" },
  ] };
  assert.deepEqual(ticketMoments(one, state).map(({ words }) => words), [
    "You asked for it", "Built it", "Sent it back", "Sent back once and repaired", "Tried it. It works", "Waits for a release",
  ]);
  assert.equal(builderSaid("DONE: Details\nPLAIN: Cancel keeps the old amount.").plain, "Cancel keeps the old amount.");
  assert.equal(builderSaid("PLAIN: You can now download an EPUB.").plain, "You can now download an EPUB.");
  assert.deepEqual(checkerSaid("CHECKED: Details\nVERDICT: PASS\nPLAIN: I tried saving. | Cancel keeps the old amount."), {
    checked: "Details", verdict: "PASS", problem: "CHECKED: Details\nVERDICT: PASS\nPLAIN: I tried saving. | Cancel keeps the old amount.",
    remarks: undefined, plain: "I tried saving.", builderPlain: "Cancel keeps the old amount.",
  });
});

test("bringing a dropped ticket back keeps its place and saved work", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "achentic-ticket-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  writeFileSync(join(home, "projects.json"), JSON.stringify({ app: { key: "AP" } }));
  const opened = Promise.withResolvers();
  const closed = Promise.withResolvers();
  const closeStarted = Promise.withResolvers();
  const hub = createHub({ home, github: {
    open: () => opened.promise,
    close: (_, pull) => { closeStarted.resolve(pull); return closed.promise; },
  } });
  const first = hub.add({ project: "app", text: "First" });
  const one = hub.add({ project: "app", text: "Second" });
  hub.change(one.id, "up");
  const { request } = hub.claim("pc", { ai: "claude" });
  const report = hub.report("pc", { request: one.id, claim: request.claim, kind: "pushed", patch: { head: "saved work" } });
  hub.change(one.id, "drop");
  assert.equal(one.status, "dropped");
  hub.change(one.id, "bring");
  assert.deepEqual(hub.order().map(({ id }) => id), [one.id, first.id]);
  assert.equal(one.head, "saved work");
  assert.equal(hub.claim("pc", { ai: "claude" }).request.id, first.id);

  opened.resolve(42);
  assert.equal(await closeStarted.promise, 42);
  await report;
  assert.equal(hub.claim("pc", { ai: "claude", active: [first.id] }), undefined);
  closed.resolve();
  await new Promise(setImmediate);
  const resumed = hub.claim("pc", { ai: "claude", active: [first.id] }).request;
  assert.equal(resumed.id, one.id);
  assert.equal(resumed.head, "saved work");
  assert.equal(resumed.pull, undefined);
});
