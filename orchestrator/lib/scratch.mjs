import { createHash } from "node:crypto";
import { appendFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { endProcesses, leftoversOf, pidsUnder, readText, realOf } from "./proc.mjs";
import { alive } from "./state.mjs";

const AGENT_GRACE_MS = 2000;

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

const goneOwner = (pid) => pid === process.pid || !alive(pid);

function inUse(dir) {
  const pids = pidsIn(dir);
  return pids[0] !== process.pid && pids.some((pid) => alive(pid) || alive(-pid));
}

export async function inScratch(config, work) {
  const dir = mkdtempSync(join(rootOf(config), prefixOf(config)));
  const owns = (pid) => orSay(() => appendFileSync(ownersOf(dir), `${pid}\n`));
  const left = leftoversOf(dir, config.attemptHome === undefined ? undefined : config.repo);
  const endLeft = () => left.end((line) => config.log?.(`${line}, left behind by an agent that has ended`));
  try {
    owns(process.pid);
    if (config.repo !== undefined) orSay(() => writeFileSync(checkoutOf(dir), realOf(config.repo)));
    return await work(dir, owns, endLeft);
  } finally {
    left.settle();
    remove(dir);
  }
}

export async function endAgentsOfDeadRuns(config, log) {
  const dead = foldersOf(config).flatMap((dir) => {
    const [owner, ...children] = pidsIn(dir);
    return owner === undefined || !goneOwner(owner) ? [] : [{ dir: realOf(dir), children, checkout: readText(checkoutOf(dir)) }];
  });
  if (dead.length === 0) return;
  const belonging = (table) => dead.flatMap(({ dir, children, checkout }) => [
    ...pidsUnder(dir, table),
    ...(checkout === undefined ? [] : pidsUnder(checkout, table, ({ pid, pgid }) => children.includes(pid) || children.includes(pgid))),
  ]);
  await endProcesses(belonging, { graceMs: AGENT_GRACE_MS, log: (line) => log(`${line}, left behind by a run that was stopped or killed`) });
}

export function sweepScratch(config, log) {
  for (const dir of foldersOf(config)) {
    if (inUse(dir)) continue;
    log(`removing ${dir}, left behind by a run that was stopped or killed`);
    remove(dir);
  }
}
