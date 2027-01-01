import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WRITER_TOOLS, ask, measured } from "./agents.mjs";
import { readLens } from "./lenses.mjs";
import { effortFor } from "./models.mjs";
import { git, portEnv, readJson, run, tail } from "./proc.mjs";
import { LOG } from "../../sensors/lib/log.mjs";
import { workDir } from "../../sensors/lib/tickets.mjs";

const BUILT_IN = join(dirname(fileURLToPath(import.meta.url)), "../roles/docs-writer.md");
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

function roleFor(config) {
  const own = join(config.repo, OWN);
  return readLens(existsSync(own) ? own : BUILT_IN);
}

function allowed(path, note) {
  if (path === note) return true;
  if (!path.endsWith(".md") || path.startsWith("docs/work/")) return false;
  return !OFF_LIMITS.some((entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry));
}

function firstPrompt(config, job, role, note, affected) {
  return [
    "You are the documentation writer for this repository. You did not write the change on this branch, and you write no code.",
    role.focus,
    `The standard is ${STANDARD}: read it first. It names every page this repository may have, the sections of each kind of page in order, the front matter and the writing rules.`,
    `node ${CHECK[0]} checks the documentation against it and must exit 0 when you finish.`,
    `The change is branch ${job.branch} compared with ${config.base} (ticket: ${job.ticket}); the checkout is already on that branch.`,
    `Read the ticket, ${job.design}, ${job.report} and git diff ${config.base}...HEAD.`,
    affected === "" ? "No page lists a file this change touched in its sources." : `These pages list files this change touched in their sources; reread each against the code:\n${affected}\n`,
    "Bring the documentation in line with the code as it stands on this branch: correct every page the change made untrue; add one line under Unreleased in CHANGELOG.md when the change alters what a user sees, ending with the ticket id;",
    "add a how-to or reference page when the change creates a task or a setting, with the files it describes in sources, and list it in docs/README.md. If nothing needs to change, change no page.",
    `You may create, edit, move and delete Markdown files only, and never ${OFF_LIMITS.join(", ")} or another ticket's notes under docs/work/.`,
    `Write ${note} (under 30 lines) with three sections: Changed (each page and why, or that nothing needed to change and why), Evidence (the file or command behind each statement you wrote), Not verified. If CLAUDE.md should change, say what and why under Changed; a person makes that edit.`,
    "Commit on this branch. Do not switch branches and do not push. Leave the working tree clean. Stop every process you start.",
  ].join(" ");
}

function fixPrompt(finding) {
  return ["The orchestrator checked your documentation and rejected it. Fix what is below under the same rules, commit, and leave the working tree clean.", "", finding].join("\n");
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

async function inspect(config, state, job, before, note) {
  const outside = strayed(config, before, note);
  if (outside.length > 0) {
    git(config.repo, "reset", "-q", "--hard", before);
    git(config.repo, "clean", "-fdq");
    return `You changed files a documentation writer may not touch, so all of your work was discarded: ${outside.join(", ")}. Do the documentation again without them.`;
  }
  if (!existsSync(join(config.repo, note))) return `Your note is missing; write and commit it: ${note}`;
  const dirty = git(config.repo, "status", "--porcelain");
  if (dirty !== "") return `The working tree is not clean:\n${dirty}`;
  const outcome = await run("node", CHECK, { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: portEnv(config) });
  state.saveOutput(`${job.id}-docs.txt`, `$ node ${CHECK[0]}\n${outcome.stdout}${outcome.stderr}\nexit ${outcome.code}\n`);
  if (outcome.code === 0 && !outcome.timedOut) return undefined;
  return `node ${CHECK[0]} ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}:\n${tail(outcome.stdout + outcome.stderr, 60)}`;
}

function record(config, state, job, attempt, round, model, result) {
  const log = `${job.id}-docs-writer-${attempt}-${round}.json`;
  state.saveOutput(log, result.raw ?? "");
  state.recordRun({ ticket: job.id, role: "docs-writer", attempt, round, log, model, cwd: config.tree, ...measured(result) });
}

export async function document(config, state, job, attempt) {
  const role = roleFor(config);
  const model = role.model ?? config.docsModel ?? config.builderModel;
  const note = `${workDir(job.id)}/4-test/documentation.md`;
  const affected = await affectedBy(config);
  let finding;
  let session;
  for (let round = 1; round <= ROUNDS; round += 1) {
    const before = git(config.repo, "rev-parse", "HEAD");
    const result = await ask(config, {
      engine: role.engine,
      prompt: finding === undefined ? firstPrompt(config, job, role, note, affected) : fixPrompt(finding),
      model,
      effort: effortFor(config, "docs", job.effort),
      mode: "acceptEdits",
      tools: WRITER_TOOLS,
      resume: session,
      timeoutMs: config.docsTimeoutMs ?? config.verdictTimeoutMs,
      maxUsd: config.docsMaxUsd ?? config.verdictMaxUsd,
    });
    if (result.held) return { kind: "held" };
    record(config, state, job, attempt, round, model, result);
    if (!result.ok) return { kind: "failed", error: result.error };
    session = result.session;
    finding = await inspect(config, state, job, before, note);
    if (finding === undefined) return { kind: "ok" };
  }
  return { kind: "retry", message: `The documentation still fails its check after the documentation writer tried ${ROUNDS} times. Fix the documentation so the check passes, and change nothing else:\n\n${finding}` };
}
