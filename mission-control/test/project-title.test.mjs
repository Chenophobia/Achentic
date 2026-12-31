import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage } from "./support/dom.mjs";

function app(name, title, extra = {}) {
  return { release: { waiting: [] }, name, title, now: [], days: [], today: { usd: 0, runs: 0 }, week: { usd: 0, runs: 0 }, total: { usd: 0, runs: 0 }, ...extra };
}

test("a waiting row shows the project's title, but its address still carries the folder's name", () => {
  const { sandbox, S } = loadPage();
  S.apps = [app("learn-japanese", "Learn-Japanese-Anki"), app("notes", "notes")];
  const html = sandbox.queueRow({ app: "learn-japanese", id: "LJA-1", title: "Kana drill", status: "queued", phase: 0 });
  assert.match(html, /Learn-Japanese-Anki/);
  assert.doesNotMatch(html, />learn-japanese</);
  assert.match(html, /data-open="learn-japanese\/LJA-1"/);
});

test("a project's row shows its title but leads to the folder's name", () => {
  const { sandbox, S } = loadPage();
  S.loaded = true;
  S.apps = [app("learn-japanese", "Learn-Japanese-Anki")];
  assert.match(sandbox.projectsHtml(), /href="#learn-japanese"[^]*>Learn-Japanese-Anki</);
});

test("the queue's tabs show each project's title while the address they write for it is still the folder's name", () => {
  const { sandbox, S } = loadPage();
  S.apps = [app("learn-japanese", "Learn-Japanese-Anki"), app("notes", "notes")];
  const html = sandbox.projectTabs("queue");
  assert.match(html, />Learn-Japanese-Anki</);
  assert.match(html, /href="#learn-japanese\/queue"/);
  assert.doesNotMatch(html, /Learn-Japanese-Anki\/queue/);
});

test("a project missing from the known list is shown by its folder's name", () => {
  const { sandbox, S } = loadPage();
  S.apps = [app("learn-japanese", "Learn-Japanese-Anki"), app("quiet", "quiet")];
  const html = sandbox.queueRow({ app: "quiet", id: "Q-1", title: "Something", status: "queued", phase: 0 });
  assert.match(html, /· quiet ·/, "a project whose title equals its folder's name shows that name");
});
