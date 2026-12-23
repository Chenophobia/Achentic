import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage } from "./support/dom.mjs";

function waitBox() {
  let html = "";
  return {
    get innerHTML() { return html; },
    set innerHTML(value) { html = value; },
  };
}

function respond(status, body) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

function harness({ now = () => 0 } = {}) {
  const { sandbox } = loadPage({ now });
  const box = waitBox();
  const original = sandbox.document.querySelector;
  sandbox.document.querySelector = (sel) => (sel === "#pwait" ? box : original(sel));
  let replacedTo;
  sandbox.location.replace = (url) => { replacedTo = url; };
  let tick;
  sandbox.setInterval = (fn) => { tick = fn; return 1; };
  sandbox.clearInterval = () => { tick = undefined; };
  return { sandbox, box, replacedTo: () => replacedTo, nextTick: () => tick() };
}

const flush = async () => { await new Promise((resolve) => setTimeout(resolve, 0)); await new Promise((resolve) => setTimeout(resolve, 0)); };

test("a preview already answering for this ticket at the right commit goes straight to its address, no second start", async () => {
  const h = harness();
  let posts = 0;
  h.sandbox.fetch = async (path, opts) => {
    if (opts?.method === "POST") posts += 1;
    return respond(200, { preview: { configured: true, showing: "NOT-1", current: true, answering: true, url: "https://preview.example" } });
  };
  h.sandbox.previewWait("notes/NOT-1");
  await flush();
  assert.equal(h.replacedTo(), "https://preview.example");
  assert.equal(posts, 0, "an already-answering preview at the right commit is never started again");
});

test("a preview already answering for this ticket at a stale commit is started again, not shown as is", async () => {
  const h = harness();
  let posts = 0;
  h.sandbox.fetch = async (path, opts) => {
    if (opts?.method === "POST") posts += 1;
    return respond(200, { preview: { configured: true, showing: "NOT-1", current: false, commit: "old123", answering: true, url: "https://preview.example" } });
  };
  h.sandbox.previewWait("notes/NOT-1");
  await flush();
  assert.equal(h.replacedTo(), undefined, "a stale commit is never shown as if it were current");
  assert.equal(posts, 1, "a preview at the wrong commit is started again, once");
});

test("a ticket with no preview says so and never ends on a blank page", async () => {
  const h = harness();
  h.sandbox.fetch = async () => respond(200, { preview: undefined });
  h.sandbox.previewWait("notes/NOT-9");
  await flush();
  assert.match(h.box.innerHTML, /<h1>Preview of NOT-9<\/h1>/);
  assert.match(h.box.innerHTML, /This ticket has no preview\./);
});

test("starting that fails says so, with no blank page", async () => {
  const h = harness();
  h.sandbox.fetch = async (path, opts) => {
    if (opts?.method === "POST") return respond(400, { error: "No preview is set up for this project." });
    return respond(200, { preview: { configured: true, showing: undefined, answering: false } });
  };
  h.sandbox.previewWait("notes/NOT-1");
  await flush();
  assert.match(h.box.innerHTML, /The preview did not start: No preview is set up for this project\./);
});

test("starting that takes longer than ten minutes says so and keeps the log tail, never blank", async () => {
  let clock = 0;
  const h = harness({ now: () => clock });
  h.sandbox.fetch = async () => respond(200, { preview: { configured: true, showing: "NOT-1", current: true, answering: false, commit: "abc123", log: "building...\nstill going" } });
  h.sandbox.previewWait("notes/NOT-1");
  await flush();
  assert.match(h.box.innerHTML, /Building can take a few minutes/, "starts out waiting, not blank");
  clock = 600001;
  await h.nextTick();
  await flush();
  assert.match(h.box.innerHTML, /longer than ten minutes/);
  assert.match(h.box.innerHTML, /still going/, "keeps the log tail");
});

test("starting another ticket's preview replaces this one, and the waiting tab says which ticket replaced it", async () => {
  const h = harness();
  h.sandbox.fetch = async () => respond(200, { preview: { configured: true, showing: "NOT-1", current: true, answering: false, log: "building" } });
  h.sandbox.previewWait("notes/NOT-1");
  await flush();
  assert.match(h.box.innerHTML, /Building can take a few minutes/);
  h.sandbox.fetch = async () => respond(200, { preview: { configured: true, showing: "NOT-3", answering: false, log: "building NOT-3" } });
  await h.nextTick();
  await flush();
  assert.match(h.box.innerHTML, /Replaced by NOT-3/);
  assert.match(h.box.innerHTML, /Start it again to see this change\./);
});
