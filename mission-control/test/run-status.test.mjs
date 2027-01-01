import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage } from "./support/dom.mjs";

function app(name, title, run) {
  return { name, title, now: [], run, release: { waiting: [] }, days: [], today: { usd: 0, runs: 0 }, week: { usd: 0, runs: 0 }, total: { usd: 0, runs: 0 } };
}

const waitingRun = (reason, until) => ({ state: "waiting", reason, since: "2026-01-01T00:00:00.000Z", until });
const stoppedRun = (ready, endedAt, endedReason) => ({ state: "stopped", ready, endedAt, endedReason, command: "node orchestrator/orchestrator.mjs run --all --repo /work/demo" });
const clockLike = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

test("the top bar reads a daily cap pause and an account limit pause in their own words", () => {
  const { sandbox, S } = loadPage();
  S.tickets = [];
  S.apps = [app("demo", "demo", waitingRun("daily cap", "2026-01-02T00:00:00.000Z"))];
  assert.match(sandbox.totsHtml({}), new RegExp(`Daily cap reached, goes on at ${clockLike("2026-01-02T00:00:00.000Z")}`));

  S.apps = [app("demo", "demo", waitingRun("account limit", "2026-01-01T01:31:00.000Z"))];
  assert.match(sandbox.totsHtml({}), new RegExp(`Paused until ${clockLike("2026-01-01T01:31:00.000Z")}, account limit`));
});

test("a paused ticket's row reads as Paused, with its reason and continue time, not Queued", () => {
  const { sandbox, S } = loadPage();
  S.apps = [app("demo", "demo")];
  const t = { app: "demo", id: "A-1", title: "Thing", status: "paused", phase: 2, resumesAt: "2026-01-01T01:31:00.000Z", reason: "Claude usage limit reached" };
  const html = sandbox.queueRow(t);
  assert.match(html, />Paused</);
  assert.doesNotMatch(html, /Queued/);
  assert.match(html, new RegExp(`Continues ${clockLike("2026-01-01T01:31:00.000Z")} · Claude usage limit reached`));
});

test("a paused ticket is listed in the queue", () => {
  const { sandbox, S } = loadPage();
  S.apps = [app("demo", "demo")];
  S.tickets = [{ app: "demo", id: "A-1", title: "Thing", status: "paused", phase: 2, resumesAt: "2026-01-01T01:31:00.000Z" }];
  assert.deepEqual([...sandbox.queued()].map((t) => t.id), ["A-1"], "the paused ticket is not silently dropped");
});

test("needs() carries one entry per project whose run stopped with work left, filtered by the chosen project", () => {
  const { sandbox, S } = loadPage();
  S.loaded = true;
  S.apps = [app("demo", "demo", stoppedRun(2, "2026-01-01T23:26:00.000Z", "daily cap of 3 reached, the waits are used up")), app("other", "other", { state: "idle" })];
  S.tickets = [];
  S.watch = {};
  const all = sandbox.needs();
  assert.equal(all.filter((x) => x.k === "stopped").length, 1);
  assert.equal(all.find((x) => x.k === "stopped").app, "demo");

  S.app = "other";
  assert.equal(sandbox.needs().filter((x) => x.k === "stopped").length, 0, "with one project chosen, another project's stopped run does not show");
});

test("a project already showing a stopped run loses that need the moment its run starts waiting, and regains it once the run stops again", () => {
  const { sandbox, S } = loadPage();
  S.loaded = true;
  const project = app("demo", "demo", stoppedRun(2, "2026-01-01T23:26:00.000Z", "skipped"));
  S.apps = [project];
  S.tickets = [];
  S.watch = {};
  assert.equal(sandbox.needs().filter((x) => x.k === "stopped" && x.app === "demo").length, 1, "starts stopped");

  project.run = waitingRun("account limit", "2026-01-01T01:31:00.000Z");
  assert.equal(sandbox.needs().filter((x) => x.k === "stopped" && x.app === "demo").length, 0, "a waiting run is not a stopped need, even though the project was one a moment ago");

  project.run = { state: "building" };
  assert.equal(sandbox.needs().filter((x) => x.k === "stopped" && x.app === "demo").length, 0, "a building run is not a stopped need either");

  project.run = stoppedRun(2, "2026-01-01T23:30:00.000Z", "2 blocked, the waits are used up");
  assert.equal(sandbox.needs().filter((x) => x.k === "stopped" && x.app === "demo").length, 1, "stopped again once the run ends with work left");
});

