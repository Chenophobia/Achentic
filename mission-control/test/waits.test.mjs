import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { listApps, ticket, tickets } from "../lib/data.mjs";
import { waitKey } from "../../orchestrator/lib/waits.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";
import { loadPage } from "./support/dom.mjs";

function project(ready, { answers = {}, states = {}, inbox = {} } = {}) {
  const root = tempDir("mc-waits-");
  const repo = join(root, "work/notes");
  const dir = join(root, "home/notes");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  mkdirSync(join(dir, "inbox"), { recursive: true });
  for (const [id, text] of Object.entries(ready)) writeFileSync(join(repo, `tickets/ready/${id}.md`), text);
  for (const [name, text] of Object.entries(inbox)) writeFileSync(join(dir, "inbox", `${name}.md`), text);
  writeFileSync(join(dir, "repo"), repo);
  writeFileSync(join(dir, "waits.json"), JSON.stringify(answers));
  writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: states, days: {} }));
  const [app] = listApps(join(root, "home"));
  return { app, claudeHome: join(root, "claude"), find: (id) => tickets(app).find((item) => item.id === id) };
}

const EXPORT = "# Export\n";
const MAIL = "# Mail\n\nDepends on: NOT-1\nNeeds from NOT-1: the exported file.\nNot waiting for NOT-9: two separate screens.\n";

test("a waiting ticket carries what it needs from each ticket and what the check found, and only while the text is the one that was checked", async () => {
  const answers = { "NOT-2>NOT-1": { key: waitKey(MAIL, EXPORT, "the exported file."), answer: "part", part: "its name", reason: "The name is enough." } };
  const { app, claudeHome, find } = project({ "NOT-1": EXPORT, "NOT-2": MAIL }, { answers });
  assert.deepEqual(find("NOT-2").waitsFor, ["NOT-1"]);
  assert.deepEqual(find("NOT-2").waits, [{ on: "NOT-1", needs: "the exported file.", checked: "part", reason: "The name is enough.", part: "its name", coveredBy: undefined }]);
  assert.deepEqual((await ticket(app, claudeHome, "NOT-2")).removed, [{ on: "NOT-9", by: undefined, reason: "two separate screens." }]);
  const changed = project({ "NOT-1": `${EXPORT}\nOne more column.\n`, "NOT-2": MAIL }, { answers });
  assert.equal(changed.find("NOT-2").waits[0].checked, undefined);
});

test("a started ticket keeps its list of waits that were taken out, and waits for nothing", async () => {
  const { app, claudeHome, find } = project({ "NOT-1": EXPORT, "NOT-2": MAIL }, { states: { "NOT-2": { status: "blocked", branch: "agent/NOT-2", reason: "stopped" } } });
  assert.deepEqual(find("NOT-2").waits, []);
  assert.equal((await ticket(app, claudeHome, "NOT-2")).removed.length, 1);
});

test("a ticket that can never start says why, and an idea in the inbox is known by the number it will get", () => {
  const { find } = project({ "NOT-1": "# A\n\nDepends on: NOT-2\n", "NOT-2": "# B\n\nDepends on: NOT-1\n", "NOT-3": "# C\n\nDepends on: NOT-4\n" }, { inbox: { "1-idea": "# D\n\nDepends on: NOT-9\n" } });
  assert.equal(find("NOT-1").neverStarts, "it waits in a circle: NOT-1 → NOT-2 → NOT-1");
  assert.equal(find("1-idea").forecastId, "NOT-4");
  assert.equal(find("1-idea").neverStarts, "it waits for NOT-9, which does not exist");
  assert.equal(find("NOT-3").neverStarts, "it waits for NOT-4, which can never start");
});

const waitingFor = (id, on, extra = {}) => ({ id, app: "demo", title: id, status: "queued", phase: 0, phases: {}, waitsFor: on, waits: on.map((one) => ({ on: one, ...extra })) });

function page(list, app = "") {
  const loaded = loadPage();
  const nodes = {};
  loaded.sandbox.document.querySelector = (selector) => (nodes[selector] ??= loaded.sandbox.document.createElement());
  const spent = { usd: 0, runs: 0 };
  const apps = ["Demo", "Other"].map((title) => ({ name: title.toLowerCase(), title, now: [], days: [], today: spent, week: spent, total: spent, release: { waiting: [] } }));
  Object.assign(loaded.S, { apps, tickets: list, app, view: "queue", loaded: true });
  return { ...loaded, nodes };
}

test("a waiting row says which ticket, what it needs from it and what the check found, with every word made safe for the page", () => {
  const { sandbox } = page([]);
  const card = (extra) => sandbox.queueRow(waitingFor("A-2", ["A-1"], extra));
  assert.match(card({ needs: "the <file>", checked: "needed", reason: "why" }), /<b>A-1<\/b>: the &lt;file&gt;<i>Whole result needed<\/i>/);
  assert.match(card({ needs: "x", checked: "part", part: "its <name>", reason: "why" }), /Only a part needed: its &lt;name&gt;/);
  assert.match(card({}), /does not say what it needs.*Not checked yet/);
  assert.doesNotMatch(card({ checked: "needed", reason: "why" }), /why/);
  assert.match(sandbox.queueRow({ ...waitingFor("A-2", ["A-9"]), neverStarts: "it waits for <A-9>" }), /Can never start: it waits for &lt;A-9&gt;/);
});

test("a waiting ticket's screen adds the reason of the check and the waits that were taken out", () => {
  const { sandbox, S, nodes } = page([]);
  const show = (extra) => {
    S.sel = "demo/A-2";
    S.detail = { key: S.sel, app: "demo", ticket: { ...waitingFor("A-2", ["A-1"], { needs: "the file", checked: "needed", reason: "Nothing to <send> before it." }), removed: [{ on: "A-3", reason: "two <screens>." }], ...extra } };
    sandbox.renderDetail();
    return nodes["#dverd"].innerHTML;
  };
  assert.match(show({}), /<b>A-1<\/b>: the file<i>Whole result needed<\/i><span>Nothing to &lt;send&gt; before it\.<\/span>/);
  assert.match(show({}), /No longer waits for<\/b><div><b>A-3<\/b>: two &lt;screens&gt;\./);
  assert.match(show({ status: "blocked", waits: [], waitsFor: [], needsDecision: true }), /Stopped in.*No longer waits for/s);
});

test("while tickets wait, one line per project says how many can start, how many wait and the longest chain, and it follows the chosen project", () => {
  const list = [waitingFor("A-1", []), waitingFor("A-2", ["A-1"]), waitingFor("A-3", ["A-1", "A-2"]), waitingFor("A-4", ["A-3"]), waitingFor("A-5", []), { ...waitingFor("B-1", []), app: "other" }];
  const shown = (app, tickets = list) => {
    const { sandbox, nodes } = page(tickets, app);
    sandbox.renderAll();
    return nodes["#waits"].innerHTML.replace(/<\/?span>/g, "");
  };
  assert.equal(shown(""), "<div><b>Demo</b>: 2 can start now · 3 wait · longest chain A-1 → A-2 → A-3 → A-4</div>");
  assert.equal(shown("demo"), shown(""));
  assert.equal(shown("other"), "");
  assert.equal(shown("", [waitingFor("A-1", []), waitingFor("A-5", [])]), "");
  assert.match(shown("", [waitingFor("A-1", ["A-2"]), waitingFor("A-2", ["A-1"])]), /0 can start now · 2 wait/);
});
