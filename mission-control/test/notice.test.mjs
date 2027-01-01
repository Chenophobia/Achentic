import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage as loadDom, settle } from "./support/dom.mjs";

function loadPage() {
  const notices = [];
  const { sandbox, S } = loadDom();
  sandbox.showNeedsNotice = (fresh) => notices.push(fresh);
  return { sandbox, notices, S };
}

function ticket(id, app, status, updatedAt) {
  return { id, app, status, updatedAt };
}

function bug(id, firstSeen) {
  return { id, source: "errors", status: "unresolved", tickets: [], firstSeen, lastSeen: firstSeen, title: `Error ${id}` };
}

function keysOf(notice) {
  return notice.map((x) => (x.k === "err" ? `err:${x.app}:${x.bug.id}` : `${x.t.app}/${x.t.id}`)).sort();
}

test("no notice when tickets load before monitoring, on first load", async () => {
  const { sandbox, notices, S } = loadPage();
  await settle();

  S.loaded = true;
  S.apps = [{ name: "demo" }];
  S.tickets = [ticket("LJA-2", "demo", "review", "2026-01-01T00:00:00Z"), ticket("LJA-5", "demo", "blocked", "2026-01-01T00:00:01Z")];
  S.watch = {};
  sandbox.checkNeedsNotice(sandbox.needs(), false);
  assert.deepEqual(notices, []);

  S.watch = { demo: { bugs: [bug("bug-1", "2026-01-01T00:00:02Z")] } };
  sandbox.checkNeedsNotice(sandbox.needs(), true);
  assert.deepEqual(notices, []);

  S.tickets.push(ticket("LJA-9", "demo", "blocked", "2026-01-01T00:00:03Z"));
  sandbox.checkNeedsNotice(sandbox.needs(), false);
  assert.equal(notices.length, 1);
  assert.deepEqual(keysOf(notices[0]), ["demo/LJA-9"]);
});

test("no notice when monitoring loads before tickets, on first load", async () => {
  const { sandbox, notices, S } = loadPage();
  await settle();

  S.loaded = true;
  S.apps = [{ name: "demo" }];
  S.tickets = [];
  S.watch = { demo: { bugs: [bug("bug-1", "2026-01-01T00:00:02Z")] } };
  sandbox.checkNeedsNotice(sandbox.needs(), true);
  assert.deepEqual(notices, []);

  S.tickets = [ticket("LJA-2", "demo", "review", "2026-01-01T00:00:00Z"), ticket("LJA-5", "demo", "blocked", "2026-01-01T00:00:01Z")];
  sandbox.checkNeedsNotice(sandbox.needs(), false);
  assert.deepEqual(notices, [], "tickets already waiting before the page loaded must not be announced");

  S.tickets.push(ticket("LJA-9", "demo", "blocked", "2026-01-01T00:00:03Z"));
  sandbox.checkNeedsNotice(sandbox.needs(), false);
  assert.equal(notices.length, 1);
  assert.deepEqual(keysOf(notices[0]), ["demo/LJA-9"]);
});

test("no notice when the first ticket answer is genuinely empty", async () => {
  const { sandbox, notices, S } = loadPage();
  await settle();

  S.loaded = true;
  S.apps = [{ name: "demo" }];
  S.tickets = [];
  S.watch = {};
  sandbox.checkNeedsNotice(sandbox.needs(), false);
  assert.deepEqual(notices, []);

  S.watch = { demo: { bugs: [bug("bug-1", "2026-01-01T00:00:02Z")] } };
  sandbox.checkNeedsNotice(sandbox.needs(), true);
  assert.deepEqual(notices, []);

  S.tickets = [ticket("LJA-9", "demo", "blocked", "2026-01-01T00:00:03Z")];
  sandbox.checkNeedsNotice(sandbox.needs(), false);
  assert.equal(notices.length, 1);
  assert.deepEqual(keysOf(notices[0]), ["demo/LJA-9"]);
});

test("going from one project's page to Home announces nothing that was already waiting elsewhere", async () => {
  const { sandbox, notices, S } = loadPage();
  await settle();
  const answers = { "/api/overview": [{ name: "one", now: [], release: {} }, { name: "two", now: [], release: {} }], "/api/workforce": { roles: [] }, "/api/machines": [], "/api/apps/one/tickets": [], "/api/apps/two/tickets": [ticket("TWO-1", "two", "blocked", "2026-01-01T00:00:00Z")] };
  sandbox.call = async (path) => answers[path] ?? { bugs: [], uptime: { state: "unset" } };
  sandbox.renderAll = () => {};
  const round = async (app) => {
    S.app = app;
    await sandbox.refresh();
    await new Promise(setImmediate);
  };
  await round("one");
  await round("one");
  await round("");
  assert.deepEqual(notices, []);
});

test("a premature empty call before the first answer does not swallow the real baseline", async () => {
  const { sandbox, notices, S } = loadPage();
  await settle();

  assert.equal(S.loaded, false, "mirrors the real page: S.loaded is still false at this point");
  sandbox.checkNeedsNotice(sandbox.needs(), undefined);
  assert.deepEqual(notices, []);

  S.loaded = true;
  S.apps = [{ name: "demo" }];
  S.tickets = [ticket("LJA-2", "demo", "review", "2026-01-01T00:00:00Z"), ticket("LJA-5", "demo", "blocked", "2026-01-01T00:00:01Z")];
  S.watch = {};
  sandbox.checkNeedsNotice(sandbox.needs(), undefined);
  assert.deepEqual(notices, [], "no notice for tickets already waiting when the page loaded");

  S.watch = { demo: { bugs: [bug("bug-1", "2026-01-01T00:00:02Z")] } };
  sandbox.checkNeedsNotice(sandbox.needs(), true);
  assert.deepEqual(notices, [], "no notice for the error that was already waiting either");
});

test("something that stops needing you and later needs you again is announced again", async () => {
  const { sandbox, notices, S } = loadPage();
  await settle();

  S.loaded = true;
  S.apps = [{ name: "demo" }];
  S.tickets = [ticket("LJA-5", "demo", "blocked", "2026-01-01T00:00:01Z")];
  S.watch = {};
  sandbox.checkNeedsNotice(sandbox.needs(), false);
  S.watch = {};
  sandbox.checkNeedsNotice(sandbox.needs(), true);
  assert.deepEqual(notices, []);

  S.tickets[0].status = "merged";
  sandbox.checkNeedsNotice(sandbox.needs(), false);
  assert.deepEqual(notices, [], "going away is not announced");

  S.tickets[0].status = "blocked";
  S.tickets[0].updatedAt = "2026-01-01T00:00:05Z";
  sandbox.checkNeedsNotice(sandbox.needs(), false);
  assert.equal(notices.length, 1);
  assert.deepEqual(keysOf(notices[0]), ["demo/LJA-5"]);
});