test("needsCountFor counts a project's own stopped run alongside its review/blocked tickets", () => {
  const { sandbox, S } = loadPage();
  S.apps = [app("demo", "demo", stoppedRun(1, "2026-01-01T23:26:00.000Z", "skipped"))];
  S.tickets = [{ app: "demo", id: "A-1", status: "blocked" }];
  S.watch = {};
  assert.equal(sandbox.needsCountFor("demo"), 2);
});

test("the count of tickets running is replaced by the waiting phrase, and falls back once the run goes on", () => {
  const { sandbox, S } = loadPage();
  S.apps = [app("demo", "demo", waitingRun("account limit", "2026-01-01T01:31:00.000Z"))];
  S.tickets = [];
  const phrase = `Paused until ${clockLike("2026-01-01T01:31:00.000Z")}, account limit`;
  assert.equal(sandbox.totsHtml({}), phrase);

  S.apps[0].run = { state: "building" };
  assert.equal(sandbox.totsHtml({}), "0 tickets running");
});

test("a waiting project's row carries the same state, a building or idle one does not", () => {
  const { sandbox, S } = loadPage();
  S.loaded = true;
  S.apps = [app("demo", "demo", waitingRun("account limit", "2026-01-01T01:31:00.000Z")), app("other", "other", { state: "building" })];
  const [demo, other] = sandbox.projectsHtml().split("</li>");
  assert.match(demo, /Paused until/);
  assert.doesNotMatch(other, /Paused/);
});

