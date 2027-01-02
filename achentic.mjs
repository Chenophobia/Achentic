#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { RELEASE_KINDS } from "./page/releases.mjs";
import { homeOf, readJson, writeJson } from "./src/files.mjs";
import { startAtLogin } from "./src/login.mjs";
import { PORT, computerOf, lineFrom, startHelper, startHub } from "./src/main.mjs";
import { supervise } from "./src/supervise.mjs";

const USAGE = `achentic hub                          runs the list, mission control and this computer's agents
achentic helper                       takes requests from the Mac mini's list
achentic at-login hub|helper          starts it with this computer
achentic computer --ai claude|codex|grok [--slots number] [--name "Windows PC"] [--hub address] [--unboxed]
achentic project <id> --repo owner/name --key ABC [--name "..."] [--base main] [--from 36] [--gates "..."] [--old folder] [--copy]
achentic add <project> "what you want" [--kind ${RELEASE_KINDS.map(([kind]) => kind).join("|")}] [--tldr "..."] [--idea] [--first] [--full] [--hard] [--after ABC-1]
achentic tldr <id> "short summary" [--title "..."]
achentic list [--json]
achentic show <id>
achentic <yes|drop|again|over|check> <id> ["words"]
achentic up <id> [--both]
achentic pause <id> "why" [--owner-asked]
  Use --owner-asked only if the owner asked you to pause after pressing Go on.
achentic pause [<project>|everything] ["why"]
achentic resume [<id>|<project>|everything]
achentic add-to <id> "what else"
achentic features <project>
achentic release <project> [new|fix|big] [--with-taken-back]
achentic back <project>`;
const CHANGES = ["yes", "drop", "up", "again", "note", "over", "check"];

const settings = join(homedir(), ".achentic", "env");
if (existsSync(settings) && !process.env.ACHENTIC_AGENT) process.loadEnvFile(settings);
const home = homeOf();
const address = `http://127.0.0.1:${Number(process.env.ACHENTIC_PORT) || PORT}`;

async function ask(input) {
  const file = join(home, "private", "local-key");
  if (!existsSync(file)) throw new Error("Achentic does not run on this computer");
  const headers = { "x-achentic-key": readFileSync(file, "utf8"), "content-type": "application/json" };
  const response = await fetch(`${address}/do`, { method: "POST", headers, redirect: "error", signal: AbortSignal.timeout(30_000), body: JSON.stringify(input) }).catch(() => {
    throw new Error("Achentic does not run on this computer");
  });
  const said = await response.json();
  if (!response.ok) throw new Error(said.error);
  return said.answer;
}

async function foreground(what, installed) {
  let switching = false;
  const self = {
    installed,
    switching: () => switching,
    change(change) {
      if (!process.connected) throw new Error("The supervisor is out of reach.");
      switching = true;
      process.send({ change });
    },
  };
  const service = what === "helper" ? startHelper({ home, self }) : startHub({ home, self });
  let ending;
  let activated;
  const stop = () => (ending ??= service.then(async (app) => {
    await activated;
    await app.stop();
    process.exit(0);
  }));
  for (const name of ["SIGTERM", "SIGINT", "SIGHUP", "disconnect"]) process.on(name, stop);
  process.on("message", (message) => {
    if (message.stop) stop();
    if (message.confirmed && !ending) {
      activated ??= service.then((app) => app.activate());
      activated.catch((error) => {
        console.error(error.message);
        process.exit(1);
      });
    }
  });
  const app = await service;
  if (process.connected) process.send({ ready: true, port: app.port });
}

function setProject(id, { repo, key, name, base, from, gates, old, copy }) {
  const file = join(home, "projects.json");
  const all = readJson(file, {});
  const folder = old && (old.includes("/") ? old : join(homedir(), ".achentic", old));
  const live = folder && readJson(join(folder, "live.json"), undefined);
  const test = folder && copy && readJson(join(folder, "development.json"), undefined);
  all[id] = Object.fromEntries(Object.entries({ ...all[id], repo, key, name: name ?? live?.name, base, from: from && Number(from), gates, live, copy: test }).filter(([part, value]) => value !== undefined || all[id]?.[part] !== undefined).map(([part, value]) => [part, value ?? all[id][part]]));
  if (!all[id].repo || !all[id].key) throw new Error("A new project needs --repo and --key");
  writeJson(file, all);
  return all[id];
}

const options = Object.fromEntries(["ai", "slots", "hub", "name", "repo", "key", "base", "from", "gates", "old", "title", "tldr", "kind"].map((name) => [name, { type: "string" }]));
for (const name of ["unboxed", "idea", "first", "full", "hard", "copy", "with-taken-back", "json", "both", "owner-asked"]) options[name] = { type: "boolean" };
options.after = { type: "string", multiple: true };

const dots = (...parts) => parts.filter(Boolean).join(" · ");

