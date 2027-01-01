#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { homeOf, readJson, writeJson } from "./src/files.mjs";
import { startAtLogin } from "./src/login.mjs";
import { PORT, computerOf, lineFrom, startHelper, startHub } from "./src/main.mjs";
import { supervise } from "./src/supervise.mjs";

const USAGE = `achentic hub                          runs the list, mission control and this computer's agents
achentic helper                       takes requests from the Mac mini's list
achentic at-login hub|helper          starts it with this computer
achentic computer --ai claude|codex|grok [--slots 2] [--name "Windows PC"] [--hub address] [--unboxed]
achentic project <id> --repo owner/name --key ABC [--name "..."] [--base main] [--from 36] [--gates "..."] [--old folder] [--copy]
achentic add <project> "what you want" [--idea] [--first] [--full] [--hard] [--after ABC-1]
achentic list
achentic <yes|drop|up|pause|resume|again|note|over|check> <id> ["words"]
achentic release <project> [new|fix|big] [--with-taken-back]
achentic back <project>`;
const CHANGES = ["yes", "drop", "up", "pause", "resume", "again", "note", "over", "check"];

const settings = join(homedir(), ".achentic", "env");
if (existsSync(settings) && !process.env.ACHENTIC_AGENT) process.loadEnvFile(settings);
const home = homeOf();
const address = `http://127.0.0.1:${Number(process.env.ACHENTIC_PORT) || PORT}`;

async function ask(path, input) {
  if (process.env.ACHENTIC_AGENT) throw new Error("An agent cannot do this");
  const file = join(home, "private", "local-key");
  if (!existsSync(file)) throw new Error("Achentic does not run on this computer");
  const headers = { "x-achentic-key": readFileSync(file, "utf8"), "content-type": "application/json" };
  const response = await fetch(`${address}${path}`, { headers, ...(input ? { method: "POST", body: JSON.stringify(input) } : {}) }).catch(() => {
    throw new Error("Achentic does not run on this computer");
  });
  const said = await response.json();
  if (!response.ok) throw new Error(said.error);
  return input ? said.answer : said;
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

const options = Object.fromEntries(["ai", "slots", "hub", "name", "repo", "key", "base", "from", "gates", "old", "title"].map((name) => [name, { type: "string" }]));
for (const name of ["unboxed", "idea", "first", "full", "hard", "copy", "with-taken-back"]) options[name] = { type: "boolean" };
options.after = { type: "string", multiple: true };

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
    writeJson(join(home, "computer.json"), { ...now, name: values.name ?? now.name, hub: values.hub ?? now.hub, slots: Number(values.slots ?? now.slots), ai: { ...(kind === now.ai.kind ? now.ai : {}), kind, ...(values.unboxed ? { unboxed: true } : {}) } });
    return console.log(readFileSync(join(home, "computer.json"), "utf8"));
  }
  if (command === "project" && first) return console.log(setProject(first, values), "\nRestart the hub so that it reads this.");
  const far = computerOf(home).hub && !process.env.ACHENTIC_AGENT && lineFrom(home);
  if (command === "add" && first && words) {
    const asked = { project: first, text: words, title: values.title, idea: values.idea, front: values.first, full: values.full, hard: values.hard, after: values.after };
    const made = await (far ? far.add(asked) : ask("/do", { act: "add", ...asked }));
    return console.log(`${made.id}: ${made.title}`);
  }
  if (command === "list") {
    const requests = far ? await far.list() : (await ask("/state")).requests;
    for (const one of requests.filter((item) => !["merged", "dropped"].includes(item.status))) console.log([one.id, one.status, one.note, one.title, one.stopReason].filter(Boolean).join(" · "));
    return undefined;
  }
  if (CHANGES.includes(command) && first) return console.log((await ask("/do", { act: "change", id: first, what: command, note: words })).status);
  if (command === "release" && first) return console.log((await ask("/do", { act: "release", project: first, level: words || "new", withHeld: values["with-taken-back"] })) && "The release has started. Mission control shows how it goes.");
  if (command === "back" && first) return console.log((await ask("/do", { act: "back", project: first })) && "Going back. Mission control shows how it goes.");
  console.log(USAGE);
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
