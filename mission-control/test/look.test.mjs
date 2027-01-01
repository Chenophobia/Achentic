import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { loadPage } from "./support/dom.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../public/index.html");
const script = read("../public/page.js");
const style = read("../public/page.css");
const spent = { usd: 0, runs: 0 };
const APP = { name: "demo", title: "Demo", now: [], days: [], today: spent, week: spent, total: spent, release: { waiting: [] } };

function at(hash, state = {}) {
  const page = loadPage({ hash });
  Object.assign(page.S, { loaded: true, apps: [APP], tickets: [], ...state });
  page.sandbox.renderAll();
  return { ...page, html: (selector) => page.sandbox.document.querySelector(selector).innerHTML };
}

test("the menu has Home, Queue, Projects and Settings, and no entry for a page that is not built", () => {
  const page = at("#/");
  assert.deepEqual([...page.sandbox.navHtml().matchAll(/>([^<>]+)<\/a>/g)].map((found) => found[1]), ["Home", "Queue", "Projects", "Settings"]);
  assert.match(html, /<nav id="nav"[^>]*class="fixed inset-x-0 bottom-0 [^"]*sm:static/, "at the bottom on a phone, at the top from a tablet up");
});

test("Home shows what needs the owner and what is being built, and says when nothing needs them", () => {
  const page = at("#/", { tickets: [{ app: "demo", id: "A-1", title: "Waiting one", status: "queued", phase: 0 }] });
  assert.equal(page.html("#main").match(/<h2\b/g).length, 1);
  assert.match(page.html("#htitle"), />Nothing needs you</);
  assert.equal(page.html("#nyl"), "");
  assert.match(page.html("#now"), /Nothing is being built\./);
  assert.doesNotMatch(page.html("#now"), /Waiting one/);
});

