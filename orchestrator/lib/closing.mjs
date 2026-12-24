import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LOG, VERDICT_FILE, judgedRef, logAt, readLog, show, ticketPaths, unionLog, verdictPaths, withEntries, withoutEntry, workDir } from "../../sensors/lib/log.mjs";
import { lineValue, oneSentence, previewPath, ticketNumber, titleOf, today } from "../../sensors/lib/tickets.mjs";
import { rejectsLog } from "./docs.mjs";
import { changedFiles, git, quietGit, readText } from "./proc.mjs";
import { writeShared } from "./shareable.mjs";
import { versionLevelOf } from "./versions.mjs";

const CHANGELOG = "CHANGELOG.md";
const RECORDS = [/^docs\/ADR\.md$/, /^CHANGELOG\.md$/, /^tickets\/(ready|rejected)\/[^/]+\.md$/, /^docs\/work\//, /^docs\/verdicts\/verdict-[^/]+\.md$/];

export function onlyRecords(paths) {
  return paths.every((path) => RECORDS.some((record) => record.test(path)));
}

export function changesResult(repo, branch, ref) {
  return !onlyRecords(changedFiles(repo, `${branch}...${ref}`));
}

function sectionsOf(text) {
  const found = [{ key: "", parent: "", lines: [] }];
  let parent = "";
  for (const line of text.split("\n")) {
    const level = line.match(/^(##+) /)?.[1].length;
    if (level === 2) parent = line;
    if (level) found.push({ key: level === 2 ? line : `${parent}\n${line}`, parent, lines: [line] });
    else found.at(-1).lines.push(line);
  }
  return found;
}

function entriesOf(lines) {
  return lines.filter(Boolean).reduce((entries, line) => {
    if (/^\s/.test(line) && entries.length > 0) entries[entries.length - 1] += `\n${line}`;
    else entries.push(line);
    return entries;
  }, []);
}

function addedTo(base, side) {
  const added = new Map(sectionsOf(side).map((section) => [section.key, section]));
  for (const { key, lines } of sectionsOf(base)) {
    const section = added.get(key);
    if (section === undefined) return undefined;
    const left = entriesOf(section.lines);
    for (const entry of entriesOf(lines)) {
      const at = left.indexOf(entry);
      if (at === -1) return undefined;
      left.splice(at, 1);
    }
    added.set(key, { ...section, lines: left });
  }
  return [...added.values()].map((section) => ({ ...section, lines: entriesOf(section.lines) })).filter((section) => section.lines.length > 0);
}

function placed(sections, { key, parent, lines }) {
  const heading = key.split("\n").at(-1);
  const body = lines.filter((line) => line !== heading);
  const found = sections.find((section) => section.key === key);
  if (found) {
    const have = entriesOf(found.lines);
    const end = found.lines.findLastIndex((line) => line !== "" && !/^\[[^\]]+\]:/.test(line));
    found.lines.splice(end + 1, 0, ...body.filter((entry) => !have.includes(entry)));
    return;
  }
  if (parent !== heading && !sections.some((section) => section.key === parent)) placed(sections, { key: parent, parent, lines: [parent] });
  const last = sections.findLastIndex((section) => section.parent === parent);
  const next = last === -1 ? sections.findIndex((section) => section.parent !== "") : last + 1;
  const added = { key, parent, lines: [heading, "", ...body, ...(body.length > 0 ? [""] : [])] };
  sections.splice(next === -1 ? sections.length : next, 0, added);
}

export function joinChangelog(base, ours, theirs) {
  const added = addedTo(base, ours);
  if (added === undefined || addedTo(base, theirs) === undefined) return undefined;
  const joined = sectionsOf(theirs);
  for (const section of added) placed(joined, section);
  return `${joined.flatMap((section) => section.lines).join("\n").trimEnd()}\n`;
}

function stage(repo, number, path) {
  const text = quietGit(repo, "show", `:${number}:${path}`);
  return text === undefined ? undefined : `${text}\n`;
}

function joinedRecords(repo, conflicts, newer) {
  const joined = new Map();
  if (conflicts.includes(LOG)) {
    const sides = [stage(repo, 2, LOG), stage(repo, 3, LOG)];
    const [first, second] = newer === "ours" ? sides : sides.reverse();
    joined.set(LOG, unionLog(first, second));
  }
  if (conflicts.includes(CHANGELOG)) {
    const [base, ours, theirs] = [1, 2, 3].map((number) => stage(repo, number, CHANGELOG));
    const text = base && ours && theirs ? joinChangelog(base, ours, theirs) : undefined;
    if (text !== undefined) joined.set(CHANGELOG, text);
  }
  return joined;
}

const REVIEWED = {
  PASS: "It passed its review.",
  "PASS+NOTES": "It passed its review, with minor notes.",
  OVERRIDE: "It was merged by hand, without a passing review.",
};

const workPaths = (id) => [workDir(id), `tickets/ready/${id}.md`, `docs/verdicts/verdict-${id}.md`];

function versionOf(text) {
  return /^Version:/m.test(text) ? versionLevelOf(text) : undefined;
}

export function composeEntry({ id, ticket = "", verdict = "", date, pr }) {
  const title = titleOf(ticket, id);
  const sentence = oneSentence(ticket) || title;
  const shortName = lineValue(ticket, "Short name") || undefined;
  const decided = [...verdict.matchAll(/^DECIDED:[ \t]*(.+?)\s*$/gm)].map((match) => match[1]).slice(-3);
  const word = [...verdict.matchAll(/^VERDICT: (\S+)\s*$/gm)].at(-1)?.[1];
  if (decided.length === 0 && REVIEWED[word]) decided.push(REVIEWED[word]);
  return { id, title, date, ...(shortName ? { shortName } : {}), version: versionOf(ticket), pr, sentence, decided };
}

export function kept(ticket, at = new Date()) {
  return {
    preview: ticket === undefined ? undefined : previewPath(ticket),
    version: ticket === undefined ? undefined : versionOf(ticket),
    mergedAt: new Date(at).toISOString(),
  };
}

function onDisk(repo, id) {
  const first = (paths) => paths.map((path) => readText(join(repo, path))).find((text) => text !== undefined);
  return { ticket: first(ticketPaths(id)), verdict: first(verdictPaths(id)) };
}

export function commitStaged(repo, message) {
  if (git(repo, "diff", "--cached", "--name-only") !== "") git(repo, "commit", "-q", "-m", message);
}

function removeWork(repo, ids) {
  const paths = ids.flatMap(workPaths);
  git(repo, "rm", "-r", "-q", "--ignore-unmatch", "--", ...paths);
  for (const path of paths) rmSync(join(repo, path), { recursive: true, force: true });
}

function writeLog(config, entries) {
  writeShared(config, LOG, withEntries(readText(join(config.repo, LOG)), entries));
  git(config.repo, "add", LOG);
}

export function closeOut(config, id, { date, pr } = {}) {
  const { repo } = config;
  if (rejectsLog(repo)) return;
  const logged = readLog(repo).find((entry) => entry.id === id);
  const { ticket, verdict } = onDisk(repo, id);
  const entry = verdict === undefined && logged !== undefined ? logged : composeEntry({ id, ticket, verdict, date: today() });
  writeLog(config, [{ ...entry, date: date ?? logged?.date ?? today(), pr: pr ?? logged?.pr }]);
  removeWork(repo, readLog(repo).map((one) => one.id));
  commitStaged(repo, `${id}: decision log entry, the work files leave the branch`);
}

export function reopen(config, id) {
  const { repo } = config;
  if (onDisk(repo, id).verdict !== undefined || !readLog(repo).some((entry) => entry.id === id)) return;
  const ref = judgedRef(repo, "HEAD", id);
  const paths = workPaths(id).filter((path) => git(repo, "ls-tree", "--name-only", ref, "--", path) !== "");
  if (paths.length > 0) git(repo, "checkout", ref, "--", ...paths);
  const left = withoutEntry(readText(join(repo, LOG)), id);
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
    const conflicts = changedFiles(repo, "--diff-filter=U");
    const joined = joinedRecords(repo, conflicts, newer);
    const merged = [...logAt(repo, "HEAD"), ...logAt(repo, "MERGE_HEAD")].flatMap((entry) => workPaths(entry.id));
    const gone = conflicts.filter((path) => merged.some((own) => path === own || path.startsWith(`${own}/`)));
    if (conflicts.length === 0 || gone.length + joined.size !== conflicts.length) throw error;
    for (const [path, text] of joined) {
      writeFileSync(join(repo, path), text);
      git(repo, "add", path);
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
    .flatMap((path) => path.match(VERDICT_FILE)?.[1] ?? []);
  return [...new Set([...logged, ...judged])].sort((a, b) => (ticketNumber(a) ?? 0) - (ticketNumber(b) ?? 0));
}

function namesUnder(repo, dir) {
  return git(repo, "ls-files", "--", dir).split("\n").filter(Boolean).map((path) => path.slice(dir.length + 1).split("/")[0]);
}

export function unbrought(repo, tickets) {
  const verdicts = namesUnder(repo, "docs/verdicts").map((name) => name.match(/^verdict-(.+)\.md$/)?.[1]);
  const logged = new Set(readLog(repo).map((entry) => entry.id));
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
  const logged = new Set(readLog(repo).map((entry) => entry.id));
  const found = ids.map((id) => {
    const [at, subject] = landed(repo, id);
    const pr = tickets[id]?.pr?.number ?? (Number(subject.match(/\(#(\d+)\)$/)?.[1]) || undefined);
    return { id, at, pr, ...onDisk(repo, id) };
  });
  const added = found
    .filter((one) => !logged.has(one.id))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (ticketNumber(b.id) ?? 0) - (ticketNumber(a.id) ?? 0));
  const later = readLog(repo).filter((entry) => Date.parse(tickets[entry.id]?.mergedAt) > Date.parse(added[0]?.at));
  if (added.length > 0) writeLog(config, [...later, ...added.map((one) => composeEntry({ ...one, date: today(one.at) }))]);
  removeWork(repo, ids);
  commitStaged(repo, "Decision log: merged tickets get their entry and their work files leave the main branch");
  return found.map((one) => ({ id: one.id, pr: one.pr, ...kept(one.ticket, one.at) }));
}
