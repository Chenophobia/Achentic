import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage, settle } from "./support/dom.mjs";

test("a project named in the address is still chosen once the project list answers, even though it loads after the first render", async () => {
  const { sandbox, S } = loadPage({ hash: "#learn-japanese" });
  assert.equal(S.app, "learn-japanese", "the address is read before anything about projects is known");
  await settle();
  assert.equal(S.app, "learn-japanese", "a failed first fetch must not forget the choice");

  S.loaded = true;
  S.apps = [{ name: "learn-japanese", now: [] }, { name: "achentic-tools", now: [] }];
  sandbox.renderTabs();
  assert.equal(S.app, "learn-japanese", "the real list includes it, so it stays chosen");
});

test("a project missing from the real list falls back to All only once the list has actually answered", async () => {
  const { sandbox, S } = loadPage({ hash: "#ghost-project" });
  assert.equal(S.app, "ghost-project");
  await settle();
  assert.equal(S.app, "ghost-project", "still chosen before any project list has arrived");

  S.loaded = true;
  S.apps = [{ name: "learn-japanese", now: [] }];
  sandbox.renderTabs();
  assert.equal(S.app, "", "the list arrived and does not have it, so it falls back to All");
});

test("opening a ticket writes a single well-formed hash, so a reload recovers the same project", async () => {
  const { sandbox, S, history } = loadPage({ hash: "#learn-japanese" });
  S.apps = [{ name: "learn-japanese", now: [], total: { usd: 0 }, today: { usd: 0, runs: 0 }, week: { usd: 0, runs: 0 }, days: [] }];
  S.tickets = [{ app: "learn-japanese", id: "LJA-2", number: 2 }];
  sandbox.openDetail("learn-japanese/LJA-2");
  assert.equal(history.currentHash, "learn-japanese/LJA-2", "no doubled # from wrapping hashFor's own leading #");
  await settle();

  const reloaded = loadPage({ hash: `#${history.currentHash}` });
  reloaded.S.apps = [{ name: "learn-japanese", now: [], total: { usd: 0 }, today: { usd: 0, runs: 0 }, week: { usd: 0, runs: 0 }, days: [] }];
  reloaded.S.loaded = true;
  reloaded.sandbox.renderTabs();
  assert.equal(reloaded.S.app, "learn-japanese", "a corrupted hash would have made renderTabs() fall back to All");
  await settle();
});

test("an address naming no project stays on All throughout", async () => {
  const { sandbox, S } = loadPage({ hash: "" });
  assert.equal(S.app, "");
  await settle();
  S.loaded = true;
  S.apps = [{ name: "learn-japanese", now: [] }];
  sandbox.renderTabs();
  assert.equal(S.app, "");
});
