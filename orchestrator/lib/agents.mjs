import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CHECK_FAILURE_LABEL, checkLine } from "./check.mjs";
import { checklistItems, verifierAsk } from "./checklist.mjs";
import { chosen, modelEnv, modelsOf } from "./models.mjs";
import { projectFiles, sessionFiles, shareRead } from "./reading.mjs";
import { LOG_AGAIN, LOG_ASK, MISSING, complete, noteStart, note, wordsIn } from "./ticketlog.mjs";
import { freezeIfHalted, portEnv, run } from "./proc.mjs";
import { role } from "./roles.mjs";
import { inScratch } from "./scratch.mjs";
import { answerOf, recordPlan } from "./plan.mjs";
import { dropStep, freeWorker, takeWorker, workerStarted } from "./workers.mjs";

const PSTACK_CACHE = join(homedir(), ".claude/plugins/cache/cursor-plugins/pstack");

const WORKER_PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "../worker-plugin");
const SEAT_POLL_MS = 1000;

export const READ_ONLY_TOOLS = [
  "Read",
  "Glob",
  "Grep",
  "Bash(cat *)",
  "Bash(ls *)",
  "Bash(grep *)",
  "Bash(wc *)",
  "Bash(diff *)",
  "Bash(git diff *)",
  "Bash(git log *)",
  "Bash(git show *)",
  "Bash(git status *)",
  "WebSearch",
  "WebFetch",
];

const SECRET_DIRS = ["~/.ssh", "~/.aws", "~/.gnupg", "~/.config/gh", "~/Library/Keychains"];
const SECRET_FILES = ["~/.netrc", "~/.claude/.credentials.json"];

const SANDBOX_NOTE = [
  "You are running inside an operating-system sandbox: commands can write only inside this repository and the temp folder,",
  "and can reach only localhost and the npm registry. Headless Chrome cannot start inside it, so do not run a check that opens a browser or a window;",
  "the orchestrator runs the project's check after you, outside the sandbox, and saves its output to .verify-evidence/orchestrator-check.txt.",
  "Flows that use plain HTTP, the tests and the gates do work. A command blocked by the sandbox is expected: do not look for a way around it.",
].join(" ");

function userTempDir() {
  if (process.platform !== "darwin") return [];
  const dir = execFileSync("getconf", ["DARWIN_USER_TEMP_DIR"], { encoding: "utf8" }).trim().replace(/\/$/, "");
  return [dir, realpathSync(dir)];
}

