import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { alive } from "./state.mjs";

const rootOf = (config) => config.tryRoot ?? tmpdir();
const ownersOf = (dir) => join(dir, "owners");

function prefixOf(config) {
  return `ach-${createHash("sha1").update(config.home ?? config.repo).digest("hex").slice(0, 4)}-`;
}

function orSay(act) {
  try {
    act();
  } catch (error) {
    console.error(`temporary folder: ${error.message}`);
  }
}

function remove(dir) {
  orSay(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
}

function inUse(dir) {
  if (!existsSync(ownersOf(dir))) return false;
  const pids = readFileSync(ownersOf(dir), "utf8").split("\n").map(Number);
  return pids.some((pid) => pid > 0 && (alive(pid) || alive(-pid)));
}

export async function inScratch(config, work) {
  const dir = mkdtempSync(join(rootOf(config), prefixOf(config)));
  const owns = (pid) => orSay(() => appendFileSync(ownersOf(dir), `${pid}\n`));
  try {
    owns(process.pid);
    return await work(dir, owns);
  } finally {
    remove(dir);
  }
}

export function sweepScratch(config, log) {
  for (const name of readdirSync(rootOf(config)).filter((entry) => entry.startsWith(prefixOf(config)))) {
    const dir = join(rootOf(config), name);
    if (inUse(dir)) continue;
    log(`removing ${dir}, left behind by a run that ended badly`);
    remove(dir);
  }
}
