import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WRITER_TOOLS, ask, measured } from "./agents.mjs";
import { onlyRecords } from "./closing.mjs";
import { readLens } from "./lenses.mjs";
import { LIMIT } from "./limits.mjs";
import { effortFor } from "./models.mjs";
import { changedFiles, git, portEnv, readJson, readText, run, tail } from "./proc.mjs";
import { LOG } from "../../sensors/lib/log.mjs";
import { workDir } from "../../sensors/lib/tickets.mjs";

const BUILT_IN = join(dirname(fileURLToPath(import.meta.url)), "../roles/docs-writer.md");
const OWN = "tickets/roles/docs-writer.md";
const STANDARD = "scripts/docs-standard.json";
const CHECK = ["scripts/check-docs.mjs"];
const OFF_LIMITS = ["CLAUDE.md", "AGENTS.md", "SKILL.md", "docs/ADR.md", "tickets/", ".claude/", ".cursor/", ".github/"];
const ROUNDS = 2;
const SEEN_LIMIT = 8000;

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

export const noteFor = (job) => `${workDir(job.id)}/4-test/documentation.md`;

function roleFor(config) {
  const own = join(config.repo, OWN);
  return readLens(existsSync(own) ? own : BUILT_IN);
}

export function isGuidePage(path) {
  if (!path.endsWith(".md") || path.startsWith("docs/work/")) return false;
  return !OFF_LIMITS.some((entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry || path.endsWith(`/${entry}`)));
}

export const isCode = (path) => !onlyRecords([path]) && !isGuidePage(path);

function firstPrompt(config, job, role, note, affected, seen) {
  return [
    "You are the documentation writer for this repository. You did not write the change on this branch, and you write no code.",
    role.focus,
    `The standard is ${STANDARD}: read it first. It names every page this repository may have, the sections of each kind of page in order, the front matter and the writing rules.`,
    `node ${CHECK[0]} checks the documentation against it and must exit 0 when you finish.`,
    `The change is branch ${job.branch} compared with ${config.base} (ticket: ${job.ticket}); the checkout is already on that branch. A judge has passed the code, so it no longer changes.`,
    `Read the ticket, ${job.design}, ${job.report} and git diff ${config.base}...HEAD.`,
    affected === "" ? "No page lists a file this change touched in its sources." : `These pages list files this change touched in their sources; reread each against the code:\n${affected}\n`,
    "Write only when something changed that matters: you use the app in a different way than before; a feature is new, is gone, or is connected to another feature than before; or a page now says something that is not true. When none of these holds, change no page: a new colour or a small repair changes none.",
    "When one holds: correct every page the change made untrue; add one line under Unreleased in CHANGELOG.md when the change alters what a user sees, ending with the ticket id;",
    "add a how-to or reference page when the change creates a task or a setting, with the files it describes in sources, and list it in docs/README.md.",
    `You may create, edit, move and delete Markdown files only, and never ${OFF_LIMITS.join(", ")} or another ticket's notes under docs/work/.`,
    `Write ${note} (under 30 lines) with three sections: Changed (each page and why, or that nothing needed to change and why), Evidence (the file or command behind each statement you wrote), Not verified.`,
    "If CLAUDE.md or AGENTS.md is out of date, or you see a fault in the code, do not edit it and do not fix it: say so in a fourth section headed For the owner, and write on. Leave that section out otherwise.",
    "Commit on this branch. Do not switch branches and do not push. Leave the working tree clean. Stop every process you start.",
    `\n\nWhat the judge saw in the running app:\n${seen.slice(0, SEEN_LIMIT)}`,
  ].join(" ");
}

function fixPrompt(finding) {
  return ["The orchestrator checked your documentation and rejected it. Fix what is below under the same rules, commit, and leave the working tree clean.", "", finding].join("\n");
}

async function affectedBy(config) {
  const outcome = await run("node", [...CHECK, "--affected", config.base], { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: portEnv(config) });
  return outcome.code === 0 ? outcome.stdout.trim() : "";
}

export function beyondPages(repo, since, note) {
  const committed = git(repo, "diff", "--name-only", since, "HEAD").split("\n");
  const loose = git(repo, "status", "--porcelain").split("\n").map((line) => line.slice(3).split(" -> ").at(-1));
  return [...new Set([...committed, ...loose])].filter((path) => path && path !== note && !isGuidePage(path));
}

export function dropDraft(repo, since) {
  git(repo, "reset", "-q", "--hard", since);
  git(repo, "clean", "-fdq");
}

