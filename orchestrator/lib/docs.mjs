import { existsSync } from "node:fs";
import { join } from "node:path";
import { ask, judgePages, measured } from "./agents.mjs";
import { CHECK, STANDARD, leaveNote, pageCheck, pagesShape, projectNotes } from "./pages.mjs";
import { ask as notesAsk } from "../../sensors/lib/notes.mjs";
import { chosen } from "./models.mjs";
import { withOwn } from "./roles.mjs";
import { LIMIT } from "./limits.mjs";
import { git, loosePaths, portEnv, quietGit, readJson, readText, run } from "./proc.mjs";
import { LOG } from "../../sensors/lib/log.mjs";
import { workDir } from "../../sensors/lib/tickets.mjs";

const OWN = "tickets/roles/docs-writer.md";
const OFF_LIMITS = ["AGENTS.md", "CLAUDE.md", "docs/ADR.md", "tickets/", ".claude/", ".github/"];
const ROUNDS = 2;
export const VOID = "Verifier changed the repository; its verdict is void";

export function documented(config) {
  return existsSync(join(config.repo, STANDARD)) && existsSync(join(config.repo, CHECK));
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
    script: CHECK,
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
  const outcome = await run("node", [CHECK, "--affected", config.base], { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: portEnv(config) });
  return outcome.code === 0 ? outcome.stdout.trim() : "";
}

function strayed(config, before, note, may) {
  const committed = git(config.repo, "diff", "--name-only", before, "HEAD").split("\n");
  return [...new Set([...committed, ...loosePaths(config.repo)])].filter((path) => path && !may(path, note));
}

async function checked(config, state, job, args) {
  const { output, code, failure } = await pageCheck(config, args);
  state.saveOutput(`${job.id}-docs.txt`, `$ node ${CHECK}\n${output}\nexit ${code}\n`);
  return failure;
}

async function inspect(config, state, job, writer, before, note, may = allowed) {
  const outside = strayed(config, before, note, may);
  if (outside.length > 0) {
    discard(config.repo, before);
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

const unaccepted = (id) => `refs/achentic/unaccepted/${id}`;

function discard(repo, to) {
  git(repo, "reset", "-q", "--hard", to);
  git(repo, "clean", "-fdq");
}

export function discardUnaccepted(config, id) {
  const from = quietGit(config.repo, "rev-parse", "--verify", "-q", unaccepted(id));
  if (from === undefined) return undefined;
  git(config.repo, "update-ref", "-d", unaccepted(id));
  if (quietGit(config.repo, "merge-base", "--is-ancestor", from, "HEAD") === undefined) return undefined;
  discard(config.repo, from);
  return from;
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

export async function writePages(config, state, job, attempt, passed, { again = "", ready } = {}) {
  const writer = withOwn("docs-writer", join(config.repo, OWN));
  const note = `${workDir(job.id)}/4-test/documentation.md`;
  const folder = projectNotes(config);
  const made = ready ?? (folder === undefined ? {} : await notesAsk(config.home, { op: "draft", draft: job.id }));
  if (made.away) return lost(made.away);
  const draft = made.dir;
  const start = git(config.repo, "rev-parse", "HEAD");
  const first = writer.say("Pages", {
    voice: writer.voice ?? writer.say("Voice"),
    standard: STANDARD,
    script: CHECK,
    branch: job.branch,
    base: config.base,
    ticket: job.ticket,
    design: job.design,
    report: job.report,
    saw: "SAW",
    drafted: draft === undefined ? writer.say("No drafted") : writer.say("Drafted", { draft, script: CHECK }),
    offlimits: OFF_LIMITS.join(", "),
    note,
  }).replace("SAW", () => passed.text);
  const level = chosen(config, job.id, "docs", writer, job.effort);
  git(config.repo, "update-ref", unaccepted(job.id), start);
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
    if (!result.ok && LIMIT.test(result.error)) return { kind: "failed", error: result.error };
    if (!result.ok) {
      finding = `The documentation writer's run failed: ${result.error}`;
      break;
    }
    session = result.session;
    finding = (await inspect(config, state, job, writer, before, note, forPages)) ?? (await badDraft(config, state, job, draft));
    if (finding?.away) return lost(finding.away);
    if (finding !== undefined) continue;
    const look = await judgePages(config, { id: job.id, effort: job.effort, session: passed.judge, before: start, notes: draft });
    record(config, state, job, attempt, `${round}-look`, look.model, look);
    if (look.moved) return { kind: "block", message: VOID };
    if (!look.ok && LIMIT.test(look.error)) return { kind: "failed", error: look.error };
    if (!look.ok) {
      finding = `The judge's look at the pages failed: ${look.error}`;
      break;
    }
    if (look.verdict !== undefined && look.verdict !== "FAIL") {
      toForeman(config, state, job, note);
      git(config.repo, "update-ref", "-d", unaccepted(job.id));
      return { kind: "ok" };
    }
    finding = look.text;
  }
  discardUnaccepted(config, job.id);
  const dropped = draft === undefined ? {} : await notesAsk(config.home, { op: "drop", draft: job.id });
  if (dropped.away) return lost(dropped.away);
  if (!again) leaveNote(state, job.id, "Merged without new pages", `The pages were not accepted, so the code merges without them:\n\n${finding}`);
  return { kind: "ok", left: finding };
}

export async function freshNotes(config, state, job, attempt, passed) {
  if (projectNotes(config) === undefined || !pagesShape(config.repo)) return { kind: "ok" };
  const { ids = [] } = await notesAsk(config.home, { op: "drafts" });
  if (!ids.includes(job.id)) return { kind: "ok" };
  const { files, base } = await notesAsk(config.home, { op: "drafted", draft: job.id });
  const rebased = await notesAsk(config.home, { op: "rebase", draft: job.id });
  if (rebased.away) return lost(rebased.away);
  const { conflicts } = rebased;
  if (conflicts.length === 0) return { kind: "ok" };
  const writer = withOwn("docs-writer", join(config.repo, OWN));
  const earlier = conflicts.map((name) => `--- ${name}\n${files[name]}`).join("\n");
  const start = git(config.repo, "rev-parse", "HEAD");
  const written = await writePages(config, state, job, attempt, passed, { again: `${writer.say("Again", { files: conflicts.join(", ") })}\n\n${earlier}`, ready: rebased });
  if (written.kind === "ok" && !written.left) return written;
  const why = written.left ?? written.message ?? written.error;
  leaveNote(state, job.id, "A note holds both texts", `Another ticket changed the same sentence, and the rewrite was not accepted. Both texts are merged, so read ${conflicts.join(", ")}.\n\n${why}`);
  discard(config.repo, start);
  const restored = await notesAsk(config.home, { op: "restore", draft: job.id, base, files });
  return restored.away ? lost(restored.away) : { kind: "failed", error: why };
}
