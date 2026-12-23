import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LOG, judgedRef, logAt, parseLog, show, unionLog, verdictPaths, withEntries, withoutEntry, workDir } from "../../sensors/lib/log.mjs";
import { previewPath, ticketNumber, titleOf } from "../../sensors/lib/tickets.mjs";
import { rejectsLog } from "./docs.mjs";
import { git } from "./proc.mjs";
import { writeShared } from "./shareable.mjs";
import { versionLevelOf } from "./versions.mjs";

const REVIEWED = {
  PASS: "It passed its review.",
  "PASS+NOTES": "It passed its review, with minor notes.",
  OVERRIDE: "It was merged by hand, without a passing review.",
};

const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);
const dayOf = (at = new Date()) => new Date(at).toLocaleDateString("sv-SE");
const workPaths = (id) => [workDir(id), `tickets/ready/${id}.md`, `docs/verdicts/verdict-${id}.md`];
const loggedIn = (repo) => parseLog(read(join(repo, LOG))).entries;

function firstSentence(text) {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  return flat.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? flat;
}

function versionOf(text) {
  return /^Version:/m.test(text) ? versionLevelOf(text) : undefined;
}

export function composeEntry({ id, ticket = "", verdict = "", date, pr }) {
  const title = titleOf(ticket, id);
  const goal = ticket.split(/^## Goal[ \t]*$/m)[1]?.split(/^## /m)[0];
  const sentence = ticket.match(/^In one sentence:[ \t]*(.+)$/m)?.[1].trim() || firstSentence(goal) || title;
  const decided = [...verdict.matchAll(/^DECIDED:[ \t]*(.+?)\s*$/gm)].map((match) => match[1]).slice(-3);
  const word = [...verdict.matchAll(/^VERDICT: (\S+)\s*$/gm)].at(-1)?.[1];
  if (decided.length === 0 && REVIEWED[word]) decided.push(REVIEWED[word]);
  return { id, title, date, version: versionOf(ticket), pr, sentence, decided };
}

export function kept(ticket, at = new Date()) {
  return {
    preview: ticket === undefined ? undefined : previewPath(ticket),
    version: ticket === undefined ? undefined : versionOf(ticket),
    mergedAt: new Date(at).toISOString(),
  };
}

function onDisk(repo, id) {
  const first = (paths) => paths.map((path) => read(join(repo, path))).find((text) => text !== undefined);
  return { ticket: first([`tickets/ready/${id}.md`, `${workDir(id)}/1-plan/ticket.md`]), verdict: first(verdictPaths(id)) };
}

function commitStaged(repo, message) {
  if (git(repo, "diff", "--cached", "--name-only") !== "") git(repo, "commit", "-q", "-m", message);
}

function removeWork(repo, ids) {
  const paths = ids.flatMap(workPaths);
  git(repo, "rm", "-r", "-q", "--ignore-unmatch", "--", ...paths);
  for (const path of paths) rmSync(join(repo, path), { recursive: true, force: true });
}

function writeLog(config, entries) {
  writeShared(config, LOG, withEntries(read(join(config.repo, LOG)), entries));
  git(config.repo, "add", LOG);
}

export function closeOut(config, id, { date, pr } = {}) {
  const { repo } = config;
  if (rejectsLog(repo)) return;
  const logged = loggedIn(repo).find((entry) => entry.id === id);
  const { ticket, verdict } = onDisk(repo, id);
  const entry = verdict === undefined && logged !== undefined ? logged : composeEntry({ id, ticket, verdict, date: dayOf() });
  writeLog(config, [{ ...entry, date: date ?? logged?.date ?? dayOf(), pr: pr ?? logged?.pr }]);
  removeWork(repo, loggedIn(repo).map((one) => one.id));
  commitStaged(repo, `${id}: decision log entry, the work files leave the branch`);
}

export function reopen(config, id) {
  const { repo } = config;
  if (onDisk(repo, id).verdict !== undefined || !loggedIn(repo).some((entry) => entry.id === id)) return;
  const ref = judgedRef(repo, "HEAD", id);
  const paths = workPaths(id).filter((path) => git(repo, "ls-tree", "--name-only", ref, "--", path) !== "");
  if (paths.length > 0) git(repo, "checkout", ref, "--", ...paths);
  const left = withoutEntry(read(join(repo, LOG)), id);
  if (left === undefined) git(repo, "rm", "-q", LOG);
  else {
    writeFileSync(join(repo, LOG), left);
    git(repo, "add", LOG);
  }
  commitStaged(repo, `${id}: the work files are back for another try`);
}

export function mergeKeepingLog(repo, args, newer = "theirs") {
  try {
    git(repo, "merge", ...args);
  } catch (error) {
    const conflicts = git(repo, "diff", "--name-only", "--diff-filter=U").split("\n").filter(Boolean);
    const sides = conflicts.includes(LOG) ? [git(repo, "show", `:2:${LOG}`), git(repo, "show", `:3:${LOG}`)] : [];
    const merged = [...logAt(repo, "HEAD"), ...logAt(repo, "MERGE_HEAD")].flatMap((entry) => workPaths(entry.id));
    const gone = conflicts.filter((path) => merged.some((own) => path === own || path.startsWith(`${own}/`)));
    if (conflicts.length === 0 || gone.length + sides.length / 2 !== conflicts.length) throw error;
    if (sides.length > 0) {
      const [first, second] = newer === "ours" ? sides : sides.reverse();
      writeFileSync(join(repo, LOG), unionLog(first, second));
      git(repo, "add", LOG);
    }
    if (gone.length > 0) git(repo, "rm", "-q", "--", ...gone);
    git(repo, "commit", "-q", "--no-edit");
  }
}

export function carried(repo, from, sha) {
  const before = new Set(logAt(repo, from).map((entry) => entry.id));
  const logged = logAt(repo, sha)
    .map((entry) => entry.id)
    .filter((id) => !before.has(id) && verdictPaths(id).every((path) => show(repo, from, path) === undefined));
  const judged = git(repo, "diff", "--name-only", "--diff-filter=A", `${from}...${sha}`, "--", "docs/work")
    .split("\n")
    .flatMap((path) => path.match(/^docs\/work\/([^/]+)\/4-test\/verdict\.md$/)?.[1] ?? []);
  return [...new Set([...logged, ...judged])].sort((a, b) => (ticketNumber(a) ?? 0) - (ticketNumber(b) ?? 0));
}

function namesUnder(repo, dir) {
  return git(repo, "ls-files", "--", dir).split("\n").filter(Boolean).map((path) => path.slice(dir.length + 1).split("/")[0]);
}

export function unbrought(repo, tickets) {
  const verdicts = namesUnder(repo, "docs/verdicts").map((name) => name.match(/^verdict-(.+)\.md$/)?.[1]);
  const logged = new Set(loggedIn(repo).map((entry) => entry.id));
  return [...new Set([...namesUnder(repo, "docs/work"), ...verdicts, ...logged])].filter((id) => {
    if (!id || !["merged", "review", undefined].includes(tickets[id]?.status)) return false;
    if (!workPaths(id).some((path) => existsSync(join(repo, path)))) return false;
    return logged.has(id) || tickets[id]?.status === "merged" || verdictPaths(id).some((path) => existsSync(join(repo, path)));
  });
}

function landed(repo, id) {
  for (const path of [...verdictPaths(id), workDir(id)]) {
    const found = git(repo, "log", "--first-parent", "--diff-filter=A", "--format=%cI%x09%s", "--", path).split("\n").filter(Boolean).at(-1);
    if (found) return found.split("\t");
  }
  return [new Date().toISOString(), ""];
}

export function bringOver(config, ids, tickets = {}) {
  const { repo } = config;
  const logged = new Set(loggedIn(repo).map((entry) => entry.id));
  const found = ids.map((id) => {
    const [at, subject] = landed(repo, id);
    const pr = tickets[id]?.pr?.number ?? (Number(subject.match(/\(#(\d+)\)$/)?.[1]) || undefined);
    return { id, at, pr, ...onDisk(repo, id) };
  });
  const entries = found
    .filter((one) => !logged.has(one.id))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (ticketNumber(b.id) ?? 0) - (ticketNumber(a.id) ?? 0))
    .map((one) => composeEntry({ ...one, date: dayOf(one.at) }));
  if (entries.length > 0) writeLog(config, entries);
  removeWork(repo, ids);
  commitStaged(repo, "Decision log: merged tickets get their entry and their work files leave the main branch");
  return found.map((one) => ({ id: one.id, pr: one.pr, ...kept(one.ticket, one.at) }));
}