function sharedNote(config) {
  if (config.port === undefined) return "";
  const last = config.port + config.portBlock - 1;
  return `\n\n${[
    "Other tickets are being worked on in other checkouts on this machine at the same time.",
    `For any server you start use only ports ${config.port} to ${last}; PORT is already set to ${config.port}. Never use port 4400, mission control's own.`,
    "Stop everything you start, and never free a port by killing whatever holds it.",
    "This checkout is a git worktree: stay in it, and do not add, remove or switch worktrees.",
  ].join(" ")}`;
}

function sandboxSettings(writable) {
  return {
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      autoAllowBashIfSandboxed: true,
      allowUnsandboxedCommands: false,
      filesystem: { denyRead: [...SECRET_DIRS, ...SECRET_FILES], allowWrite: [...userTempDir(), ...writable] },
      network: { allowedDomains: ["registry.npmjs.org"], allowLocalBinding: true },
    },
    permissions: {
      deny: [
        ...SECRET_DIRS.map((path) => `Read(${path}/**)`),
        ...SECRET_FILES.map((path) => `Read(${path})`),
        "Edit(~/.claude/**)",
      ],
    },
  };
}

function settingsArgs(config, dir, env) {
  const sandbox = config.sandbox ? sandboxSettings([dir, realpathSync(dir), ...(config.writable ?? [])]) : {};
  return ["--settings", JSON.stringify({ ...sandbox, env })];
}

const VERDICT_LINE = /^VERDICT: (PASS\+NOTES|PASS|FAIL)\s*$/gm;

const slashed = (agent) => agent.skills.map((skill) => `/${skill} `).join("");

export function noCommitMessage() {
  return role("builder").say("No commit");
}

function checkNote(agent, check) {
  return check === undefined ? "" : agent.say("Check", { command: check });
}

function failedCheck(check, feedback) {
  return check !== undefined && feedback !== undefined && feedback.startsWith(`${CHECK_FAILURE_LABEL} (`);
}

export function buildPrompt({ ticket, branch, design, report, arena, check }) {
  const builder = role("builder");
  const decided = arena?.decision === undefined ? "Arena undecided" : "Arena decided";
  const note = arena === undefined ? "" : builder.say(decided, { ...arena, design });
  return `${slashed(builder)}${builder.say("", { ticket, branch, design, report, arena: note, check: checkNote(builder, check) })}`;
}

function retryPrompt(builder, feedback, check) {
  const said = [failedCheck(check, feedback) ? builder.say("Check fix") : "", builder.say("Retry"), checkNote(builder, check)];
  return `${said.filter(Boolean).join(" ")}\n\n${feedback}`;
}

function nudgePrompt(message, check) {
  return [message, checkNote(role("builder"), check)].filter(Boolean).join("\n\n");
}

export function verdictPrompt(ticket, branch, base, check) {
  const agent = role("judge");
  const ran = check === undefined ? agent.say("No check") : agent.say("Check declared", { command: check });
  return `${slashed(agent)}${agent.say("", { ticket, branch, base, check: ran, checklist: verifierAsk(checklistItems()) })}`;
}

function parse(outcome, answer) {
  if (outcome.timedOut) return { ok: false, error: "timed out", text: "" };
  try {
    const body = JSON.parse(answer);
    const models = modelsOf(body.modelUsage);
    return {
      ok: outcome.code === 0 && body.is_error !== true,
      error: body.is_error === true ? String(body.result ?? body.subtype) : "",
      text: String(body.result ?? ""),
      session: body.session_id,
      turns: body.num_turns,
      durationMs: body.duration_ms,
      costUsd: body.total_cost_usd,
      models: models.length > 0 ? models : undefined,
      tokens: body.usage && Object.entries(body.usage).reduce((sum, [name, count]) => sum + (name.endsWith("_tokens") ? count : 0), 0),
    };
  } catch {
    const detail = outcome.stderr.trim() || answer.trim().slice(0, 500);
    return { ok: false, error: `exit ${outcome.code}: ${detail}`, text: "" };
  }
}

async function seated(config, signal, lens, work) {
  if (config.home === undefined) return work({}, () => {});
  const root = dirname(config.home);
  const seat = randomUUID();
  const who = { app: basename(config.home), ticket: config.ticket, pid: process.pid, lens };
  for (let said = false; ; said = true) {
    if (config.paused?.()) {
      dropStep(root, seat);
      return { ok: false, held: true, error: "paused", text: "", raw: "", wallMs: 0 };
    }
    if (takeWorker(root, seat, who)) break;
    if (signal?.aborted) {
      dropStep(root, seat);
      return { ok: false, error: "not asked, no worker was free", text: "", raw: "", wallMs: 0 };
    }
    if (!said) config.log?.(`${config.ticket ?? who.app}: waiting for a free worker`);
    await new Promise((resolve) => setTimeout(resolve, SEAT_POLL_MS));
    await freezeIfHalted();
  }
  try {
    return await work({ ACHENTIC_SEAT: seat, ACHENTIC_SEAT_ROOT: root }, (pid) => workerStarted(root, seat, pid));
  } finally {
    freeWorker(root, seat);
  }
}

function toolArgs(tools) {
  const present = [...new Set(tools.map((tool) => tool.split("(")[0]))];
  const approved = tools.filter((tool) => tool.includes("(") || tool.startsWith("Web"));
  return ["--tools", ...present, "--allowedTools", ...approved, "--strict-mcp-config"];
}

function helperArgs(helpers) {
  if (helpers.length === 0) return [];
  const defined = helpers.map(({ name, model, effort, tools, prompt }) => [name, { description: prompt, prompt, model, effort, tools }]);
  return ["--agents", JSON.stringify(Object.fromEntries(defined))];
}

function levelEnv(effort, helpers) {
  if (helpers.length === 0) return { CLAUDE_CODE_EFFORT_LEVEL: effort, ACHENTIC_HELPERS: "" };
  const allowed = Object.fromEntries(helpers.map(({ name, model }) => [name, model]));
  return { CLAUDE_CODE_EFFORT_LEVEL: "", CLAUDE_CODE_SUBAGENT_MODEL: "", ACHENTIC_HELPERS: JSON.stringify(allowed) };
}

async function send(config, { prompt, model, effort, mode, tools, helpers = [], resume, timeoutMs, maxUsd, signal, lens, apart = false, id, onStart }) {
  const text = `${config.sandbox ? `${prompt}\n\n${SANDBOX_NOTE}` : prompt}${sharedNote(config)}`;
  const args = ["-p", text, "--model", model, "--effort", effort, "--permission-mode", mode];
  if (resume !== undefined) args.push("--resume", resume);
  else if (id !== undefined) args.push("--session-id", id);
  args.push(...toolArgs(tools), ...helperArgs(helpers));
  args.push("--max-budget-usd", String(maxUsd));
  args.push("--disallowedTools", "Workflow", "SendMessage", "--plugin-dir", WORKER_PLUGIN);
  args.push("--add-dir", PSTACK_CACHE, ...(apart ? [config.repo] : []), "--output-format", "stream-json", "--verbose");
  const env = portEnv(config);
  const level = levelEnv(effort, helpers);
  const settingsEnv = apart ? { ...level, ACHENTIC_ADDED_DIR: config.repo } : level;
  return seated(config, signal, lens, async (seat, taken) => {
    onStart?.();
    const started = Date.now();
    const outcome = await inScratch(config, async (dir, onSpawn, endLeft) => {
      const spawned = (pid) => {
        onSpawn(pid);
        taken(pid);
      };
      const ran = await run(config.claudeBin, [...args, ...settingsArgs(config, dir, settingsEnv)], { cwd: apart ? dir : config.repo, timeoutMs, signal, env: { ...env, ...modelEnv(env), ...level, ...seat, ACHENTIC_AGENT: "1", TMPDIR: dir, CLAUDE_CODE_TMPDIR: dir }, onSpawn: spawned });
      await endLeft();
      return ran;
    });
    const { answer, limits } = answerOf(outcome.stdout);
    if (config.home !== undefined) recordPlan(dirname(config.home), limits);
    return { ...parse(outcome, answer), model, effort, wallMs: Date.now() - started, raw: answer || outcome.stderr };
  });
}

export function filesAtStart(config) {
  try {
    return projectFiles(config.repo);
  } catch {
    return undefined;
  }
}

export function readBy(project, session, since) {
  try {
    const records = sessionFiles(session);
    return project && records.length > 0 ? shareRead(records, project, since) : undefined;
  } catch {
    return undefined;
  }
}

async function withWords(config, request) {
  const first = await send(config, { ...request, prompt: `${request.prompt}\n\n${LOG_ASK}` });
  const { words, text } = wordsIn(first.text);
  if (!first.ok || complete(words)) return { ...first, text, words };
  const again = await send(config, { ...request, prompt: LOG_AGAIN, resume: first.session });
  const sum = (key) => (first[key] ?? 0) + (again[key] ?? 0);
  return { ...first, text, words: { ...wordsIn(again.text).words, ...words }, costUsd: sum("costUsd"), turns: sum("turns"), tokens: sum("tokens"), wallMs: sum("wallMs") };
}

async function claude(config, request) {
  const { agent, model, effort } = request;
  if (agent === undefined || config.ticket === undefined || config.home === undefined) return send(config, request);
  const run = randomUUID();
  const project = filesAtStart(config);
  const since = Date.now();
  let began = false;
  const onStart = () => {
    if (!began) noteStart(config.home, config.ticket, { run, agent, model, effort });
    began = true;
  };
  const { words = {}, thrown, ...result } = await withWords(config, { ...request, id: run, onStart }).catch((error) => ({ ok: false, error: error.message, thrown: error }));
  if (!began) {
    if (thrown) throw thrown;
    return result;
  }
  const missing = result.ok ? MISSING : `no answer: ${result.error.split("\n")[0].slice(0, 200)}`;
  const { ok, models, costUsd, turns, tokens, wallMs } = result;
  note(config.home, config.ticket, {
    type: "end",
    run,
    ok,
    models,
    costUsd,
    turns,
    tokens,
    durationMs: wallMs,
    read: readBy(project, result.session ?? request.resume ?? run, since),
    ...Object.fromEntries(["what", "why", "proof", "result"].map((key) => [key, words[key] ?? missing])),
  });
  if (thrown) throw thrown;
  return result;
}

export function keepRun(state, log, run, result) {
  state.saveOutput(log, result.raw ?? "");
  state.recordRun({ ...run, ...measured(result) });
}

function measured({ ok, session, turns, durationMs, wallMs, costUsd, models, effort }) {
  return { ok, session, turns, durationMs, wallMs, costUsd, models, effort };
}

const ENGINES = { claude };

export function ask(config, { engine = "claude", ...request }) {
  const send = ENGINES[engine];
  if (send === undefined) return Promise.resolve({ ok: false, error: `no engine named ${engine}`, text: "", raw: "", wallMs: 0 });
  return send(config, request);
}

function continuePrompt(builder, prompt, feedback, kept) {
  if (feedback === undefined) return prompt;
  return [
    prompt,
    "",
    ...(kept === undefined ? [builder.say("Committed work")] : []),
    builder.say("Stood"),
    "",
    feedback,
  ].join("\n");
}

function builderPrompt(config, builder, { ticket, branch, design, report, arena, feedback, session, continuing, kept }) {
  const check = checkLine(config);
  if (continuing) return nudgePrompt(noCommitMessage(), check);
  if (session === undefined) return continuePrompt(builder, buildPrompt({ ticket, branch, design, report, arena, check }), feedback, kept);
  return feedback === undefined ? nudgePrompt(builder.say("Stopped"), check) : retryPrompt(builder, feedback, check);
}

function runBuilder(config, job) {
  const builder = role("builder");
  const prompt = builderPrompt(config, builder, job);
  const own = job.hard ? { ...builder, effort: builder.hardEffort } : builder;
  return claude(config, {
    prompt: job.kept === undefined ? prompt : `${prompt}\n\n${builder.say("Kept work", { kept: job.kept })}`,
    ...chosen(config, job.id, "builder", own, job.effort),
    agent: "builder",
    mode: "acceptEdits",
    tools: builder.tools,
    helpers: builder.helpers,
    resume: job.session,
    timeoutMs: config.buildTimeoutMs,
    maxUsd: config.buildMaxUsd,
  });
}

function neverOpened({ ok, session, error }) {
  return !ok && session === undefined && error !== "timed out";
}

export async function build(config, job) {
  const result = await runBuilder(config, job);
  if (job.session === undefined || result.held || !neverOpened(result)) return result;
  return runBuilder(config, { ...job, session: undefined, continuing: false });
}

export async function judge(config, { id, ticket, branch, effort }) {
  const agent = role("judge");
  const result = await claude(config, {
    prompt: verdictPrompt(ticket, branch, config.base, checkLine(config)),
    ...chosen(config, id, "verifier", agent, effort),
    agent: "reviewer",
    mode: "default",
    tools: agent.tools,
    timeoutMs: config.verdictTimeoutMs,
    maxUsd: config.verdictMaxUsd,
  });
  const verdict = [...result.text.matchAll(VERDICT_LINE)].at(-1)?.[1];
  return { ...result, verdict };
}
