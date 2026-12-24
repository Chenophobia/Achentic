import { createHash } from "node:crypto";
import { appendFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { endProcesses, isUnder, readText, realOf } from "./proc.mjs";
import { alive } from "./state.mjs";

const AGENT_GRACE_MS = 2000;
const open = new Set();

const rootOf = (config) => config.tryRoot ?? tmpdir();
const ownersOf = (dir) => join(dir, "owners");
const checkoutOf = (dir) => join(dir, "cwd");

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

function foldersOf(config) {
  return readdirSync(rootOf(config)).filter((name) => name.startsWith(prefixOf(config))).map((name) => join(rootOf(config), name));
}

function pidsIn(dir) {
  return (readText(ownersOf(dir)) ?? "").split("\n").map(Number).filter((pid) => pid > 0);
}

function inUse(dir) {
  return pidsIn(dir).some((pid) => alive(pid) || alive(-pid));
}

export async function inScratch(config, work) {
  const dir = mkdtempSync(join(rootOf(config), prefixOf(config)));
  const owns = (pid) => orSay(() => appendFileSync(ownersOf(dir), `${pid}\n`));
  open.add(dir);
  try {
    owns(process.pid);
    if (config.repo !== undefined) orSay(() => writeFileSync(checkoutOf(dir), realOf(config.repo)));
    return await work(dir, owns);
  } finally {
    remove(dir);
    open.delete(dir);
  }
}

export function removeOwnScratch() {
  for (const dir of open) remove(dir);
}

export async function endAgentsOfDeadRuns(config, log) {
  const dead = foldersOf(config).flatMap((dir) => {
    const [owner, ...children] = pidsIn(dir);
    return owner === undefined || alive(owner) ? [] : [{ dir: realOf(dir), children, checkout: readText(checkoutOf(dir)) }];
  });
  if (dead.length === 0) return;
  const belongs = ({ pid, pgid, cwd }) => dead.some(({ dir, children, checkout }) =>
    isUnder(dir, cwd) || (checkout !== undefined && isUnder(checkout, cwd) && (children.includes(pid) || children.includes(pgid))));
  await endProcesses((table) => table.filter(belongs), { graceMs: AGENT_GRACE_MS, log: (line) => log(`${line}, left behind by a run that ended badly`) });
}

export function sweepScratch(config, log) {
  for (const dir of foldersOf(config)) {
    if (inUse(dir)) continue;
    log(`removing ${dir}, left behind by a run that ended badly`);
    remove(dir);
  }
}
