import { existsSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { LOG, VERDICT_FILE, closedAt, composeEntry, hasMoved, judgedRef, logAt, readLog, show, ticketPaths, unionLog, verdictPaths, withEntries, withoutEntry, workDir } from "../../sensors/lib/log.mjs";
import { dropRecord, queueRecord, queuedRecord } from "../../sensors/lib/notes.mjs";
import { namedIn, previewPath, ticketNumber, today } from "../../sensors/lib/tickets.mjs";
import { rejectsLog } from "./docs.mjs";
import { changedFiles, git, quietGit, readText } from "./proc.mjs";
import { writeShared } from "./shareable.mjs";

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

function placedIn(text, added) {
  const joined = sectionsOf(text);
  for (const section of added) placed(joined, section);
  return `${joined.flatMap((section) => section.lines).join("\n").trimEnd()}\n`;
}

export function carryChangelog(was, now, onto) {
  const added = addedTo(was, now);
  return added && placedIn(onto, added);
}

export function joinChangelog(base, ours, theirs) {
  return addedTo(base, theirs) === undefined ? undefined : carryChangelog(base, ours, theirs);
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

export const workPaths = (id) => [workDir(id), `tickets/ready/${id}.md`, `docs/verdicts/verdict-${id}.md`];


export function kept(ticket, at = new Date()) {
  return {
    preview: ticket === undefined ? undefined : previewPath(ticket),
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

export function removeWork(repo, ids) {
  if (ids.length === 0) return;
  const paths = ids.flatMap(workPaths);
  git(repo, "rm", "-r", "-q", "--ignore-unmatch", "--", ...paths);
  for (const path of paths) rmSync(join(repo, path), { recursive: true, force: true });
}

export function withoutWork(repo, id) {
  const paths = workPaths(id).filter((path) => git(repo, "ls-files", "--", path) !== "");
  git(repo, "rm", "-r", "-q", "--cached", "--ignore-unmatch", "--", ...paths);
  const tree = git(repo, "write-tree");
  git(repo, "reset", "-q", "--", ...paths);
  return git(repo, "commit-tree", tree, "-p", "HEAD", "-m", `${id}: the work files leave the branch`);
}

function writeLog(config, entries) {
  writeShared(config, LOG, withEntries(readText(join(config.repo, LOG)), entries));
  git(config.repo, "add", LOG);
}

function queueTicket(config, { id, ticket, verdict, date, pr }) {
  const epic = namedIn(ticket, "Epic");
  queueRecord(config.home, id, {
    entry: composeEntry({ id, ticket, verdict, date, pr }),
    ticket,
    epic: epic && readText(join(config.repo, "tickets/epics", `${basename(epic)}.md`)),
  });
}

function closeForNotes(config, id, { date, pr }) {
  const { ticket, verdict } = onDisk(config.repo, id);
  const held = queuedRecord(config.home, id);
  if (ticket !== undefined || verdict !== undefined) queueTicket(config, { id, ticket, verdict, date: date ?? today(), pr });
  else if (held) queueRecord(config.home, id, { ...held, entry: { ...held.entry, date: date ?? held.entry.date, pr: pr ?? held.entry.pr } });
  removeWork(config.repo, [id]);
  commitStaged(config.repo, `${id}: the work files leave the branch`);
}

export function closeOut(config, id, { date, pr } = {}) {
  const { repo } = config;
  if (hasMoved(repo)) return closeForNotes(config, id, { date, pr });
  if (rejectsLog(repo)) return;
  const logged = readLog(repo).find((entry) => entry.id === id);
  const { ticket, verdict } = onDisk(repo, id);
  const entry = verdict === undefined && logged !== undefined ? logged : composeEntry({ id, ticket, verdict, date: today() });
  writeLog(config, [{ ...entry, date: date ?? logged?.date ?? today(), pr: pr ?? logged?.pr }]);
  removeWork(repo, readLog(repo).map((one) => one.id));
  commitStaged(repo, `${id}: decision log entry, the work files leave the branch`);
}

export function forgetRecord(config, id) {
  if (queuedRecord(config.home, id) && !closedAt(config.repo, config.base).has(id)) dropRecord(config.home, id);
}

export function reopen(config, id) {
  const { repo } = config;
  if (onDisk(repo, id).verdict !== undefined || !readLog(repo).some((entry) => entry.id === id)) return;
  const ref = judgedRef(repo, "HEAD", id);
  const paths = workPaths(id).filter((path) => git(repo, "ls-tree", "--name-only", ref, "--", path) !== "");
  if (paths.length > 0) git(repo, "checkout", ref, "--", ...paths);
  forgetRecord(config, id);
  const log = readText(join(repo, LOG));
  if (log !== undefined) {
    const left = withoutEntry(log, id);
    if (left === undefined) git(repo, "rm", "-q", LOG);
    else {
      writeFileSync(join(repo, LOG), left);
      git(repo, "add", LOG);
    }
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

export function mergedWork(repo, ids, tickets = {}) {
  return ids.map((id) => {
    const [at, subject] = landed(repo, id);
    const pr = tickets[id]?.pr?.number ?? (Number(subject.match(/\(#(\d+)\)$/)?.[1]) || undefined);
    return { id, at, pr, ...onDisk(repo, id) };
  });
}

export function entryOfWork(one) {
  return composeEntry({ ...one, date: today(one.at) });
}

export function bringOver(config, ids, tickets = {}) {
  const { repo } = config;
  const logged = new Set(readLog(repo).map((entry) => entry.id));
  const found = mergedWork(repo, ids, tickets);
  const added = found
    .filter((one) => !logged.has(one.id))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (ticketNumber(b.id) ?? 0) - (ticketNumber(a.id) ?? 0));
  const later = readLog(repo).filter((entry) => Date.parse(tickets[entry.id]?.mergedAt) > Date.parse(added[0]?.at));
  if (hasMoved(repo)) for (const one of found.filter((one) => one.ticket !== undefined || one.verdict !== undefined)) queueTicket(config, { ...one, date: today(one.at) });
  else if (added.length > 0) writeLog(config, [...later, ...added.map(entryOfWork)]);
  removeWork(repo, ids);
  commitStaged(repo, "Decision log: merged tickets get their entry and their work files leave the main branch");
  return found.map((one) => ({ id: one.id, pr: one.pr, ...kept(one.ticket, one.at) }));
}