function show(one) {
  console.log(dots(one.id, one.projectName, one.title, one.state));
  if (one.tldr) console.log(one.tldr);
  console.log(`Now: ${one.current}`);
  if (one.activity && one.current === one.activity.what) {
    const more = dots(...one.activity.more);
    if (more) console.log(more);
    if (one.activity.detail) console.log(one.activity.detail);
  }
  if (one.stopReason) console.log(`\nWhy it stopped\n${one.stopReason}`);
  console.log(`\nWhat was asked\n${one.text}`);
  console.log(`\nWhat was built\n${one.summary ?? "No build summary yet."}`);
  if (one.remarks) console.log(`\nThe checker's remarks\n${one.remarks}`);
  console.log("\nHistory");
  for (const step of one.steps) {
    console.log(dots(new Date(step.at).toISOString(), step.who, step.from, step.what, step.ms && `${step.ms} ms`));
    if (step.detail) console.log(step.detail);
  }
}

function list(board, json) {
  if (json) return console.log(JSON.stringify(board, null, 2));
  if (board.paused) console.log("Everything is paused");
  for (const name of board.pausedProjects) console.log(`${name} is paused`);
  for (const [name, tickets] of Object.entries(board.groups)) {
    if (name === "Dropped" && tickets.length === 0) continue;
    console.log(name);
    for (const one of tickets) console.log(dots(one.id, one.projectName, one.title, one.state, one.state !== one.current && one.current, one.problem));
  }
}

async function main() {
  const { values, positionals: [command, first, ...rest] } = parseArgs({ options, allowPositionals: true });
  const words = rest.join(" ");
  mkdirSync(home, { recursive: true });
  if (["hub", "helper", "smoke"].includes(command)) {
    const installed = process.connected && JSON.parse(process.env.ACHENTIC_RUNNING ?? "null");
    if (command === "smoke" && installed) {
      const { port } = await startHub({ home, port: 0, host: "127.0.0.1", workers: false, smoke: true, self: { installed } });
      process.send({ ready: true, port });
      return;
    }
    if (command !== "smoke") return installed ? foreground(command, installed) : supervise({ home, what: command });
  }
  if (command === "at-login" && ["hub", "helper"].includes(first)) return console.log(startAtLogin(first, home));
  if (command === "computer") {
    const now = computerOf(home);
    const kind = values.ai ?? now.ai.kind;
    if (!["claude", "codex", "grok"].includes(kind)) throw new Error("--ai is claude, codex or grok");
    writeJson(join(home, "computer.json"), { ...now, name: values.name ?? now.name, hub: values.hub ?? now.hub, ...(values.slots !== undefined && { slots: Number(values.slots) }), ai: { ...(kind === now.ai.kind ? now.ai : {}), kind, ...(values.unboxed ? { unboxed: true } : {}) } });
    return console.log(readFileSync(join(home, "computer.json"), "utf8"));
  }
  if (command === "project" && first) return console.log(setProject(first, values), "\nRestart the hub so that it reads this.");
  async function send(act, input = {}) {
    if (process.env.ACHENTIC_AGENT) throw new Error("An agent cannot do this");
    input = { ...input, from: process.env.CLAUDECODE !== undefined ? "Claude" : "A command" };
    return computerOf(home).hub ? lineFrom(home).command(act, input) : ask({ act, ...input });
  }
  if (command === "add" && first && words) {
    const asked = { project: first, text: words, title: values.title, tldr: values.tldr, kind: values.kind, idea: values.idea, front: values.first, full: values.full, hard: values.hard, after: values.after };
    const made = await send("add", asked);
    return console.log(`${made.id}: ${made.title}`);
  }
  if (command === "list") return list(await send("list"), values.json);
  if (command === "show" && first) return show(await send("show", { id: first }));
  if (command === "tldr" && first && words) {
    const updated = await send("tldr", { id: first, tldr: words, title: values.title });
    return console.log(`${first}: ${updated.title}\n${updated.tldr}`);
  }
  if (command === "pause" || command === "resume") {
    const result = await send("pause", { target: first, paused: command === "pause", note: words, ownerAsked: values["owner-asked"] });
    return console.log(result.status);
  }
  if (command === "add-to" && first && words) {
    await send("change", { id: first, what: "note", note: words });
    return console.log(`Added to ${first}.`);
  }
  if (CHANGES.includes(command) && first) return console.log((await send("change", { id: first, what: command, note: words, both: values.both })).status);
  if (command === "features" && first) return console.log((await send("features", { project: first })).status);
  if (command === "release" && first) {
    await send("release", { project: first, level: words || "new", withHeld: values["with-taken-back"] });
    return console.log("The release has started. Mission control shows how it goes.");
  }
  if (command === "back" && first) {
    await send("back", { project: first });
    return console.log("Going back. Mission control shows how it goes.");
  }
  console.log(USAGE);
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
