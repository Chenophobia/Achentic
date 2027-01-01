import { existsSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ask, choiceIn, keepRun } from "./agents.mjs";
import { onlyRecords } from "./closing.mjs";
import { LIMIT } from "./limits.mjs";
import { chosen } from "./models.mjs";
import { CHECK, STANDARD, leaveNote, pageCheck, pagesShape, projectNotes } from "./pages.mjs";
import { changedFiles, git, portEnv, readJson, readText, run } from "./proc.mjs";
import { withOwn } from "./roles.mjs";
import { noteNo } from "./ticketlog.mjs";
import { LOG } from "../../sensors/lib/log.mjs";
import { ask as notesAsk } from "../../sensors/lib/notes.mjs";
import { workDir } from "../../sensors/lib/tickets.mjs";

const OWN = "tickets/roles/docs-writer.md";
const GUIDE_PAGE = /^(?:docs\/.*|(?:.*\/)?(?:README|CHANGELOG))\.md$/;
const OFF_LIMITS = ["CLAUDE.md", "AGENTS.md", "SKILL.md", "docs/ADR.md", "tickets/", "orchestrator/roles/", ".claude/", ".cursor/", ".github/"];
const ROUNDS = 2;
const SEEN_LIMIT = 8000;

export function documented(config) {
  return existsSync(join(config.repo, STANDARD)) && existsSync(join(config.repo, CHECK));
}

export function accepts(repo, path) {
  const standard = readJson(join(repo, STANDARD));
  if (!Array.isArray(standard?.pages)) return true;
  const under = (entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry);
  const direct = path.startsWith("docs/") && path.split("/").length === 2;
  return (standard.ignore ?? []).some(under) || standard.pages.some(({ match }) => under(match) && !(direct && match.endsWith("/")));
}

export const rejectsLog = (repo) => !accepts(repo, LOG);

export const ALLOW_LOG = `this project's ${STANDARD} rejects ${LOG}, so ticket files stay where they are; add "${LOG}" to its "ignore" list`;

export const noteFor = (job) => `${workDir(job.id)}/4-test/documentation.md`;

export function isGuidePage(path) {
  if (!GUIDE_PAGE.test(path) || path.startsWith("docs/work/")) return false;
  return !OFF_LIMITS.some((entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry || path.endsWith(`/${entry}`)));
}

export const isCode = (path) => !onlyRecords([path]) && !isGuidePage(path);

function firstPrompt(config, job, writer, note, affected, seen) {
  return writer.say("", {
    voice: writer.voice ?? writer.say("Voice"),
    standard: STANDARD,
    script: CHECK[0],
    branch: job.branch,
    base: config.base,
    ticket: job.ticket,
    design: job.design,
    report: job.report,
    affected: affected === "" ? writer.say("Unaffected") : `${writer.say("Affected")}\n${affected}\n`,
    offlimits: OFF_LIMITS.join(", "),
    note,
    seen: `\n\n${writer.say("Seen")}\n${seen.slice(0, SEEN_LIMIT)}`,
  });
}

async function affectedBy(config) {
  const outcome = await run("node", [CHECK, "--affected", config.base], { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: portEnv(config) });
  return outcome.code === 0 ? outcome.stdout.trim() : "";
}

export function beyondPages(repo, since, note) {
  const loose = git(repo, "ls-files", "--others", "--exclude-standard").split("\n");
  const touched = [...changedFiles(repo, since, "HEAD"), ...changedFiles(repo, "HEAD"), ...loose];
  return [...new Set(touched)].filter((path) => path && path !== note && !isGuidePage(path));
}

export function dropDraft(repo, since) {
  git(repo, "reset", "-q", "--hard", since);
  git(repo, "clean", "-fdq");
}

