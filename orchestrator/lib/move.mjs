import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { writerRounds } from "./docs.mjs";
import { chosen } from "./models.mjs";
import { CHECK, STANDARD, pageCheck, projectNotes } from "./pages.mjs";
import { withOwn } from "./roles.mjs";
import { entryOfWork, mergedWork, removeWork, unbrought, workPaths } from "./closing.mjs";
import { openBringOver } from "./decisions.mjs";
import { git, loosePaths, quietGit, readJson, readText } from "./proc.mjs";
import { releaseList } from "./release.mjs";
import { LOG, closedAt, closedEntries, composeEntry, hasMoved, logBlocks, markMoved, parseLog, withEntries } from "../../sensors/lib/log.mjs";
import { ask, notesRoot, ticketNote } from "../../sensors/lib/notes.mjs";
import { namedIn } from "../../sensors/lib/tickets.mjs";

const BRANCH = "agent/records-moved";
const TITLE = "Records move to the notes folder";

function refusal(config, state) {
  const { repo, base } = config;
  if (notesRoot() === undefined) return "ACHENTIC_NOTES is empty; set it in ~/.achentic/env to the folder for notes and records";
  if (git(repo, "status", "--porcelain") !== "" || git(repo, "branch", "--show-current") !== base) return `${repo} must be clean and on ${base}`;
  const open = state.getBringOver();
  if (open !== undefined && !(open.branch === BRANCH && open.stuck)) return `wait until pull request #${open.number} has merged`;
  const waiting = ([, entry]) => ["merging", "review"].includes(entry.status) || (entry.status === "blocked" && entry.verdict !== undefined);
  const busy = [...Object.keys(state.working), ...Object.entries(state.tickets).filter(waiting).map(([id]) => id)];
  return busy.length > 0 ? `${busy.join(", ")} must be merged or sent back first` : undefined;
}

function releaseFiles(home) {
  const dir = join(home, "releases");
  const names = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".md")) : [];
  return names.map((name) => ({ old: join(dir, name), path: `releases/${name}`, text: readFileSync(join(dir, name), "utf8") }));
}

const asWritten = (entry) => withEntries(undefined, [entry]);
const linesNotIn = (text, lines) => lines.join("\n").split("\n").filter((line) => line.trim() !== "" && !text.includes(line)).length;

async function planned(config, state) {
  const { repo, home } = config;
  const folder = await ask(home, { op: "held", moved: hasMoved(repo) });
  if (folder.away) throw new Error(`the notes folder cannot be read (${folder.away}). Nothing was changed.`);
  const there = new Map(parseLog(folder.log).entries.map((entry) => [entry.id, entry]));
  const log = readText(join(repo, LOG));
  const { preamble, entries } = parseLog(log);
  const history = closedAt(repo, "HEAD");
  const logged = new Map(entries.map((entry) => [entry.id, entry]));
  if (log === undefined && !hasMoved(repo)) {
    for (const entry of closedEntries(repo, "HEAD")) logged.set(entry.id, entry);
  }
  const left = mergedWork(repo, unbrought(repo, state.tickets), state.tickets);
  const inLog = new Set(entries.map((entry) => entry.id));
  for (const one of left.filter((one) => !inLog.has(one.id))) logged.set(one.id, entryOfWork(one));
  const request = { op: "save", first: true, preamble, entries: [], files: {}, create: { "../mistakes.md": "# Mistakes\n" }, message: `${basename(home)}: records move here` };
  const bare = [];
  const corrected = [];
  const composed = [];
  for (const id of new Set([...logged.keys(), ...history.keys()])) {
    const ticket = history.get(id)?.text ?? left.find((one) => one.id === id)?.ticket;
    if (ticket === undefined) bare.push(id);
    const epic = namedIn(ticket, "Epic");
    const { entry, note, stubs } = ticketNote({ entry: logged.get(id) ?? composeEntry({ id, ticket }), ticket, epic: epic && readText(join(repo, "tickets/epics", `${basename(epic)}.md`)) });
    if (logged.has(id)) composed.push(entry);
    if (logged.has(id) && !there.has(id)) request.entries.push(entry);
    else if (logged.has(id) && asWritten(there.get(id)) !== asWritten(entry)) corrected.push(id);
    Object.assign(request.create, note, stubs);
  }
  const dropped = linesNotIn(withEntries(preamble, composed), logBlocks(log));
  if (dropped > 0) throw new Error(`${dropped} line(s) of ${LOG} would not come through; put each where an entry keeps it. Nothing was changed.`);
  const releases = releaseFiles(home);
  for (const { path, text } of releases) request.files[path] = text;
  const list = releaseList(home);
  if (list !== undefined) request.files["releases/releases.md"] = list;
  const work = left.flatMap((one) => workPaths(one.id)).filter((path) => existsSync(join(repo, path)));
  return { log, releases, request, bare, corrected, work, ids: left.map((one) => one.id), total: logged.size, existing: folder.log !== undefined };
}