test("a warning stands on Home in one line each, only while it is true", () => {
  const page = at("#/", { wf: { roles: [], disk: "Only 3 GB free", ask: "GitHub cannot be reached" } });
  assert.match(page.html("#warn"), /Only 3 GB free[^]*GitHub cannot be reached/);
  page.S.wf = { roles: [] };
  page.sandbox.renderAll();
  assert.equal(page.html("#warn"), "");
  page.S.tickets = [{ app: "demo", id: "A-1", title: "Twice", status: "queued", phase: 0, twice: [8], pr: { number: 7 } }];
  page.sandbox.renderAll();
  assert.match(page.html("#nyl"), /Number filed twice[^]*#8/);
});

test("Settings holds the agent limits and the state of the machine", () => {
  const page = at("#/settings", { wf: { roles: [], total: 0, free: 42, history: [] } });
  for (const title of ["Agent limits", "Agents at work", "This machine"]) assert.ok(page.html("#main").includes(title), title);
  assert.doesNotMatch(page.html("#main"), /other machine/i);
  assert.match(page.html("#machine"), /42 GB free/);
});

test("Settings says in words whether the Claude plan has room and when it starts again", () => {
  const page = at("#/settings");
  assert.match(page.html("#plan"), /No run is held by the plan's limit\./);
  page.S.apps = [{ ...APP, run: { state: "waiting", reason: "account limit", until: "2027-01-01T05:00:00Z" } }];
  page.sandbox.renderAll();
  assert.match(page.html("#plan"), /No room for more work\. It starts again [^<]*\d:00/);
  assert.doesNotMatch(page.html("#plan"), /%/);
  page.S.loaded = false;
  page.S.apps = [];
  page.sandbox.renderAll();
  assert.match(page.html("#plan"), /Loading…/);
});

test("two hundred tickets are all listed and the search narrows them", () => {
  const tickets = Array.from({ length: 200 }, (_, n) => ({ app: "demo", id: `A-${n}`, title: `Ticket ${n}`, status: "merged", phase: 5 }));
  const page = at("#/tickets", { tickets });
  assert.equal(page.html("#found").match(/data-open=/g).length, 200);
  page.S.find = "Ticket 199";
  page.sandbox.renderAll();
  assert.equal(page.html("#found").match(/data-open=/g).length, 1);
});

test("a server that does not answer is said on the page", async () => {
  const page = at("#/");
  await new Promise(setImmediate);
  await page.sandbox.refresh();
  assert.match(page.html("#warn"), /Mission control is not answering/);
});

test("the long parts of an open ticket are folded, and a fold that was opened stays open over a refresh", () => {
  const page = at("#/");
  const ticket = { id: "A-1", title: "Thing", status: "review", phase: 4, needsDecision: false, phases: { Plan: { text: "plan" }, Build: { runs: [], note: "", changed: [] } }, timeline: [{ at: "2026-01-01T00:00:00Z", text: "started" }] };
  page.S.sel = "demo/A-1";
  page.S.detail = { key: page.S.sel, app: "demo", ticket };
  page.sandbox.renderDetail();
  const folds = page.html("#dfolds");
  for (const name of ["Plan", "Build", "Every step, in order", "Details"]) assert.ok(folds.includes(name), name);
  assert.doesNotMatch(folds, /<details[^>]* open/);
  page.S.det["demo/A-1|steps"] = true;
  page.sandbox.renderDetail();
  assert.match(page.html("#dfolds"), /data-d="demo\/A-1\|steps" open/);
  assert.match(page.html("#dstep"), /aria-current="step"[^]*Checking/);
});

test("the queue lists what can start now first, and never a ticket above the one it waits for", () => {
  const ticket = (number, ...waitsFor) => ({ app: "demo", id: `A-${number}`, number, title: `Ticket ${number}`, status: "queued", phase: 0, waitsFor });
  const tickets = [ticket(7), ticket(10), ticket(11, "A-7", "A-10"), ticket(14), ticket(40, "A-42"), ticket(41, "A-40"), ticket(42)];
  const page = at("#/queue", { tickets });
  assert.deepEqual([...page.html("#qlist").matchAll(/data-open="demo\/A-(\d+)"/g)].map((found) => Number(found[1])), [7, 10, 14, 42, 11, 40, 41]);
});

test("nothing of the mine theme is served or described", () => {
  const theme = /chamber|galler|crystal|gold bar|bars? of gold|\brails?\b|role shapes?|\bmine\b|\bgems?\b|\bcarts?\b/i;
  for (const [name, text] of [["index.html", html], ["page.js", script], ["page.css", style], ["README.md", read("../README.md")], ["docs/08-phases.md", read("../../docs/08-phases.md")]]) assert.doesNotMatch(text, theme, name);
});

test("text meets 4.5 to 1 in light and in dark, also on a hovered row", () => {
  const lightness = (name) => (name === "white" ? 1 : Number(new RegExp(`--color-${name}:oklch\\(([0-9.]+)%`).exec(style)[1]) / 100);
  const tokens = Object.fromEntries([...read("../styles/page.src.css").matchAll(/--color-(\w+):light-dark\(var\(--color-([\w-]+)\),var\(--color-([\w-]+)\)\)/g)].map(([, token, light, dark]) => [token, [light, dark]]));
  const ratio = (a, b) => {
    const [high, low] = [lightness(a) ** 3, lightness(b) ** 3].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };
  for (const side of [0, 1]) for (const text of ["ink", "soft"]) for (const ground of ["page", "hover"]) assert.ok(ratio(tokens[text][side], tokens[ground][side]) >= 4.5, `${text} on ${ground}, ${side ? "dark" : "light"}`);
});

test("every class the page writes has a rule in the built stylesheet, so a stale build fails", () => {
  const { C } = loadPage();
  const hooks = new Set(["toast", "bad", "steps", "checklist", "agent", "pass", "fail", "na", "missing"]);
  const written = [`${html}\n${script}`].flatMap((source) => [...source.matchAll(/class="((?:\$\{[^{}]*\}|[^"$])*)"/g)].map((found) => found[1]));
  for (const value of written) for (const [, inside] of value.matchAll(/\$\{([^{}]*)\}/g)) assert.match(inside, /\bC\.|^(kind|colour|esc\(line\.state\))$/, `a class must come from the list C, not ${inside}`);
  const names = new Set([...written.map((value) => value.replace(/\$\{[^{}]*\}/g, " ")), ...Object.values(C)].flatMap((value) => value.split(/\s+/)).filter(Boolean));
  const rules = style.replaceAll("\\2c ", ",").replaceAll("\\", "");
  const styled = (name) => [...rules.matchAll(new RegExp(`\\.${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`, "g"))].length > 0;
  assert.ok(names.size > 100, `only ${names.size} classes found`);
  assert.deepEqual([...names].filter((name) => !hooks.has(name) && !styled(name)), []);
});
