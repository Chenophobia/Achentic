import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { listApps, ticket, tickets } from "../lib/data.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";
import { buildDemoHome } from "./support/demo-home.mjs";
import { loadPage, settle } from "./support/dom.mjs";

const STUCK = { what: "conflict", logged: true, since: "2026-12-23T20:08:00.000Z", text: "Conflicts with main in CHANGELOG.md. The run cannot clear it and keeps trying" };

async function shown(stuck) {
  const { home, claudeHome } = buildDemoHome(tempDir("stuck-"));
  const app = listApps(home).find((one) => one.name === "achentic-tools");
  const file = join(app.dir, "state.json");
  const state = JSON.parse(readFileSync(file, "utf8"));
  if (stuck) state.tickets["AT-4"].stuck = stuck;
  writeFileSync(file, JSON.stringify(state));
  const summary = { ...tickets(app, claudeHome).find((one) => one.id === "AT-4"), app: app.name };
  const { sandbox, S } = loadPage();
  await settle();
  const nodes = new Map();
  const found = sandbox.document.querySelector;
  sandbox.document.querySelector = (selector) => nodes.get(selector) ?? nodes.set(selector, found(selector)).get(selector);
  Object.assign(S, { loaded: true, apps: [{ name: app.name, now: [] }], tickets: [summary] });
  S.sel = `${app.name}/AT-4`;
  S.detail = { key: S.sel, app: app.name, ticket: await ticket(app, claudeHome, "AT-4") };
  sandbox.renderDetail();
  const text = (html) => html.replace(/<[^>]+>/g, "");
  return { wall: text(sandbox.homeHtml().now), popup: text(nodes.get("#dverd").innerHTML) };
}

test("Home and the pop-up say what holds a pull request and what the run does about it, and stop saying it once it can merge", async (t) => {
  const stuck = await shown(STUCK);
  const line = /Pull request #42 · Conflicts with main in CHANGELOG\.md\. The run cannot clear it and keeps trying · since \d\d?:\d\d/;
  assert.match(stuck.wall, line);
  assert.match(stuck.popup, line);
  t.diagnostic(`pop-up: ${stuck.popup}`);
  const clear = await shown(undefined);
  assert.match(clear.wall, /Pull request #42 · waiting for GitHub's checks/);
  assert.equal(clear.popup, "Pull request #42 · waiting for GitHub's checks");
  assert.doesNotMatch(clear.wall, /Conflicts/);
});
