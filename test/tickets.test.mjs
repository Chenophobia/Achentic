import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createHub } from "../src/hub.mjs";
import { builderSaid, checkerSaid } from "../src/prompts.mjs";
import { roundWords, ticketMoments, ticketNow, ticketState, ticketSummary, ticketTitle } from "../page/tickets.mjs";

test("the plain ticket keeps agent paths, commands and errors in Technical", () => {
  const state = { now: 50, queue: [], requests: [], settings: { pausedProjects: [] }, projects: [] };
  for (const raw of ["Open C:\\repo\\src\\app.js", "Run node --test", "Error: ENOENT", "onCancel mutates the draft in edit.ts.",
    "Saving failed with ENOSPC", "Saving failed with EBUSY"]) {
    const one = {
      status: "working", title: raw, tldr: raw, builtTldr: raw, problem: raw, stopReason: raw, summary: raw, note: raw,
      now: { phase: "Building", since: 20, detail: raw }, created: 5,
      steps: [{ at: 10, who: "Builder", what: raw, detail: raw, plain: raw }],
      activity: { commands: [{ text: raw, at: 11 }] },
    };
    for (const status of ["working", "stopped", "merged", "dropped", "idea"]) {
      const ticket = { ...one, status };
      const publicWords = [ticketNow(ticket, state), ticketMoments(ticket, state), ticketState(ticket, state)];
      assert.equal(JSON.stringify(publicWords).includes(JSON.stringify(raw).slice(1, -1)), false, raw);
    }
    const report = builderSaid(`DONE: ${raw}\nPLAIN: ${raw}`);
    assert.equal(report.summary, raw);
    assert.equal(report.plainDraft, raw);
    assert.equal(report.plain, undefined);
  }
});

test("an iPhone and iPad ticket keeps its title and summary", () => {
  const title = "Easy to read on iPhone and iPad";
  const tldr = "ChatGPT makes the HelpDesk easier to read.";
  const one = { title, tldr: "An older summary.", builtTldr: tldr, status: "merged", created: 5, mergedAt: 20,
    steps: [{ who: "Builder", at: 10, what: "Built it", plainDraft: "HelpDesk looks right on iOS and macOS." }] };
  const state = { now: 50, queue: [], requests: [], settings: { pausedProjects: [] }, projects: [] };
  assert.equal(ticketTitle(one), title);
  assert.equal(ticketSummary(one), one.tldr);
  assert.equal(ticketSummary({ ...one, tldr: undefined }), tldr);
  assert.equal(ticketSummary({ ...one, builtTldr: "GitHub and ChatGPT work on iPhone." }), "GitHub and ChatGPT work on iPhone.");
  assert.equal(ticketTitle({ title: "Keep API v2.1 / v2.2" }), "Keep API v2.1 / v2.2");
  assert.equal(ticketMoments({ ...one, tldr }, state)[1].words, one.steps[0].plainDraft);
});

test("checker commands stay out of both the stuck box and the timeline", () => {
  const state = { now: 50, queue: [], requests: [], settings: { pausedProjects: [] }, projects: [] };
  for (const raw of ["Running python -m pytest failed.", "Running make test failed.", "Running npm run build failed.",
    "After pnpm test, saving stopped.", "I tried git status.", "The check used node --test.",
    "The checker ran python3 -m unittest.", "Executing cargo test failed.", "Running go build failed."]) {
    const report = checkerSaid(`VERDICT: FAIL\nPROBLEM: Saving stopped.\nPLAIN: ${raw}`);
    const one = { status: "stopped", created: 5, problem: "The checker kept finding a problem. Choose whether to try again.",
      steps: [{ at: 10, who: "Checker", bad: true, plain: raw }] };
    assert.equal(ticketNow(one, state).detail, "The same work ran into problems three times.", raw);
    assert.equal(ticketMoments(one, state)[1].words, "Sent it back", raw);
    assert.equal(report.plain, undefined, raw);
    assert.equal(report.plainDraft, raw);
  }
});

