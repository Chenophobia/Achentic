import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { helpersConfig } from "../lib/helpers.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const HELPERS_DIR = join(here, "../../helpers");
export const KEY = ["sk", "ant", "stand", "in", "key", "0123456789"].join("-");
const GH = `#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";
const file = new URL("repos.json", import.meta.url);
const found = existsSync(file) && JSON.parse(readFileSync(file, "utf8"))[basename(process.cwd())];
if (!found) process.exit(1);
console.log(JSON.stringify(found));
`;

export function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

export function put(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

export function helperWorld({ plan = {}, key = KEY, ...given } = {}) {
  const root = mkdtempSync(join(tmpdir(), "helpers-"));
  const home = join(root, "home");
  const antBin = join(root, "bin/ant.mjs");
  const ghBin = join(root, "bin/gh.mjs");
  mkdirSync(home);
  put(ghBin, GH);
  copyFileSync(join(here, "fake-ant.mjs"), antBin);
  for (const file of [antBin, ghBin]) chmodSync(file, 0o755);
  if (key) put(join(home, "helpers.env"), `ANTHROPIC_API_KEY=${key}\n`);
  const setPlan = (next) => put(join(root, "bin/plan.json"), JSON.stringify(next));
  setPlan(plan);
  const calls = (step) => {
    const file = join(root, "bin/calls.jsonl");
    const all = existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [];
    return step ? all.filter((call) => call.step === step) : all;
  };
  return {
    root,
    home,
    setPlan,
    calls,
    sent: () => calls("create").map((call) => call.input.initial_events[0].content[0].text),
    config: helpersConfig({ home, antBin, ghBin, pollMs: 5, limitMs: 20_000, dailyCents: 300, ...given }),
    spent: () => Object.values(JSON.parse(readFileSync(join(home, "helpers/spend.json"), "utf8"))),
  };
}

export function ownHelpers(world) {
  const helpersDir = join(world.root, "helpers");
  cpSync(HELPERS_DIR, helpersDir, { recursive: true });
  world.config.helpersDir = helpersDir;
  return helpersDir;
}

export function addApp(world, name, { files = {}, state = {}, origin, settings = {}, log = "" } = {}) {
  const repo = join(world.root, "work", name);
  const dir = join(world.home, name);
  put(join(repo, "README.md"), "hello\n");
  for (const [file, text] of Object.entries(files)) put(join(repo, file), text);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  if (origin) git(repo, "remote", "add", "origin", origin);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  put(join(dir, "repo"), repo);
  put(join(dir, "state.json"), JSON.stringify({ tickets: state, days: {} }));
  if (log) put(join(dir, "orchestrator.log"), log);
  for (const [file, value] of Object.entries(settings)) put(join(dir, file), JSON.stringify(value));
  return { repo, dir };
}

export function savedFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
}

export async function until(check, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const found = await check();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("waited in vain");
}