function foldersFor(repo, page, lines) {
  let at = repo;
  const folders = [repo, join(repo, dirname(page))];
  for (const [, to] of lines.join("\n").matchAll(/(?:\bcd|--prefix)[ =]+["']?([\w./@-]+)/g)) {
    at = resolve(at, to);
    folders.push(at, resolve(repo, to));
  }
  return folders;
}

export function brokenCommands(repo, pages) {
  return pages.flatMap((page) => {
    const blocks = [...(readText(join(repo, page)) ?? "").matchAll(/^[ \t]*(`{3,}|~{3,})[ \t]*(?:sh|bash|shell|zsh|console)\b[^\n]*\n([\s\S]*?)^[ \t]*\1/gm)];
    const lines = blocks.flatMap((block) => block[2].split("\n"));
    const folders = foldersFor(repo, page, lines);
    const known = (script) => folders.some((folder) => Object.hasOwn(readJson(join(folder, "package.json"))?.scripts ?? {}, script));
    return lines.flatMap((line) => {
      const script = /\s(?:-w|--workspaces?)\b/.test(line) ? undefined : line.match(/\bnpm run (?:-[\w-]+ )*([\w:.][\w:.-]*)/)?.[1];
      const file = line.match(/(?:^|&&|;)\s*(?:(?:node|sh|bash)\s+(?:--[\w-]+\s+)*|(?=\.\/))([\w./-]+\.(?:mjs|cjs|js|ts|sh))\b/)?.[1];
      return [
        ...(script !== undefined && !known(script) ? [`${page}: "npm run ${script}" is not a script in package.json`] : []),
        ...(file !== undefined && !folders.some((folder) => existsSync(resolve(folder, file))) ? [`${page}: the command names ${file}, which does not exist`] : []),
      ];
    });
  });
}

const pagesSince = (repo, since) => changedFiles(repo, since, "HEAD").filter(isGuidePage);

async function checked(config, state, job, args) {
  const { output, code, failure } = await pageCheck(config, args);
  state.saveOutput(`${job.id}-docs.txt`, `$ node ${CHECK}\n${output}\nexit ${code}\n`);
  return failure;
}

async function readDraft(config, state, job, draft) {
  if (draft === undefined) return { changed: [] };
  const { away, refused, files, base } = await notesAsk(config.home, { op: "drafted", draft: `${job.id}.next` });
  if (away) return { away };
  if (refused) return { changed: [], finding: `The note ${refused} looks like it holds a key. Take it out.` };
  const changed = Object.keys({ ...base, ...files }).filter((name) => files[name] !== base[name]);
  return { changed, finding: await checked(config, state, job, ["--notes", draft, "--base", config.base]) };
}

function pagesPrompt(config, job, writer, note, seen, draft) {
  const drafted = draft === undefined ? writer.say("No drafted") : writer.say("Drafted", { draft, script: CHECK });
  const values = { voice: writer.voice ?? writer.say("Voice"), standard: STANDARD, script: CHECK, branch: job.branch, base: config.base, ticket: job.ticket, design: job.design, report: job.report, drafted, offlimits: OFF_LIMITS.join(", "), note, saw: "SAW" };
  return writer.say("Pages", values).replace("SAW", () => seen);
}

async function inspect(config, state, job, writer, { before, start, note }) {
  const outside = beyondPages(config.repo, before, note);
  if (outside.length > 0) {
    dropDraft(config.repo, before);
    return writer.say("Strayed", { files: outside.join(", ") });
  }
  if (!existsSync(join(config.repo, note))) return writer.say("No note", { note });
  const dirty = git(config.repo, "status", "--porcelain");
  if (dirty !== "") return `The working tree is not clean:\n${dirty}`;
  const failure = await checked(config, state, job, []);
  if (failure !== undefined) return failure;
  const broken = brokenCommands(config.repo, pagesSince(config.repo, start));
  return broken.length === 0 ? undefined : `Commands in the pages you changed do not work:\n${broken.join("\n")}`;
}

function record(config, state, job, attempt, round, model, result) {
  const log = `${job.id}-docs-writer-${attempt}-${round}.json`;
  keepRun(state, log, { ticket: job.id, role: "docs-writer", attempt, round, log, model, cwd: config.tree }, result);
}

function forOwner(repo, note) {
  return (readText(join(repo, note)) ?? "").split(/^## For the owner[ \t]*$/m)[1]?.split(/^## /m)[0].trim();
}

const lost = (away) => ({ kind: "away", error: `the notes folder is ${away}` });

export async function document(config, state, job, attempt, asked) {
  const start = git(config.repo, "rev-parse", "HEAD");
  const written = await write(config, state, job, attempt, asked, start);
  if (written.kind !== "ok") dropDraft(config.repo, start);
  return written;
}

export async function writerRounds(config, writer, { task, how, draft, timeoutMs, maxUsd }, settle) {
  let finding;
  let session;
  for (let round = 1; round <= ROUNDS; round += 1) {
    const before = git(config.repo, "rev-parse", "HEAD");
    const prompt = session === undefined ? task : `${writer.say("Rejected")}\n\n${finding}`;
    const result = await ask(config, { engine: writer.engine, agent: "documentation writer", prompt, ...how, mode: "acceptEdits", tools: writer.tools, resume: session, draft, timeoutMs, maxUsd });
    const step = await settle(result, { round, before });
    if ("done" in step) return step;
    ({ finding, session } = step);
    if (step.stop) break;
  }
  return { finding };
}

const writerLimits = (config) => ({ timeoutMs: config.docsTimeoutMs ?? config.verdictTimeoutMs, maxUsd: config.docsMaxUsd ?? config.verdictMaxUsd });

async function write(config, state, job, attempt, { seen, look }, start) {
  const shaped = pagesShape(config.repo);
  const made = projectNotes(config) !== undefined && shaped ? await notesAsk(config.home, { op: "draft", draft: `${job.id}.next`, from: job.id }) : {};
  if (made.away && !job.breaking) return lost(made.away);
  const draft = made.dir;
  const writer = withOwn("docs-writer", join(config.repo, OWN));
  const how = chosen(config, job.id, "docs", writer, job.effort);
  const note = noteFor(job);
  const task = shaped ? pagesPrompt(config, job, writer, note, seen, draft) : firstPrompt(config, job, writer, note, await affectedBy(config), seen);
  const said = await writerRounds(config, writer, { task, how, draft, ...writerLimits(config) }, async (result, { round, before }) => {
    if (result.held) return { done: { kind: "held" } };
    record(config, state, job, attempt, round, how.model, result);
    if (!result.ok && LIMIT.test(result.error)) return { done: { kind: "failed", error: result.error } };
    const question = result.ok ? choiceIn(result.text) : undefined;
    if (question) return { done: { kind: "asks", choice: { who: "documentation writer", question, known: result.text } } };
    const rejected = (who, finding, more) => {
      noteNo(state.dir, job.id, who, finding);
      return { finding, session: result.session, ...more };
    };
    if (!result.ok) {
      dropDraft(config.repo, before);
      return rejected("documentation writer", `The documentation writer run failed: ${result.error}`, { session: undefined });
    }
    const finding = await inspect(config, state, job, writer, { before, start, note });
    const notes = finding === undefined ? await readDraft(config, state, job, draft) : { changed: [] };
    if (notes.away) return { done: lost(notes.away) };
    if ((finding ?? notes.finding) !== undefined) return rejected("documentation check", finding ?? notes.finding);
    const pages = [...pagesSince(config.repo, start), ...notes.changed.map((name) => `${draft}/${name}`)];
    const looked = pages.length === 0 ? { ok: true } : await look(pages, start, round, notes.changed.length > 0 ? draft : undefined);
    if (looked.kind !== undefined) return { done: looked };
    if (!looked.ok) return rejected("judge, on the pages", looked.finding, { stop: looked.unseen });
    const accepted = draft === undefined ? {} : await notesAsk(config.home, { op: "accept", draft: job.id });
    return { done: accepted.away ? lost(accepted.away) : { kind: "ok", forOwner: forOwner(config.repo, note), unwritten: made.away !== undefined } };
  });
  if ("done" in said) return said.done;
  const words = forOwner(config.repo, note);
  dropDraft(config.repo, start);
  return { kind: "ok", dropped: said.finding, forOwner: words };
}

async function laterTask(config, writer, id, ticket, clash, draft) {
  if (clash === undefined) return `${writer.say("Missed", { ticket: id, draft, script: CHECK })}\n\n${ticket}`;
  const { files = {} } = await notesAsk(config.home, { op: "drafted", draft: id });
  const earlier = clash.map((name) => `--- ${name}\n${files[name]}`).join("\n");
  return `${writer.say("Again", { ticket: id, files: clash.join(", "), draft, script: CHECK })}\n\n${earlier}`;
}

export async function writeLater(config, state, item, clash) {
  const id = item.later ?? item.entry.id;
  const made = await notesAsk(config.home, { op: "draft", draft: `${id}.next`, from: id });
  if (made.away) return undefined;
  const writer = withOwn("docs-writer", join(config.repo, OWN));
  const how = chosen(config, id, "docs", writer);
  const task = await laterTask(config, writer, id, item.ticket, clash, made.dir);
  const tree = join(state.dir, "worktrees", `${id}.pages`);
  rmSync(tree, { recursive: true, force: true });
  git(config.repo, "worktree", "prune");
  git(config.repo, "worktree", "add", "-q", "--detach", tree, config.base);
  const there = { ...config, repo: tree, tree, ticket: id, writable: [] };
  let said;
  try {
    said = await writerRounds(there, writer, { task, how, draft: made.dir, ...writerLimits(config) }, async (result, { round }) => {
      if (result.held || (!result.ok && LIMIT.test(result.error))) return { done: undefined };
      record(there, state, { id }, 0, `later-${round}`, how.model, result);
      const read = result.ok ? await readDraft(there, state, { id }, made.dir) : { finding: `The documentation writer run failed: ${result.error}` };
      if (read.away) return { done: undefined };
      if (read.finding !== undefined) return { finding: read.finding, session: result.ok ? result.session : undefined };
      const accepted = await notesAsk(config.home, { op: "accept", draft: id });
      return { done: accepted.away ? undefined : {} };
    });
  } finally {
    git(config.repo, "worktree", "remove", "--force", tree);
  }
  if ("done" in said) return said.done;
  const { finding } = said;
  if (clash === undefined) leaveNote(state, id, "Merged without notes", `It was built while the notes folder was away, and its notes were not accepted later:\n\n${finding}`);
  else leaveNote(state, id, "A note holds both texts", `Another ticket changed the same sentence, and the rewrite was not accepted. Both texts are kept, so read ${clash.join(", ")}.\n\n${finding}`);
  return { union: true };
}
