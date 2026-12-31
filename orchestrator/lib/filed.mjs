import { existsSync, renameSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { filedFile, filedRecord, ticketNumber } from "../../sensors/lib/tickets.mjs";
import { mergeKeepingLog } from "./closing.mjs";
import { defaultBranchOf, gh, ghFileAt, levelBase } from "./gh.mjs";
import { contains, git, quietGit, quietGitRemote } from "./proc.mjs";
import { openState } from "./state.mjs";
import { githubOrigin } from "./versions.mjs";

export const ASK_EVERY_MS = 60_000;
const TICKET_PATH = /^tickets\/ready\/[^/]+\.md$/;

function write(repo, record) {
  const file = filedFile(repo);
  writeFileSync(`${file}.${process.pid}`, JSON.stringify(record));
  renameSync(`${file}.${process.pid}`, file);
}

const addedTickets = (pull) => (pull.files ?? []).filter((file) => TICKET_PATH.test(file.path) && file.additions > 0 && file.deletions === 0 && ticketNumber(basename(file.path)) !== undefined);

async function textAt(config, path, oid) {
  try {
    return await ghFileAt(config, path, oid);
  } catch (error) {
    if (error.message.includes("HTTP 404")) return undefined;
    throw error;
  }
}

async function ticketsOnGitHub(config, before) {
  const pulls = JSON.parse(await gh(config, ["pr", "list", "--state", "all", "--limit", "100", "--json", "number,state,url,files,headRefOid,baseRefName,mergeCommit,isCrossRepository"]));
  const filing = pulls.filter((pull) => !pull.isCrossRepository && pull.state !== "CLOSED" && addedTickets(pull).length > 0 && !(pull.state === "MERGED" && contains(config.repo, pull.mergeCommit?.oid, "HEAD")));
  if (filing.length === 0) return [];
  const main = JSON.parse(await gh(config, ["repo", "view", "--json", "defaultBranchRef"])).defaultBranchRef.name;
  const found = [];
  for (const pull of filing.filter((one) => one.baseRefName === main)) {
    for (const { path } of addedTickets(pull)) {
      const id = basename(path, ".md");
      const known = before.find((one) => one.pr === pull.number && one.id === id && one.oid === pull.headRefOid);
      const text = known?.text ?? (await textAt(config, path, pull.headRefOid));
      if (text !== undefined) found.push({ id, number: ticketNumber(id), pr: pull.number, url: pull.url, oid: pull.headRefOid, merged: pull.state === "MERGED", text });
    }
  }
  return found.sort((a, b) => a.pr - b.pr);
}

export async function askFiled(config, { everyMs = ASK_EVERY_MS, now = Date.now() } = {}) {
  const last = filedRecord(config.repo);
  if (now - (last.askedAt ?? 0) < everyMs) return false;
  if (!existsSync(`${config.repo}/.git`) || githubOrigin(config.repo) === undefined) return false;
  write(config.repo, { ...last, askedAt: now });
  try {
    const tickets = await ticketsOnGitHub(config, last.tickets);
    write(config.repo, { askedAt: now, tickets, stuck: tickets.some((one) => one.merged) ? filedRecord(config.repo).stuck : undefined });
  } catch {
    write(config.repo, { ...last, askedAt: now, unreachable: true });
  }
  return true;
}

function bringIn(config, name, since) {
  const target = `origin/${name}`;
  if (contains(config.repo, target, config.base)) return undefined;
  if (git(config.repo, "status", "--porcelain") !== "" || git(config.repo, "branch", "--show-current") !== config.base) return "it has changes of its own or is on another branch";
  if (config.publish === undefined) return levelBase(config, name, since).sha === undefined ? `it conflicts with ${name}` : undefined;
  try {
    mergeKeepingLog(config.repo, ["-q", "--no-edit", target]);
    return undefined;
  } catch {
    quietGit(config.repo, "merge", "--abort");
    return `it conflicts with ${name}`;
  }
}

export async function levelFiled(config) {
  const name = await defaultBranchOf(config);
  const since = name && quietGit(config.repo, "merge-base", `origin/${name}`, config.base);
  const fetched = name !== undefined && (await quietGitRemote(config.repo, "fetch", "-q", "origin", name)) !== undefined;
  const state = openState(config.home);
  if (!state.lock()) return;
  try {
    if (existsSync(state.changing) || state.getUnchecked() !== undefined) return;
    write(config.repo, { ...filedRecord(config.repo), stuck: fetched ? bringIn(config, name, since) : "it cannot be fetched from GitHub" });
  } finally {
    state.unlock();
  }
}