function changes(config, { log, releases, request, bare, corrected, work, total, existing }) {
  const folder = basename(config.home);
  const rewritten = request.entries.length > 0 || !existing ? ["decisions.md"] : [];
  const written = [...rewritten, ...Object.keys(request.files), ...Object.keys(request.create)];
  return [
    `${total} decision log entries, into the folder ${folder} of the notes folder`,
    ...(existing ? ["the folder has records already; a note that is there stays as it is"] : []),
    ...(log !== undefined && corrected.length > 0 ? [`kept as the folder says it: ${corrected.join(", ")}`] : []),
    ...written.map((path) => `write ${path.startsWith("../") ? path.slice(3) : `${folder}/${path}`}`),
    ...(log !== undefined ? [`remove ${LOG} from the repository (${config.merge === "pr" ? "through a pull request" : `a commit on ${config.base}`})`] : []),
    ...work.map((path) => `remove ${path}`),
    ...releases.map((one) => `remove ${one.old}`),
    ...(bare.length > 0 ? [`no description in Git history, so none is written: ${bare.join(", ")}`] : []),
  ];
}

async function incomplete(config, { log, request, corrected, existing }) {
  const saved = await ask(config.home, request);
  if (saved.away) return `the folder is ${saved.away}`;
  if (saved.refused) return `${saved.refused} looks like it holds a key`;
  if (saved.failed) return "the folder cannot be written";
  const back = await ask(config.home, { op: "read" });
  if (back.away) return `the folder is ${back.away}`;
  const [preamble, ...blocks] = logBlocks(log);
  const lost = linesNotIn(back.log, [existing ? "" : preamble, ...blocks.filter((block) => !corrected.includes(block.split(": ", 1)[0]))]);
  if (lost > 0) return `${lost} line(s) of ${LOG} did not arrive`;
  const written = (path) => back[dirname(path)][basename(path, ".md")];
  const wrong = Object.keys(request.files).filter((path) => written(path) !== request.files[path]);
  const missing = Object.keys(request.create).filter((path) => path.startsWith("tickets/") && written(path) === undefined);
  return wrong.length + missing.length > 0 ? `${[...wrong, ...missing].join(", ")} did not arrive whole` : undefined;
}

async function removeOldRecords(config, state, { log, ids }) {
  const { repo, base } = config;
  const pr = config.merge === "pr";
  if (pr) git(repo, "switch", "-q", "-C", BRANCH, base);
  try {
    if (log !== undefined) git(repo, "rm", "-q", "--", LOG);
    removeWork(repo, ids);
    git(repo, "commit", "-q", "-m", TITLE);
  } finally {
    if (pr) git(repo, "switch", "-q", base);
  }
  if (pr) await openBringOver(config, state, { branch: BRANCH, title: TITLE, body: "The decision log now lives in the notes folder, complete. This removes the old place." });
}

export async function moveRecords(config, state, { yes }) {
  const refused = refusal(config, state);
  if (refused) throw new Error(`${refused}. Nothing was changed.`);
  const plan = await planned(config, state);
  if (hasMoved(config.repo) && plan.log === undefined && plan.releases.length === 0 && plan.work.length === 0) return ["These records have already moved."];
  const list = changes(config, plan);
  if (!yes) return [...list, "Nothing was changed. Run it again with --yes to do this."];
  const short = await incomplete(config, plan);
  if (short) throw new Error(`the new place is not complete: ${short}. Nothing was removed.`);
  markMoved(config.repo);
  for (const one of plan.releases) rmSync(one.old);
  if (plan.log !== undefined || plan.work.length > 0) await removeOldRecords(config, state, plan);
  return [...list, "Done."];
}

const STANDARD_HOME = join(dirname(fileURLToPath(import.meta.url)), "../standard");
const PAGES_BRANCH = "agent/pages";
const PAGES_TITLE = "One shape for the project's pages";
const FIRST = "first-pages";
const STANDARD_FILES = [CHECK, STANDARD];
const ROOT_PAGES = ["README.md", "AGENTS.md", "CLAUDE.md", "CHANGELOG.md"];

function takeStandard(repo) {
  mkdirSync(join(repo, "scripts"), { recursive: true });
  cpSync(join(STANDARD_HOME, CHECK), join(repo, CHECK));
  const standard = readJson(join(STANDARD_HOME, STANDARD));
  const beside = git(repo, "ls-files", "--", "*.md").split("\n").filter((path) => path && !path.startsWith("docs/") && !ROOT_PAGES.includes(path));
  const own = beside.map((path) => (path.includes("/") ? `${path.split("/")[0]}/` : path));
  standard.ignore = [...new Set([...standard.ignore, ...own])];
  writeFileSync(join(repo, STANDARD), `${JSON.stringify(standard, null, 2)}\n`);
}

async function pagesProblem(config, draft) {
  return (await pageCheck(config)).failure ?? (await pageCheck(config, ["--notes", draft])).failure;
}