function brokenCommands(repo, pages) {
  const scripts = readJson(join(repo, "package.json"))?.scripts ?? {};
  return pages.flatMap((page) => {
    const blocks = [...(readText(join(repo, page)) ?? "").matchAll(/^```(?:sh|bash|shell|zsh|console)\b[^\n]*\n([\s\S]*?)^```/gm)];
    return blocks.flatMap((block) => block[1].split("\n")).flatMap((line) => {
      const script = line.match(/\bnpm run ([\w:.-]+)/)?.[1];
      const file = line.match(/(?:^|&&|;)\s*(?:node|sh|bash)\s+(?:--[\w-]+\s+)*([\w./-]+\.(?:mjs|cjs|js|ts|sh))\b/)?.[1];
      return [
        ...(script !== undefined && !(script in scripts) ? [`${page}: "npm run ${script}" is not a script in package.json`] : []),
        ...(file !== undefined && !existsSync(join(repo, file)) ? [`${page}: the command names ${file}, which does not exist`] : []),
      ];
    });
  });
}

const pagesSince = (repo, since) => changedFiles(repo, since, "HEAD").filter(isGuidePage);

async function inspect(config, state, job, { before, start, note }) {
  const outside = beyondPages(config.repo, before, note);
  if (outside.length > 0) {
    dropDraft(config.repo, before);
    return `You changed files a documentation writer may not touch, so all of your work was discarded: ${outside.join(", ")}. Do the documentation again without them.`;
  }
  if (!existsSync(join(config.repo, note))) return `Your note is missing; write and commit it: ${note}`;
  const dirty = git(config.repo, "status", "--porcelain");
  if (dirty !== "") return `The working tree is not clean:\n${dirty}`;
  const outcome = await run("node", CHECK, { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: portEnv(config) });
  state.saveOutput(`${job.id}-docs.txt`, `$ node ${CHECK[0]}\n${outcome.stdout}${outcome.stderr}\nexit ${outcome.code}\n`);
  if (outcome.code !== 0 || outcome.timedOut) return `node ${CHECK[0]} ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}:\n${tail(outcome.stdout + outcome.stderr, 60)}`;
  const broken = brokenCommands(config.repo, pagesSince(config.repo, start));
  return broken.length === 0 ? undefined : `Commands in the pages you changed do not work:\n${broken.join("\n")}`;
}

function record(config, state, job, attempt, round, model, result) {
  const log = `${job.id}-docs-writer-${attempt}-${round}.json`;
  state.saveOutput(log, result.raw ?? "");
  state.recordRun({ ticket: job.id, role: "docs-writer", attempt, round, log, model, cwd: config.tree, ...measured(result) });
}

function forOwner(repo, note) {
  return (readText(join(repo, note)) ?? "").split(/^## For the owner[ \t]*$/m)[1]?.split(/^## /m)[0].trim();
}

export async function document(config, state, job, attempt, { seen, look }) {
  const role = roleFor(config);
  const model = role.model ?? config.docsModel ?? "sonnet";
  const note = noteFor(job);
  const start = git(config.repo, "rev-parse", "HEAD");
  const affected = await affectedBy(config);
  let finding;
  let session;
  for (let round = 1; round <= ROUNDS; round += 1) {
    const before = git(config.repo, "rev-parse", "HEAD");
    const result = await ask(config, {
      engine: role.engine,
      prompt: session === undefined ? firstPrompt(config, job, role, note, affected, seen) : fixPrompt(finding),
      model,
      effort: effortFor(config, "docs", job.effort),
      mode: "acceptEdits",
      tools: WRITER_TOOLS,
      resume: session,
      timeoutMs: config.docsTimeoutMs ?? config.verdictTimeoutMs,
      maxUsd: config.docsMaxUsd ?? config.verdictMaxUsd,
    });
    record(config, state, job, attempt, round, model, result);
    if (!result.ok && LIMIT.test(result.error)) return { kind: "failed", error: result.error };
    if (!result.ok) {
      dropDraft(config.repo, before);
      finding = `The documentation writer run failed: ${result.error}`;
      session = undefined;
      continue;
    }
    session = result.session;
    finding = await inspect(config, state, job, { before, start, note });
    if (finding !== undefined) continue;
    const pages = pagesSince(config.repo, start);
    const said = pages.length === 0 ? { ok: true } : await look(pages, start, round);
    if (said.kind === "failed") return said;
    if (said.ok) return { kind: "ok", forOwner: forOwner(config.repo, note) };
    finding = said.finding;
    if (said.unseen) break;
  }
  const words = forOwner(config.repo, note);
  dropDraft(config.repo, start);
  return { kind: "ok", dropped: finding, forOwner: words };
}
