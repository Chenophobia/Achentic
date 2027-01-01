import { existsSync } from "node:fs";
import { join } from "node:path";
import { ask, judgePages, measured } from "./agents.mjs";
import { STANDARD, leaveNote, pagesShape, projectNotes } from "./pages.mjs";
import { ask as notesAsk } from "../../sensors/lib/notes.mjs";
import { chosen } from "./models.mjs";
import { withOwn } from "./roles.mjs";
import { git, portEnv, readJson, readText, run, tail } from "./proc.mjs";
import { LOG } from "../../sensors/lib/log.mjs";
import { workDir } from "../../sensors/lib/tickets.mjs";

const OWN = "tickets/roles/docs-writer.md";
const CHECK = ["scripts/check-docs.mjs"];
const OFF_LIMITS = ["AGENTS.md", "CLAUDE.md", "docs/ADR.md", "tickets/", ".claude/", ".github/"];
const ROUNDS = 2;

export function documented(config) {
  return existsSync(join(config.repo, STANDARD)) && existsSync(join(config.repo, CHECK[0]));
}

export function rejectsLog(repo) {
  const standard = readJson(join(repo, STANDARD));
  if (!Array.isArray(standard?.pages)) return false;
  const ignored = (standard.ignore ?? []).some((entry) => entry === LOG || (entry.endsWith("/") && LOG.startsWith(entry)));
  return !ignored && !standard.pages.some((page) => page.match === LOG);
}

export const ALLOW_LOG = `this project's ${STANDARD} rejects ${LOG}, so ticket files stay where they are; add "${LOG}" to its "ignore" list`;

function allowed(path, note) {
  if (path === note) return true;
  if (!path.endsWith(".md") || path.startsWith("docs/work/")) return false;
  return !OFF_LIMITS.some((entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry));
}

function firstPrompt(config, job, writer, note, affected) {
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
  });
}

async function affectedBy(config) {
  const outcome = await run("node", [...CHECK, "--affected", config.base], { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: portEnv(config) });
  return outcome.code === 0 ? outcome.stdout.trim() : "";
}

function strayed(config, before, note, may) {
  const committed = git(config.repo, "diff", "--name-only", before, "HEAD").split("\n");
  const loose = git(config.repo, "status", "--porcelain").split("\n").map((line) => line.trim().replace(/^\S+\s+/, "").split(" -> ").at(-1));
  return [...new Set([...committed, ...loose])].filter((path) => path && !may(path, note));
}

async function checked(config, state, job, args) {
  const outcome = await run("node", [...CHECK, ...args], { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: portEnv(config) });
  state.saveOutput(`${job.id}-docs.txt`, `$ node ${CHECK[0]}\n${outcome.stdout}${outcome.stderr}\nexit ${outcome.code}\n`);
  if (outcome.code === 0 && !outcome.timedOut) return undefined;
  return `node ${CHECK[0]} ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}:\n${tail(outcome.stdout + outcome.stderr, 60)}`;
}

async function inspect(config, state, job, writer, before, note, may = allowed) {
  const outside = strayed(config, before, note, may);
  if (outside.length > 0) {
    git(config.repo, "reset", "-q", "--hard", before);
    git(config.repo, "clean", "-fdq");
    return writer.say("Strayed", { files: outside.join(", ") });
  }
  if (!existsSync(join(config.repo, note))) return writer.say("No note", { note });
  const dirty = git(config.repo, "status", "--porcelain");
  if (dirty !== "") return `The working tree is not clean:\n${dirty}`;
  return checked(config, state, job, []);
}

function record(config, state, job, attempt, round, model, result) {
  const log = `${job.id}-docs-writer-${attempt}-${round}.json`;
  state.saveOutput(log, result.raw ?? "");
  state.recordRun({ ticket: job.id, role: "docs-writer", attempt, round, log, model, cwd: config.tree, ...measured(result) });
}

export async function document(config, state, job, attempt) {
  const writer = withOwn("docs-writer", join(config.repo, OWN));
  const start = chosen(config, job.id, "docs", writer, job.effort);
  const note = `${workDir(job.id)}/4-test/documentation.md`;
  const affected = await affectedBy(config);
  let finding;
  let session;
  for (let round = 1; round <= ROUNDS; round += 1) {
    const before = git(config.repo, "rev-parse", "HEAD");
    const result = await ask(config, {
      engine: writer.engine,
      prompt: finding === undefined ? firstPrompt(config, job, writer, note, affected) : `${writer.say("Rejected")}\n\n${finding}`,
      ...start,
      mode: "acceptEdits",
      tools: writer.tools,
      resume: session,
      timeoutMs: config.docsTimeoutMs ?? config.verdictTimeoutMs,
      maxUsd: config.docsMaxUsd ?? config.verdictMaxUsd,
    });
    record(config, state, job, attempt, round, start.model, result);
    if (!result.ok) return { kind: "failed", error: result.error };
    session = result.session;
    finding = await inspect(config, state, job, writer, before, note);
    if (finding === undefined) return { kind: "ok" };
  }
  return { kind: "retry", message: `The documentation still fails its check after the documentation writer tried ${ROUNDS} times. Fix the documentation so the check passes, and change nothing else:\n\n${finding}` };
}

