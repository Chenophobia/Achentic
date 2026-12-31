import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = fileURLToPath(new URL(".", import.meta.url));
const script = readFileSync(join(here, "..", "..", "public", "page.js"), "utf8");

function fakeNode() {
  const classes = new Set();
  const listeners = [];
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
    addEventListener: (type, run, options) => listeners.push({ type, run, once: options?.once }),
    dispatch(type, details) {
      const event = { type, target: node, preventDefault() {}, stopPropagation() {}, ...details };
      for (const listener of listeners.filter((one) => one.type === type)) {
        if (listener.once) listeners.splice(listeners.indexOf(listener), 1);
        listener.run(event);
      }
    },
    removeEventListener() {},
    setAttribute() {},
    getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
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
    open: false,
    showModal() { node.open = true; },
    close() { node.open = false; },
    offsetWidth: 0,
    offsetHeight: 0,
    clientWidth: 0,
    clientHeight: 0,
    get innerHTML() { return node._html ?? ""; },
    set innerHTML(value) { node._html = value; node.children = []; },
    get textContent() { return node._text ?? ""; },
    set textContent(value) { node._text = value; },
    style: {},
  };
  return node;
}

function fakeDate(now) {
  return class extends Date {
    static now() { return now(); }
  };
}

function fakeStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  };
}

function fakeHistory(hash, onMove) {
  const entry = (state, url) => ({ state, hash: url.startsWith("#") ? url.slice(1) : "" });
  const all = [entry(null, hash)];
  let at = 0;
  const move = (to) => {
    if (to < 0 || to >= all.length) return;
    at = to;
    onMove();
  };
  return {
    get entries() { return all.slice(0, at + 1); },
    get currentHash() { return all[at].hash; },
    get state() { return all[at].state; },
    pushState: (state, title, url) => { all.splice(++at, Infinity, entry(state, url)); },
    replaceState: (state, title, url) => { all[at] = entry(state, url); },
    back: () => move(at - 1),
    forward: () => move(at + 1),
  };
}

export function loadPage({ hash = "", search = "", now = () => Date.now() } = {}) {
  const reloads = [];
  const nodes = {};
  const view = fakeNode();
  const history = fakeHistory(hash, () => view.dispatch("popstate"));
  const location = {
    get hash() { return history.currentHash && `#${history.currentHash}`; },
    pathname: "/",
    search,
    replace() {},
    reload: () => reloads.push(Date.now()),
  };
  const sandbox = {
    document: {
      body: fakeNode(),
      documentElement: fakeNode(),
      activeElement: null,
      hidden: false,
      createElement: () => fakeNode(),
      querySelector: (selector) => (nodes[selector] ??= fakeNode()),
      addEventListener() {},
    },
    window: { addEventListener: view.addEventListener },
    location,
    history,
    sessionStorage: fakeStorage(),
    matchMedia: () => ({ matches: false }),
    fetch: () => Promise.reject(new Error("no network in test")),
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval() {},
    requestAnimationFrame: () => 0,
    performance: { now: () => 0 },
    Date: fakeDate(now),
    console,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${script}\nglobalThis.__S = S;\nglobalThis.__C = C;`, sandbox);
  return { sandbox, S: sandbox.__S, C: sandbox.__C, reloads, history };
}

export async function settle() {
  await Promise.resolve();
  await Promise.resolve();
}
