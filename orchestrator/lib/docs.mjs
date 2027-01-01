import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ask, keepRun } from "./agents.mjs";
import { onlyRecords } from "./closing.mjs";
import { LIMIT } from "./limits.mjs";
import { chosen } from "./models.mjs";
import { changedFiles, git, portEnv, readJson, readText, run, tail } from "./proc.mjs";
import { withOwn } from "./roles.mjs";
import { noteNo } from "./ticketlog.mjs";
import { LOG } from "../../sensors/lib/log.mjs";
import { workDir } from "../../sensors/lib/tickets.mjs";

const OWN = "tickets/roles/docs-writer.md";
const STANDARD = "scripts/docs-standard.json";
const CHECK = ["scripts/check-docs.mjs"];
const GUIDE_PAGE = /^(?:docs\/.*|(?:.*\/)?(?:README|CHANGELOG))\.md$/;
const OFF_LIMITS = ["CLAUDE.md", "AGENTS.md", "SKILL.md", "docs/ADR.md", "tickets/", "orchestrator/roles/", ".claude/", ".cursor/", ".github/"];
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
  const outcome = await run("node", [...CHECK, "--affected", config.base], { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: portEnv(config) });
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

async function inspect(config, state, job, writer, { before, start, note }) {
  const outside = beyondPages(config.repo, before, note);
  if (outside.length > 0) {
    dropDraft(config.repo, before);
    return writer.say("Strayed", { files: outside.join(", ") });
  }
  if (!existsSync(join(config.repo, note))) return writer.say("No note", { note });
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
  keepRun(state, log, { ticket: job.id, role: "docs-writer", attempt, round, log, model, cwd: config.tree }, result);
}

function forOwner(repo, note) {
  return (readText(join(repo, note)) ?? "").split(/^## For the owner[ \t]*$/m)[1]?.split(/^## /m)[0].trim();
}

export async function document(config, state, job, attempt, { seen, look }) {
  const writer = withOwn("docs-writer", join(config.repo, OWN));
  const how = chosen(config, job.id, "docs", writer, job.effort);
  const note = noteFor(job);
  const start = git(config.repo, "rev-parse", "HEAD");
  const affected = await affectedBy(config);
  let finding;
  let session;
  for (let round = 1; round <= ROUNDS; round += 1) {
    const before = git(config.repo, "rev-parse", "HEAD");
    const result = await ask(config, {
      engine: writer.engine,
      agent: "documentation writer",
      prompt: session === undefined ? firstPrompt(config, job, writer, note, affected, seen) : `${writer.say("Rejected")}\n\n${finding}`,
      ...how,
      mode: "acceptEdits",
      tools: writer.tools,
      resume: session,
      timeoutMs: config.docsTimeoutMs ?? config.verdictTimeoutMs,
      maxUsd: config.docsMaxUsd ?? config.verdictMaxUsd,
    });
    if (result.held) return { kind: "held" };
    record(config, state, job, attempt, round, how.model, result);
    if (!result.ok && LIMIT.test(result.error)) return { kind: "failed", error: result.error };
    if (!result.ok) {
      dropDraft(config.repo, before);
      finding = `The documentation writer run failed: ${result.error}`;
      noteNo(state.dir, job.id, "documentation writer", finding);
      session = undefined;
      continue;
    }
    session = result.session;
    finding = await inspect(config, state, job, writer, { before, start, note });
    if (finding !== undefined) {
      noteNo(state.dir, job.id, "documentation check", finding);
      continue;
    }
    const pages = pagesSince(config.repo, start);
    const said = pages.length === 0 ? { ok: true } : await look(pages, start, round);
    if (said.kind !== undefined) return said;
    if (said.ok) return { kind: "ok", forOwner: forOwner(config.repo, note) };
    finding = said.finding;
    noteNo(state.dir, job.id, "judge, on the pages", finding);
    if (said.unseen) break;
  }
  const words = forOwner(config.repo, note);
  dropDraft(config.repo, start);
  return { kind: "ok", dropped: finding, forOwner: words };
}
