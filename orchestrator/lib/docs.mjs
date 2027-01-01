import { existsSync } from "node:fs";
import { join } from "node:path";
import { ask, keepRun } from "./agents.mjs";
import { chosen } from "./models.mjs";
import { withOwn } from "./roles.mjs";
import { noteNo } from "./ticketlog.mjs";
import { git, portEnv, readJson, run, tail } from "./proc.mjs";
import { LOG } from "../../sensors/lib/log.mjs";
import { workDir } from "../../sensors/lib/tickets.mjs";

const OWN = "tickets/roles/docs-writer.md";
const STANDARD = "scripts/docs-standard.json";
const CHECK = ["scripts/check-docs.mjs"];
const OFF_LIMITS = ["CLAUDE.md", "docs/ADR.md", "tickets/", ".claude/", ".github/"];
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

function strayed(config, before, note) {
  const committed = git(config.repo, "diff", "--name-only", before, "HEAD").split("\n");
  const loose = git(config.repo, "status", "--porcelain").split("\n").map((line) => line.slice(3).split(" -> ").at(-1));
  return [...new Set([...committed, ...loose])].filter((path) => path && !allowed(path, note));
}

async function inspect(config, state, job, writer, before, note) {
  const outside = strayed(config, before, note);
  if (outside.length > 0) {
    git(config.repo, "reset", "-q", "--hard", before);
    git(config.repo, "clean", "-fdq");
    return writer.say("Strayed", { files: outside.join(", ") });
  }
  if (!existsSync(join(config.repo, note))) return writer.say("No note", { note });
  const dirty = git(config.repo, "status", "--porcelain");
  if (dirty !== "") return `The working tree is not clean:\n${dirty}`;
  const outcome = await run("node", CHECK, { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: portEnv(config) });
  state.saveOutput(`${job.id}-docs.txt`, `$ node ${CHECK[0]}\n${outcome.stdout}${outcome.stderr}\nexit ${outcome.code}\n`);
  if (outcome.code === 0 && !outcome.timedOut) return undefined;
  return `node ${CHECK[0]} ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}:\n${tail(outcome.stdout + outcome.stderr, 60)}`;
}

function record(config, state, job, attempt, round, model, result) {
  const log = `${job.id}-docs-writer-${attempt}-${round}.json`;
  keepRun(state, log, { ticket: job.id, role: "docs-writer", attempt, round, log, model, cwd: config.tree }, result);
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
      agent: "documentation writer",
      prompt: finding === undefined ? firstPrompt(config, job, writer, note, affected) : `${writer.say("Rejected")}\n\n${finding}`,
      ...start,
      mode: "acceptEdits",
      tools: writer.tools,
      resume: session,
      timeoutMs: config.docsTimeoutMs ?? config.verdictTimeoutMs,
      maxUsd: config.docsMaxUsd ?? config.verdictMaxUsd,
    });
    if (result.held) return { kind: "held" };
    record(config, state, job, attempt, round, start.model, result);
    if (!result.ok) return { kind: "failed", error: result.error };
    session = result.session;
    finding = await inspect(config, state, job, writer, before, note);
    if (finding === undefined) return { kind: "ok" };
    if (round < ROUNDS) noteNo(state.dir, job.id, "documentation check", finding);
  }
  return { kind: "retry", message: `The documentation still fails its check after the documentation writer tried ${ROUNDS} times. Fix the documentation so the check passes, and change nothing else:\n\n${finding}` };
}