const forPages = (path, note) => path === note || path === "README.md";
const lost = (away) => ({ kind: "away", error: `the notes folder is ${away}` });

async function badDraft(config, state, job, draft) {
  if (draft === undefined) return undefined;
  const { away, refused } = await notesAsk(config.home, { op: "drafted", draft: job.id });
  if (away) return { away };
  if (refused) return `The note ${refused} looks like it holds a key. Take it out.`;
  return checked(config, state, job, ["--notes", draft, "--base", config.base]);
}

function toForeman(config, state, job, note) {
  const said = readText(join(config.repo, note))?.split(/^## For the foreman[ \t]*$/m)[1]?.split(/^## /m)[0].trim();
  if (said) leaveNote(state, job.id, "The documentation writer found something for you", said);
}

export async function writePages(config, state, job, attempt, passed, again = "") {
  const writer = withOwn("docs-writer", join(config.repo, OWN));
  const note = `${workDir(job.id)}/4-test/documentation.md`;
  const folder = projectNotes(config);
  const made = folder === undefined ? {} : await notesAsk(config.home, { op: "draft", draft: job.id });
  if (made.away) return lost(made.away);
  const draft = made.dir;
  const start = git(config.repo, "rev-parse", "HEAD");
  const first = writer.say("Pages", {
    voice: writer.voice ?? writer.say("Voice"),
    standard: STANDARD,
    script: CHECK[0],
    branch: job.branch,
    base: config.base,
    ticket: job.ticket,
    design: job.design,
    report: job.report,
    saw: "SAW",
    drafted: draft === undefined ? writer.say("No drafted") : writer.say("Drafted", { draft, script: CHECK[0] }),
    offlimits: OFF_LIMITS.join(", "),
    note,
  }).replace("SAW", () => passed.text);
  const level = chosen(config, job.id, "docs", writer, job.effort);
  let finding;
  let session;
  for (let round = 1; round <= ROUNDS; round += 1) {
    const before = git(config.repo, "rev-parse", "HEAD");
    const result = await ask(config, {
      engine: writer.engine,
      prompt: finding === undefined ? [first, again].filter(Boolean).join("\n\n") : `${writer.say("Rejected")}\n\n${finding}`,
      ...level,
      mode: "acceptEdits",
      tools: writer.tools,
      resume: session,
      draft,
      timeoutMs: config.docsTimeoutMs ?? config.verdictTimeoutMs,
      maxUsd: config.docsMaxUsd ?? config.verdictMaxUsd,
    });
    record(config, state, job, attempt, round, level.model, result);
    if (!result.ok) return { kind: "failed", error: result.error };
    session = result.session;
    finding = (await inspect(config, state, job, writer, before, note, forPages)) ?? (await badDraft(config, state, job, draft));
    if (finding?.away) return lost(finding.away);
    if (finding !== undefined) continue;
    const look = await judgePages(config, { id: job.id, effort: job.effort, session: passed.judge, before: start, notes: draft });
    record(config, state, job, attempt, `${round}-look`, look.model, look);
    if (!look.ok) return { kind: "failed", error: look.error };
    if (look.verdict !== undefined && look.verdict !== "FAIL") {
      toForeman(config, state, job, note);
      return { kind: "ok" };
    }
    finding = look.text;
  }
  git(config.repo, "reset", "-q", "--hard", start);
  git(config.repo, "clean", "-fdq");
  const dropped = draft === undefined ? {} : await notesAsk(config.home, { op: "drop", draft: job.id });
  if (dropped.away) return lost(dropped.away);
  leaveNote(state, job.id, "Merged without new pages", `The documentation writer tried ${ROUNDS} times and the pages were still wrong:\n\n${finding}`);
  return { kind: "ok", left: true };
}

export async function freshNotes(config, state, job, attempt, passed) {
  if (projectNotes(config) === undefined || !pagesShape(config.repo)) return { kind: "ok" };
  const { ids = [] } = await notesAsk(config.home, { op: "drafts" });
  if (!ids.includes(job.id)) return { kind: "ok" };
  const { files, base } = await notesAsk(config.home, { op: "drafted", draft: job.id });
  const { conflicts } = await notesAsk(config.home, { op: "rebase", draft: job.id });
  if (conflicts === undefined) return { kind: "ok" };
  const writer = withOwn("docs-writer", join(config.repo, OWN));
  const earlier = conflicts.map((name) => `--- ${name}\n${files[name]}`).join("\n");
  const start = git(config.repo, "rev-parse", "HEAD");
  const written = await writePages(config, state, job, attempt, passed, `${writer.say("Again", { files: conflicts.join(", ") })}\n\n${earlier}`);
  if (written.kind === "ok" && !written.left) return written;
  git(config.repo, "reset", "-q", "--hard", start);
  git(config.repo, "clean", "-fdq");
  const restored = await notesAsk(config.home, { op: "restore", draft: job.id, base, files });
  return restored.away ? lost(restored.away) : { kind: "failed", error: written.error ?? "the pages were still wrong" };
}
