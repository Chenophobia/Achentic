import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { test } from "node:test";

const here = fileURLToPath(new URL(".", import.meta.url));
const pageSource = readFileSync(join(here, "..", "public", "index.html"), "utf8");
const inlineScript = pageSource.match(/<script>\n([\s\S]*)<\/script>/)[1];

function autoMock() {
  const handler = {
    get(target, prop) {
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => autoMock();
      if (prop === Symbol.toPrimitive) return () => 0;
      return (...args) => autoMock();
    },
    set() { return true; },
  };
  return new Proxy({}, handler);
}

function fakeNode() {
  const classes = new Set();
  const node = {
    parent: null,
    children: [],
    dataset: {},
    className: "",
    get firstChild() { return node.children[0] ?? null; },
    get nextSibling() {
      if (!node.parent) return null;
      const at = node.parent.children.indexOf(node);
      return node.parent.children[at + 1] ?? null;
    },
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      contains: (name) => classes.has(name),
    },
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    getContext: () => autoMock(),
    querySelector: () => fakeNode(),
    querySelectorAll: () => [],
    closest: () => null,
    appendChild(child) { child.parent = node; node.children.push(child); return child; },
    insertBefore(child, ref) {
      if (child.parent) child.parent.children = child.parent.children.filter((one) => one !== child);
      const at = ref ? node.children.indexOf(ref) : node.children.length;
      node.children.splice(at < 0 ? node.children.length : at, 0, child);
      child.parent = node;
      return child;
    },
    remove() { if (node.parent) node.parent.children = node.parent.children.filter((one) => one !== node); },
    focus() {},
    offsetWidth: 0,
    offsetHeight: 0,
    clientWidth: 0,
    clientHeight: 0,
    get innerHTML() { return node._html ?? ""; },
    set innerHTML(value) { node._html = value; node.children = []; },
    get textContent() { return node._text ?? ""; },
    set textContent(value) { node._text = value; },
    style: autoMock(),
  };
  return node;
}

function loadPage() {
  const notices = [];
  const sandbox = {
    document: {
      body: fakeNode(),
      documentElement: fakeNode(),
      activeElement: null,
      hidden: false,
      createElement: () => fakeNode(),
      querySelector: () => fakeNode(),
      addEventListener() {},
    },
    window: { addEventListener() {}, devicePixelRatio: 1 },
    location: { hash: "" },
    matchMedia: () => ({ matches: false }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    fetch: () => Promise.reject(new Error("no network in test")),
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval() {},
    requestAnimationFrame: () => 0,
    performance: { now: () => 0 },
    console,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${inlineScript}\nglobalThis.__S = S;`, sandbox);
  sandbox.showNeedsNotice = (fresh) => notices.push(fresh);
  return { sandbox, notices, S: sandbox.__S };
}

function ticket(id, app, status, updatedAt) {
  return { id, app, status, updatedAt };
}

function bug(id, firstSeen) {
  return { id, source: "errors", status: "unresolved", tickets: [], firstSeen, lastSeen: firstSeen, title: `Error ${id}` };
}

async function settle() {
  await Promise.resolve();
  await Promise.resolve();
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

test("the page's own renderRail-style premature empty call does not swallow the real baseline", async () => {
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
