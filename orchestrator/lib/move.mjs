import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { unbrought } from "./closing.mjs";
import { openBringOver } from "./decisions.mjs";
import { git, readText } from "./proc.mjs";
import { releaseList } from "./release.mjs";
import { LOG, closedAt, closedEntries, composeEntry, hasMoved, logBlocks, markMoved, parseLog, withEntries } from "../../sensors/lib/log.mjs";
import { ask, namedIn, notesRoot, ticketNote } from "../../sensors/lib/notes.mjs";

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
  if (busy.length > 0) return `${busy.join(", ")} must be merged or sent back first`;
  const left = unbrought(repo, state.tickets);
  return left.length > 0 ? `${left.join(", ")} still have work files; let one run tidy them first` : undefined;
}

function releaseFiles(home) {
  const dir = join(home, "releases");
  const names = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".md")) : [];
  return names.map((name) => ({ old: join(dir, name), path: `releases/${name}`, text: readFileSync(join(dir, name), "utf8") }));
}

const asWritten = (entry) => withEntries(undefined, [entry]);
const linesNotIn = (text, lines) => lines.join("\n").split("\n").filter((line) => line.trim() !== "" && !text.includes(line)).length;

async function planned(config) {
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
  const request = { op: "save", first: true, preamble, entries: [], files: {}, create: { "../mistakes.md": "# Mistakes\n" }, message: `${basename(home)}: records move here` };
  const bare = [];
  const corrected = [];
  const composed = [];
  for (const id of new Set([...logged.keys(), ...history.keys()])) {
    const ticket = history.get(id)?.text;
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
  return { log, releases, request, bare, corrected, total: logged.size, existing: folder.log !== undefined };
}

function changes(config, { log, releases, request, bare, corrected, total, existing }) {
  const folder = basename(config.home);
  const rewritten = request.entries.length > 0 || !existing ? ["decisions.md"] : [];
  const written = [...rewritten, ...Object.keys(request.files), ...Object.keys(request.create)];
  return [
    `${total} decision log entries, into the folder ${folder} of the notes folder`,
    ...(existing ? ["the folder has records already; a note that is there stays as it is"] : []),
    ...(log !== undefined && corrected.length > 0 ? [`kept as the folder says it: ${corrected.join(", ")}`] : []),
    ...written.map((path) => `write ${path.startsWith("../") ? path.slice(3) : `${folder}/${path}`}`),
    ...(log !== undefined ? [`remove ${LOG} from the repository (${config.merge === "pr" ? "through a pull request" : `a commit on ${config.base}`})`] : []),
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

async function removeLog(config, state) {
  const { repo, base } = config;
  const pr = config.merge === "pr";
  if (pr) git(repo, "switch", "-q", "-C", BRANCH, base);
  try {
    git(repo, "rm", "-q", "--", LOG);
    git(repo, "commit", "-q", "-m", TITLE);
  } finally {
    if (pr) git(repo, "switch", "-q", base);
  }
  if (pr) await openBringOver(config, state, { branch: BRANCH, title: TITLE, body: "The decision log now lives in the notes folder, complete. This removes the old place." });
}

export async function moveRecords(config, state, { yes }) {
  const refused = refusal(config, state);
  if (refused) throw new Error(`${refused}. Nothing was changed.`);
  const plan = await planned(config);
  if (hasMoved(config.repo) && plan.log === undefined && plan.releases.length === 0) return ["These records have already moved."];
  const list = changes(config, plan);
  if (!yes) return [...list, "Nothing was changed. Run it again with --yes to do this."];
  const short = await incomplete(config, plan);
  if (short) throw new Error(`the new place is not complete: ${short}. Nothing was removed.`);
  markMoved(config.repo);
  for (const one of plan.releases) rmSync(one.old);
  if (plan.log !== undefined) await removeLog(config, state);
  return [...list, "Done."];
}