test("a merging ticket is on Home as in pull request, with its link, and is not counted as finished", () => {
  const { sandbox, S } = loadPage();
  S.loaded = true;
  S.apps = [app("demo", "demo")];
  S.tickets = [{ app: "demo", id: "A-1", title: "Thing", status: "merging", phase: 4, pr: { number: 7, url: "https://github.test/me/app/pull/7" } }];
  const home = sandbox.homeHtml();
  assert.match(home.now, />In pull request</);
  assert.match(home.now, /Pull request <a href="https:\/\/github\.test\/me\/app\/pull\/7"[^>]*target="_blank"[^>]*>#7<\/a> · waiting for GitHub's checks/);
  assert.equal(home.needs, "");
});

test("a merging ticket is never counted in needs you, even once it shows up in the ticket list", () => {
  const { sandbox, S } = loadPage();
  S.loaded = true;
  S.apps = [app("demo", "demo")];
  S.tickets = [{ app: "demo", id: "A-1", status: "merging", updatedAt: "2026-01-01T00:00:00Z" }];
  S.watch = {};
  assert.equal(sandbox.needs().length, 0);
  assert.equal(sandbox.needsCountFor("demo"), 0);
});

test("a merging ticket's panel shows the pull request line and link, and no button, since GitHub decides its fate", () => {
  const { sandbox, S } = loadPage();
  const nodes = {};
  sandbox.document.querySelector = (selector) => (nodes[selector] ??= sandbox.document.createElement());
  const t = { id: "A-1", app: "demo", title: "Thing", status: "merging", phase: 4, phases: {}, pr: { number: 7, url: "https://github.test/me/app/pull/7" }, needsDecision: false };
  S.sel = "demo/A-1";
  S.detail = { key: S.sel, ticket: t, app: "demo" };
  sandbox.renderDetail();
  assert.match(nodes["#dverd"].innerHTML, /Pull request <a href="https:\/\/github\.test\/me\/app\/pull\/7"[^>]*>#7<\/a> · waiting for GitHub's checks/);
  assert.equal(nodes["#dacts"].innerHTML, "");
});

test("the Deploy phase story names GitHub's pull request merge for a project configured that way, not local-only merging", () => {
  const { sandbox } = loadPage();
  const reviewTicket = { status: "review", phase: 4, phases: { Deploy: { ready: true, branch: "agent/A-1" } }, prMerge: true, base: "main" };
  const reviewHtml = sandbox.story(reviewTicket, "demo");
  assert.match(reviewHtml, /gets its own pull request/);
  assert.match(reviewHtml, /GitHub merges it when its checks pass/);
  assert.doesNotMatch(reviewHtml, /merges on this machine only/);

  const mergingTicket = { status: "merging", phase: 4, phases: { Deploy: {} }, prMerge: true, pr: { number: 7, url: "https://github.test/me/app/pull/7" } };
  const mergingHtml = sandbox.story(mergingTicket, "demo");
  assert.match(mergingHtml, /Pull request <a href="https:\/\/github\.test\/me\/app\/pull\/7"[^>]*>#7<\/a> · waiting for GitHub's checks/);

  const localTicket = { status: "review", phase: 4, phases: { Deploy: { ready: true, branch: "agent/A-1" } }, prMerge: false, base: "main" };
  const localHtml = sandbox.story(localTicket, "demo");
  assert.match(localHtml, /merges on this machine only/);
  assert.doesNotMatch(localHtml, /gets its own pull request/);
});

test("All tickets shows a merging ticket's pull request number next to its status", () => {
  const { sandbox, S } = loadPage();
  S.loaded = true;
  S.apps = [app("demo", "demo")];
  S.tickets = [{ app: "demo", id: "A-1", title: "Thing", status: "merging", phase: 4, pr: { number: 7, url: "https://github.test/me/app/pull/7" } }];
  const html = sandbox.foundHtml();
  assert.match(html, /In pull request/);
  assert.match(html, /<a href="https:\/\/github\.test\/me\/app\/pull\/7"[^>]*>#7<\/a>/);
});

test("with All chosen, every waiting project's phrase shows; with one chosen, only its own", () => {
  const { sandbox, S } = loadPage();
  S.apps = [app("alpha", "Alpha", waitingRun("daily cap", "2026-01-02T00:00:00.000Z")), app("beta", "Beta", waitingRun("account limit", "2026-01-01T01:31:00.000Z"))];
  S.tickets = [];
  S.app = "";
  let html = sandbox.totsHtml({});
  assert.match(html, /Alpha/);
  assert.match(html, /Beta/);

  S.app = "beta";
  html = sandbox.totsHtml({});
  assert.doesNotMatch(html, /Alpha/);
  assert.match(html, /Paused until/);
});

test("a waiting row reads a limit-expired ticket as waiting for a free place, not Paused", () => {
  const { sandbox } = loadPage();
  assert.equal(sandbox.queueReason({ status: "queued", waitsFor: [] }), "Waiting for a free place");
});

test("a waiting row reads a ticket sent back as continuing its earlier work, not plain Queued", () => {
  const { sandbox } = loadPage();
  assert.equal(sandbox.queueReason({ status: "queued", waitsFor: [], reason: "Sent back to the builder on the same branch" }), "Continues its earlier work");
});

test("a waiting row and the open ticket show both the held-until and the tries-again time for a ticket a far-off reset still holds", () => {
  const { sandbox, S } = loadPage();
  const t = { id: "A-1", app: "demo", title: "Thing", status: "paused", phase: 2, phases: {}, resumesAt: "2026-01-01T01:31:00.000Z", heldUntil: "2026-01-02T06:41:00.000Z", reason: "Weekly limit reached", needsDecision: false };
  assert.match(sandbox.queueReason(t), /Held until .*tries again/);
  const nodes = {};
  sandbox.document.querySelector = (selector) => (nodes[selector] ??= sandbox.document.createElement());
  S.sel = "demo/A-1";
  S.detail = { key: S.sel, ticket: t, app: "demo" };
  sandbox.renderDetail();
  assert.match(nodes["#dverd"].innerHTML, /held until/i);
  assert.match(nodes["#dverd"].innerHTML, /tries again/);
});

test("the open ticket of a limit-expired, queued ticket reads Queued with waiting for a free place, not Paused", () => {
  const { sandbox, S } = loadPage();
  const nodes = {};
  sandbox.document.querySelector = (selector) => (nodes[selector] ??= sandbox.document.createElement());
  const t = { id: "A-1", app: "demo", title: "Thing", status: "queued", phase: 1, phases: {}, waitsFor: [], needsDecision: false };
  S.sel = "demo/A-1";
  S.detail = { key: S.sel, ticket: t, app: "demo" };
  sandbox.renderDetail();
  assert.match(nodes["#dhead"].innerHTML, /Queued/);
  assert.match(nodes["#dverd"].innerHTML, /Waiting for a free place/);
  assert.doesNotMatch(nodes["#dverd"].innerHTML, /Paused/);
});