test("the plain rule checks the listed shapes and words only", () => {
  const programs = "npm npx pnpm yarn node deno bun python python3 pip pytest git docker curl bash powershell cargo".split(" ");
  const blocked = [
    ...programs.map((program) => `I tried ${program[0].toUpperCase() + program.slice(1)} again.`),
    ...["make", "go"].flatMap((program) => ["test", "build", "run", "install"].map((action) => `${program} ${action} failed.`)),
    ...Array.from("\x60/\\_={}<>|").map((mark) => `Saving ${mark} failed.`),
    "The -m option did not work.", "Open my.notes first.", "The re--try failed.", "The saveDraft step failed.",
    "You can now download an EPUB.", "a".repeat(121),
  ];
  for (const line of blocked) assert.equal(roundWords(line), undefined, line);
  for (const line of ["The PDF is ready.", "Make a payment.", "Go to the next page.", "Trying make check did not work.",
    "The read-only copy is ready.", "Saving failed with econnrefused.", "a".repeat(120)]) {
    assert.equal(roundWords(line), line);
  }
  const longDraft = "a".repeat(260);
  assert.equal(checkerSaid(`PLAIN: ${longDraft}`).plainDraft, longDraft);
  assert.equal(builderSaid(`PLAIN: ${longDraft}`).plainDraft, longDraft);
  assert.equal(checkerSaid("PLAIN: Saving stopped. | Cancel works.").plain, undefined);
  assert.equal(checkerSaid("PLAIN: Saving stopped. | Cancel works.").plainDraft, "Saving stopped. | Cancel works.");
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
  assert.deepEqual(checkerSaid("CHECKED: Details\nVERDICT: PASS\nPLAIN: I tried saving.\nBUILDER PLAIN: Cancel keeps the old amount."), {
    checked: "Details", verdict: "PASS", problem: "CHECKED: Details\nVERDICT: PASS\nPLAIN: I tried saving.\nBUILDER PLAIN: Cancel keeps the old amount.",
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

test("ticket moments name commands and owner actions even in the same second", () => {
  const state = { now: 50, queue: [], requests: [], settings: { pausedProjects: [] }, projects: [] };
  const one = { status: "github", waiting: 20, created: 5, steps: [
    { who: "You", what: "Asked", from: "Hub", at: 5 },
    { who: "You", what: "Paused it", from: "Claude", at: 10, detail: "Check the wording first." },
    { who: "You", what: "Let it go on", from: "Mission control", at: 10 },
  ] };
  const moments = ticketMoments(one, state);
  assert.deepEqual(moments.map(({ words }) => words), [
    "A command added it", "Claude paused it", "You let it go on", "Waiting for GitHub's tests",
  ]);
  assert.equal(moments[1].detail, "Check the wording first.");
  assert.equal(moments.at(-1).detail, "When they pass, it goes in by itself.");
  assert.equal(ticketState(one, state).what, "Waiting for GitHub's tests");
  const rerun = { ...one, tested: { state: "rerunning" }, note: "The failed test runs once more" };
  assert.equal(ticketNow(rerun, state).detail, rerun.note);
  assert.ok(ticketNow(rerun, state).actions.includes("pause"));
  const paused = ticketNow({ ...rerun, paused: true, steps: one.steps.slice(0, 2) }, state);
  assert.equal(paused.heading, "Paused");
  assert.equal(paused.detail, "Claude paused it. Check the wording first.");
});

test("only an owner pause clears the owner's continue, including after a restart", (t) => {
  const home = mkdtempSync(join(tmpdir(), "achentic-ticket-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  writeFileSync(join(home, "projects.json"), JSON.stringify({ app: { key: "AP" } }));
  const open = () => createHub({ home, github: {} });
  let hub = open();
  const { id } = hub.add({ project: "app", text: "Keep the old amount" });
  t.mock.method(Date, "now", () => new Date(2027, 0, 2, 5, 36).getTime());
  const one = hub.request(id);
  Object.assign(one, { status: "github", waiting: Date.now() });
  hub.store.save(one);
  const pause = (input = {}) => hub.change(id, "pause", { from: "Claude", ...input });
  assert.throws(() => pause(), /pause AP-1 "why"/);
  pause({ note: "Check the wording first." });
  hub.change(id, "resume", { from: "Mission control" });
  hub = open();
  const denied = /The owner let it go on at 05:36\./;
  assert.throws(() => pause({ note: "Check again." }), denied);
  assert.equal(hub.request(id).paused, false);
  hub.change(id, "resume", { from: "A command" });
  assert.throws(() => pause({ note: "Check again." }), denied);
  pause({ note: "The owner asked to stop.", ownerAsked: true });
  hub.change(id, "resume", { from: "A command" });
  assert.throws(() => pause({ note: "Check again." }), denied);
  hub.change(id, "pause", { from: "Discord" });
  hub.change(id, "resume", { from: "A command" });
  pause({ note: "Check again." });
  assert.equal(hub.request(id).paused, true);
});
