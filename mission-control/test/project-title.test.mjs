import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage } from "./support/dom.mjs";

function app(name, title, extra = {}) {
  return { release: { waiting: [] }, name, title, now: [], days: [], today: { usd: 0, runs: 0 }, week: { usd: 0, runs: 0 }, total: { usd: 0, runs: 0 }, ...extra };
}

test("a ticket card shows the project's title, but its key still carries the folder's name", () => {
  const { sandbox, S } = loadPage();
  S.apps = [app("learn-japanese", "Learn-Japanese-Anki"), app("notes", "notes")];
  const t = { app: "learn-japanese", id: "LJA-1", title: "Kana drill", status: "queued", phase: 0 };
  const card = sandbox.cardItem(t, null);
  assert.match(card.html, /Learn-Japanese-Anki/);
  assert.doesNotMatch(card.html, />learn-japanese</);
  assert.equal(card.k, "learn-japanese/LJA-1", "the sync key the page diffs against is still the folder's name");
});

test("an overview card shows the project's title but keeps the folder's name as its data-app address", () => {
  const { sandbox } = loadPage();
  const html = sandbox.overviewCard(app("learn-japanese", "Learn-Japanese-Anki"));
  assert.match(html, /<button class="ovname" data-app="learn-japanese">Learn-Japanese-Anki<\/button>/);
});

test("the tabs show each project's title while the address they write for it is still the folder's name", () => {
  const { sandbox, S } = loadPage();
  S.loaded = true;
  S.apps = [app("learn-japanese", "Learn-Japanese-Anki"), app("notes", "notes")];
  const captured = {};
  const base = sandbox.document.querySelector;
  sandbox.document.querySelector = (selector) => (selector === "#tabsin" ? (captured.node ??= {}) : base(selector));
  sandbox.renderTabs();
  assert.match(captured.node.innerHTML, /Learn-Japanese-Anki/);
  assert.match(captured.node.innerHTML, /data-app="learn-japanese"/);
  assert.doesNotMatch(captured.node.innerHTML, /data-app="Learn-Japanese-Anki"/);
});

test("a project missing from the known list is shown by its folder's name", () => {
  const { sandbox, S } = loadPage();
  S.apps = [app("learn-japanese", "Learn-Japanese-Anki"), app("quiet", "quiet")];
  const t = { app: "quiet", id: "Q-1", title: "Something", status: "queued", phase: 0 };
  const card = sandbox.cardItem(t, null);
  assert.match(card.html, />quiet</, "a project whose title equals its folder's name shows that name");
});
