import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage, settle } from "./support/dom.mjs";

const spent = { usd: 0, runs: 0 };
const project = (name) => ({ name, now: [], release: { waiting: [] }, days: [], today: spent, week: spent, total: spent });

test("a project named in the address is still chosen once the project list answers, even though it loads after the first render", async () => {
  const { sandbox, S } = loadPage({ hash: "#learn-japanese/queue" });
  assert.equal(S.app, "learn-japanese", "the address is read before anything about projects is known");
  await settle();
  assert.equal(S.app, "learn-japanese", "a failed first fetch must not forget the choice");

  S.loaded = true;
  S.apps = [project("learn-japanese"), project("achentic-tools")];
  sandbox.renderAll();
  assert.equal(S.app, "learn-japanese", "the real list includes it, so it stays chosen");
});

test("a project missing from the real list falls back to All only once the list has actually answered", async () => {
  const { sandbox, S } = loadPage({ hash: "#ghost-project/queue" });
  assert.equal(S.app, "ghost-project");
  await settle();
  assert.equal(S.app, "ghost-project", "still chosen before any project list has arrived");

  S.loaded = true;
  S.apps = [project("learn-japanese")];
  sandbox.renderAll();
  assert.equal(S.app, "", "the list arrived and does not have it, so it falls back to All");
});

test("opening a ticket writes a single well-formed hash, so a reload recovers the same project", async () => {
  const { sandbox, S, history } = loadPage({ hash: "#learn-japanese" });
  S.apps = [project("learn-japanese")];
  S.tickets = [{ app: "learn-japanese", id: "LJA-2", number: 2 }];
  sandbox.openDetail("learn-japanese/LJA-2");
  assert.equal(history.currentHash, "learn-japanese/LJA-2", "no doubled # from wrapping hashFor's own leading #");
  await settle();

  const reloaded = loadPage({ hash: `#${history.currentHash}` });
  reloaded.S.apps = [project("learn-japanese")];
  reloaded.S.loaded = true;
  reloaded.sandbox.renderAll();
  assert.equal(reloaded.S.sel, "learn-japanese/LJA-2", "a corrupted address would not name the same project's ticket");
  await settle();
});

test("an address naming no project stays on All throughout", async () => {
  const { sandbox, S } = loadPage({ hash: "" });
  assert.equal(S.app, "");
  await settle();
  S.loaded = true;
  S.apps = [project("learn-japanese")];
  sandbox.renderAll();
  assert.equal(S.app, "");
});

test("a project page for a project that does not exist gives way to the list of projects", async () => {
  const { sandbox, S } = loadPage({ hash: "#ghost-project" });
  await settle();
  S.loaded = true;
  S.apps = [project("learn-japanese")];
  sandbox.renderAll();
  assert.deepEqual([S.view, S.app], ["projects", ""]);
});
