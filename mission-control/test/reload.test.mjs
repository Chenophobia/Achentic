import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage as loadDom } from "./support/dom.mjs";

function loadPage(now) {
  const { sandbox, S, reloads } = loadDom(now ? { now } : {});
  const nodes = {};
  const base = sandbox.document.querySelector;
  sandbox.document.querySelector = (selector) => (nodes[selector] ??= base(selector));
  return { sandbox, S, reloads, dnote: () => sandbox.document.querySelector("#dnote"), bar: () => sandbox.document.querySelector("#updatebar") };
}

const build = (hash) => ({ hash, startedAt: "2026-12-20T00:00:00.000Z" });

test("the first build answer becomes the page's own baseline, with no reload", () => {
  const { sandbox, S, reloads } = loadPage();
  sandbox.applyBuild(build("aaa"));
  assert.deepEqual(S.build, build("aaa"));
  assert.equal(S.staleBuild, null);
  assert.equal(reloads.length, 0);
});

test("a later answer with the same hash changes nothing and turns the bar off", () => {
  const { sandbox, S, reloads, bar } = loadPage();
  sandbox.applyBuild(build("aaa"));
  bar().classList.add("on");
  sandbox.applyBuild(build("aaa"));
  assert.equal(S.staleBuild, null);
  assert.equal(bar().classList.contains("on"), false);
  assert.equal(reloads.length, 0);
});

test("a changed hash reloads at once when nothing holds it back", () => {
  const { sandbox, S, reloads } = loadPage();
  sandbox.applyBuild(build("aaa"));
  sandbox.applyBuild(build("bbb"));
  assert.equal(reloads.length, 1);
  assert.equal(S.staleBuild.hash, "bbb");
  assert.equal(JSON.parse(sandbox.sessionStorage.getItem("mcReopen")).app, S.app);
});

test("a note field holding unsent text shows the bar and blocks the reload until it is cleared", () => {
  const { sandbox, S, reloads, dnote, bar } = loadPage();
  sandbox.applyBuild(build("aaa"));
  dnote().value = "not sent yet";
  sandbox.applyBuild(build("bbb"));
  assert.equal(reloads.length, 0, "the note field holds unsent text, so no reload yet");
  assert.equal(bar().classList.contains("on"), true);

  dnote().value = "";
  sandbox.applyBuild(S.staleBuild);
  assert.equal(reloads.length, 1, "clearing the note lets the already-seen new build through");
});

test("a confirmation in progress blocks the reload the same way, and it is retried once the confirmation closes", () => {
  const { sandbox, S, reloads, bar } = loadPage();
  sandbox.applyBuild(build("aaa"));
  S.confirming = true;
  sandbox.applyBuild(build("bbb"));
  assert.equal(reloads.length, 0);
  assert.equal(bar().classList.contains("on"), true);

  let sawConfirming;
  sandbox.window.confirm = () => {
    sawConfirming = S.confirming;
    return true;
  };
  S.confirming = false;
  const ok = sandbox.confirmGuarded("Sure?");
  assert.equal(ok, true);
  assert.equal(sawConfirming, true, "the flag is set while window.confirm is actually open");
  assert.equal(S.confirming, false, "the flag clears once confirm returns");
  assert.equal(reloads.length, 1, "the pending build is retried as soon as the confirmation closes");
});

test("the reload never fires more than once a minute, even if the note is clear", () => {
  let clock = 1_000_000;
  const { sandbox, reloads } = loadPage(() => clock);
  sandbox.applyBuild(build("aaa"));
  sandbox.applyBuild(build("bbb"));
  assert.equal(reloads.length, 1);

  clock += 5000;
  sandbox.applyBuild(build("ccc"));
  assert.equal(reloads.length, 1, "a second change within the same minute does not reload again");

  clock += 61_000;
  sandbox.applyBuild(build("ddd"));
  assert.equal(reloads.length, 2, "once a minute has passed, a newer build reloads again");
});