const oldPages = (repo) => git(repo, "ls-files", "--", "docs", "CHANGELOG.md").split("\n").filter((path) => path && path !== LOG && !path.startsWith("docs/work/"));

function removeOld(repo, old) {
  writeFileSync(join(repo, "CLAUDE.md"), "@AGENTS.md\n");
  if (old.length > 0) git(repo, "rm", "-r", "-q", "-f", "--ignore-unmatch", "--", ...old);
}

async function writeFirst(config, draft, old) {
  const writer = withOwn("docs-writer", join(config.repo, "tickets/roles/docs-writer.md"));
  const first = writer.say("First pages", { voice: writer.say("Voice"), standard: STANDARD, script: CHECK, draft });
  const how = chosen(config, FIRST, "docs", writer);
  const said = await writerRounds(config, writer, { task: first, how, draft, timeoutMs: config.buildTimeoutMs, maxUsd: config.buildMaxUsd }, async (result) => {
    if (!result.ok) throw new Error(`the documentation writer failed: ${result.error}`);
    const strayed = loosePaths(config.repo).filter((path) => !path.endsWith(".md") && !STANDARD_FILES.includes(path) && !old.includes(path));
    if (strayed.length > 0) throw new Error(`the documentation writer changed files that are not pages: ${strayed.join(", ")}`);
    removeOld(config.repo, old);
    const finding = await pagesProblem(config, draft);
    return finding === undefined ? { done: true } : { finding, session: result.session };
  });
  if (!("done" in said)) throw new Error(`the pages still fail their check:\n${said.finding}`);
}

async function prepare(config) {
  const { repo, base, home } = config;
  const made = await ask(home, { op: "draft", draft: FIRST });
  if (made.away) throw new Error(`the notes folder cannot be read (${made.away})`);
  git(repo, "switch", "-q", "-C", PAGES_BRANCH, base);
  const old = oldPages(repo);
  try {
    takeStandard(repo);
    if (!existsSync(join(repo, "AGENTS.md"))) cpSync(join(STANDARD_HOME, "AGENTS.md"), join(repo, "AGENTS.md"));
    await writeFirst(config, made.dir, old);
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "--allow-empty", "-m", PAGES_TITLE);
  } catch (error) {
    git(repo, "reset", "-q", "--hard");
    git(repo, "clean", "-fdq");
    git(repo, "switch", "-q", base);
    git(repo, "branch", "-q", "-D", PAGES_BRANCH);
    throw error;
  }
  git(repo, "switch", "-q", base);
  const { files } = await ask(home, { op: "drafted", draft: FIRST });
  const notes = Object.entries(files).map(([name, text]) => `new note ${name}\n${text}`);
  const dropped = old.filter((path) => !path.endsWith(".md")).map((path) => `remove ${path} (not a page, so nothing of it goes into the notes)`);
  return [git(repo, "diff", base, PAGES_BRANCH), ...dropped, ...notes, "Nothing in use was changed. Run it again with --yes to apply exactly this."];
}

async function apply(config, state) {
  const { repo, base, home } = config;
  if (quietGit(repo, "merge-base", "--is-ancestor", base, PAGES_BRANCH) === undefined) throw new Error(`${base} has moved since the preview; run it without --yes again. Nothing was changed.`);
  const saved = await ask(home, { op: "save", draft: FIRST, message: `${basename(home)}: first notes` });
  if (!saved.saved) throw new Error(`the notes could not be saved (${saved.away ?? saved.refused ?? "the folder cannot be written"}). Nothing else was changed.`);
  if (config.merge === "pr") await openBringOver(config, state, { branch: PAGES_BRANCH, title: PAGES_TITLE, body: "The pages take their one shape; what was still true in docs/ is now in the notes folder." });
  else {
    git(repo, "merge", "-q", "--no-edit", PAGES_BRANCH);
    git(repo, "branch", "-q", "-d", PAGES_BRANCH);
  }
  return ["Done."];
}

export async function movePages(config, state, { yes }) {
  const { repo, base } = config;
  if (projectNotes(config) === undefined) throw new Error("set ACHENTIC_NOTES and run move-records first. Nothing was changed.");
  if (git(repo, "status", "--porcelain") !== "" || git(repo, "branch", "--show-current") !== base) throw new Error(`${repo} must be clean and on ${base}. Nothing was changed.`);
  if (!["", "@AGENTS.md"].includes(readText(join(repo, "CLAUDE.md"))?.trim() ?? "")) throw new Error("CLAUDE.md holds more than the line that points to AGENTS.md; put its rules into AGENTS.md first. Nothing was changed.");
  if (!yes) return prepare(config);
  if (quietGit(repo, "rev-parse", "--verify", "-q", `refs/heads/${PAGES_BRANCH}`) === undefined) throw new Error("run it without --yes first and read what it would do. Nothing was changed.");
  return apply(config, state);
}
