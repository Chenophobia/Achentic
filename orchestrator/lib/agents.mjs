import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CHECK_FAILURE_LABEL, checkLine } from "./check.mjs";
import { POINTS, filedWords } from "./judge.mjs";
import { asAgent, guardMemory } from "./memory.mjs";
import { chosen, modelEnv, modelsOf } from "./models.mjs";
import { projectFiles, sessionFiles, shareRead } from "./reading.mjs";
import { LOG_AGAIN, LOG_ASK, MISSING, complete, noteStart, note, wordsIn } from "./ticketlog.mjs";
import { freezeIfHalted, isUnder, portEnv, run } from "./proc.mjs";
import { noteSession } from "./records.mjs";
import { role } from "./roles.mjs";
import { inScratch } from "./scratch.mjs";
import { answerOf, recordPlan } from "./plan.mjs";
import { RULES, notesCopy, reading } from "./pages.mjs";
import { draftsFolder, notesRoot } from "../../sensors/lib/notes.mjs";
import { dropStep, freeWorker, takeWorker, workerStarted } from "./workers.mjs";
import { isHard, isSecurity, markedValue, unmarked, yesRoot } from "../../sensors/lib/tickets.mjs";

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

function sandboxSettings(writable, closed, shut) {
  return {
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      autoAllowBashIfSandboxed: true,
      allowUnsandboxedCommands: false,
      filesystem: { denyRead: [...SECRET_DIRS, ...SECRET_FILES], allowWrite: [...userTempDir(), ...writable], denyWrite: shut },
      network: { allowedDomains: ["registry.npmjs.org"], allowLocalBinding: true },
    },
    permissions: {
      deny: [
        ...SECRET_DIRS.map((path) => `Read(${path}/**)`),
        ...SECRET_FILES.map((path) => `Read(${path})`),
        "Edit(~/.claude/**)",
        ...closed.map((path) => `Edit(/${path}/**)`),
      ],
    },
  };
}

function yesFolders(config) {
  if (config.home === undefined) return [];
  const dir = yesRoot(config.home);
  mkdirSync(dir, { recursive: true });
  return [...new Set([dir, realpathSync(dir)])];
}

function openRoot(config) {
  const root = notesRoot();
  return [...userTempDir(), ...(config.writable ?? [])].some((path) => isUnder(path, root) || isUnder(root, path)) ? [root, `${root}.git`] : [];
}

function settingsArgs(config, dir, env, draft, closed) {
  const closedOnly = closed.length > 0 ? { permissions: { deny: closed.map((path) => `Edit(/${path}/**)`) } } : {};
  const sandbox = config.sandbox ? sandboxSettings([dir, realpathSync(dir), ...(config.writable ?? []), ...(draft === undefined ? [] : [draft])], closed, draft === undefined ? closed : []) : closedOnly;
  return ["--settings", JSON.stringify({ ...sandbox, env })];
}

const slashed = (agent) => agent.skills.map((skill) => `/${skill} `).join("");

const ASKED = /^ARCHITECT[\s*_`]*:/;
const OTHER_MARKER = /^[A-Z][A-Z-]*:/;

export function choiceIn(reply) {
  const lines = reply.split("\n").map(unmarked).filter(Boolean);
  return lines.flatMap((line, at) => {
    if (!ASKED.test(line)) return [];
    const same = markedValue(line);
    const question = same || lines[at + 1];
    const none = question === undefined || question.startsWith("<") || (!same && OTHER_MARKER.test(question));
    return none ? [] : [question];
  }).at(-1);
}

export function noCommitMessage() {
  return role("builder").say("No commit");
}

function checkNote(agent, check) {
  return check === undefined ? "" : agent.say("Check", { command: check });
}

function failedCheck(check, feedback) {
  return check !== undefined && feedback !== undefined && feedback.startsWith(`${CHECK_FAILURE_LABEL} (`);
}

export function buildPrompt({ ticket, branch, design, report, check }) {
  const builder = role("builder");
  return `${slashed(builder)}${builder.say("", { ticket, branch, design, report, check: checkNote(builder, check) })}`;
}

function retryPrompt(builder, feedback, check) {
  const said = [failedCheck(check, feedback) ? builder.say("Check fix") : "", builder.say("Retry"), checkNote(builder, check)];
  return `${said.filter(Boolean).join(" ")}\n\n${feedback}`;
}

function nudgePrompt(message, check) {
  return [message, checkNote(role("builder"), check)].filter(Boolean).join("\n\n");
}

function pstackSkill(name) {
  const versions = existsSync(PSTACK_CACHE) ? readdirSync(PSTACK_CACHE).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : [];
  return versions.map((version) => join(PSTACK_CACHE, version, "skills", name, "SKILL.md")).findLast((file) => existsSync(file)) ?? `the pstack skill ${name}`;
}

function tryOutSkills(repo) {
  return [".claude/skills", ".cursor/skills"].flatMap((root) => (existsSync(join(repo, root)) ? readdirSync(join(repo, root)) : [])
    .filter((name) => name.startsWith("verify"))
    .map((name) => join(root, name, "SKILL.md"))
    .filter((path) => existsSync(join(repo, path))));
}

function portsNote(agent, config) {
  if (config.port === undefined) return "";
  const size = config.portBlock ?? 10;
  const half = Math.floor(size / 2);
  return agent.say("Ports", { first: config.port, split: config.port + half - 1, second: config.port + half, last: config.port + size - 1 });
}

export function judgePrompt(config, job, { filed, before, copy, asked, hard, proof, documented }) {
  const words = filedWords(filed);
  const agent = role("judge");
  const tryOut = tryOutSkills(config.repo);
  const command = checkLine(config);
  const old = copy.problem === undefined ? "Old copy" : "Old copy not set up";
  const ticket = agent.lay("This ticket", {
    id: job.id,
    branch: job.branch,
    base: config.base,
    ticket: job.ticket,
    design: job.design,
    report: job.report,
    old: agent.say(old, { before, tree: copy.tree, problem: copy.problem }),
    newdata: copy.data.new,
    olddata: copy.data.old,
    ports: portsNote(agent, config),
    skills: agent.skills.map((skill) => pstackSkill(skill.split(":").at(-1))).join(" and "),
    tryout: tryOut.length > 0 ? agent.say("Try-out", { files: tryOut.join(" and ") }) : agent.say("No try-out"),
    hard: hard ? agent.say("Hard", { interrogate: pstackSkill("interrogate") }) : "",
    check: command === undefined ? "" : agent.say("Check declared", { command }),
    documented: documented ? agent.say("Documented") : "",
    proof,
  });
  const lines = asked.length > 0 ? asked.map((line, index) => `${index + 1}. ${line}`).join("\n") : agent.say("No checklist");
  const row = asked.length > 0 ? agent.say("Line row", { count: asked.length }) : "";
  return [
    agent.body,
    "## This ticket",
    ticket,
    "## The checklist",
    agent.lay("The checklist", { lines, filed: words === "" ? "" : agent.lay("Filed words", { words }) }),
    "## The form of your answer",
    agent.lay("The form of your answer", { linerow: row, points: POINTS.length }),
    agent.say("Run ends"),
  ].join("\n\n");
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

async function send(config, { agent, prompt, model, effort, mode, tools, helpers = [], resume, timeoutMs, maxUsd, signal, lens, apart = false, also = [], id, onStart, draft }) {
  const shaped = existsSync(join(config.repo, "AGENTS.md"));
  const notes = draft ?? (shaped ? await notesCopy(config) : undefined);
  const closed = [...yesFolders(config), ...(draft === undefined && notes !== undefined ? [notes, draftsFolder(config.home), ...openRoot(config)] : [])];
  const asked = notes === undefined ? prompt : `${prompt}\n\n${reading(config, notes)}`;
  const text = `${config.sandbox ? `${asked}\n\n${SANDBOX_NOTE}` : asked}${sharedNote(config)}`;
  const args = ["-p", text, "--model", model, "--effort", effort, "--permission-mode", mode];
  const tracked = config.home !== undefined && config.ticket !== undefined;
  const session = resume ?? id ?? (tracked ? randomUUID() : undefined);
  const noted = (one) => {
    if (tracked && one !== undefined) noteSession(config.home, config.ticket, one);
  };
  if (session !== undefined) args.push(resume === undefined ? "--session-id" : "--resume", session);
  args.push(...toolArgs(tools), ...helperArgs(helpers));
  args.push("--max-budget-usd", String(maxUsd));
  if (shaped) args.push("--append-system-prompt", readFileSync(RULES, "utf8"));
  args.push("--disallowedTools", "Workflow", "SendMessage", "--plugin-dir", WORKER_PLUGIN);
  args.push("--add-dir", PSTACK_CACHE, ...(apart ? [config.repo] : []), ...also, ...(notes === undefined ? [] : [notes]), "--output-format", "stream-json", "--verbose");
  const env = portEnv(config);
  const level = levelEnv(effort, helpers);
  const settingsEnv = apart ? { ...level, ACHENTIC_ADDED_DIR: config.repo } : level;
  const stop = AbortSignal.any([signal, config.signal].filter(Boolean));
  return seated(config, stop, lens, async (seat, taken) => {
    onStart?.();
    const started = Date.now();
    noted(session);
    const outcome = await inScratch(config, async (dir, onSpawn, endLeft) => {
      const memory = guardMemory(config, dir, agent ?? "agent");
      const spawned = (pid) => {
        onSpawn(pid);
        taken(pid);
        memory.watch(pid);
      };
      const own = { ...env, ...modelEnv(env), ...level, ...seat, ...memory.env, ACHENTIC_MC_TOKEN: undefined, ACHENTIC_NOTES: undefined, ACHENTIC_ASK: undefined, ACHENTIC_AGENT: "1", TMPDIR: dir, CLAUDE_CODE_TMPDIR: dir };
      const ran = await run(...asAgent(config.claudeBin, [...args, ...settingsArgs({ ...config, writable: [...(config.writable ?? []), ...also.flatMap((path) => [path, realpathSync(path)])] }, dir, settingsEnv, draft, closed)], own), { cwd: apart ? dir : config.repo, timeoutMs, signal: stop, env: own, onSpawn: spawned });
      await memory.stop();
      await endLeft();
      return ran;
    });
    const { answer, limits } = answerOf(outcome.stdout);
    if (config.home !== undefined) recordPlan(dirname(config.home), limits);
    const said = parse(outcome, answer);
    if (said.session !== session) noted(said.session);
    return { ...said, model, effort, wallMs: Date.now() - started, raw: answer || outcome.stderr };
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

function builderPrompt(config, builder, { ticket, branch, design, report, feedback, session, continuing, decided, kept }) {
  const check = checkLine(config);
  if (continuing) return nudgePrompt(noCommitMessage(), check);
  if (session === undefined) return continuePrompt(builder, buildPrompt({ ticket, branch, design, report, check }), feedback, kept);
  if (decided) return nudgePrompt([builder.say("Decided", { ticket }), feedback].filter(Boolean).join("\n\n"), check);
  return feedback === undefined ? nudgePrompt(builder.say("Stopped"), check) : retryPrompt(builder, feedback, check);
}

function runBuilder(config, job) {
  const builder = role("builder");
  const prompt = `${builderPrompt(config, builder, job)}\n\n${builder.say("Tests")}`;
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

export function judge(config, job, around) {
  const agent = role("judge");
  const security = isSecurity(around.filed);
  return claude(config, {
    prompt: judgePrompt(config, job, { ...around, hard: security || isHard(around.filed) }),
    agent: "reviewer",
    ...chosen(config, job.id, "verifier", agent, security ? agent.securityEffort : undefined),
    mode: "default",
    tools: agent.tools,
    also: [around.copy.dir],
    timeoutMs: config.verdictTimeoutMs,
    maxUsd: config.verdictMaxUsd,
  });
}

export function lookAgain(config, { session, model, effort, changed, since, notes }) {
  const agent = role("judge");
  const drafted = notes === undefined ? [] : [agent.say("Drafted notes", { draft: notes })];
  return claude(config, {
    prompt: [agent.lay("Second look", { changed: changed.join(", "), since }), ...drafted, agent.say("Run ends")].join("\n"),
    model,
    effort,
    mode: "default",
    tools: agent.tools,
    agent: "reviewer",
    resume: session,
    timeoutMs: config.verdictTimeoutMs,
    maxUsd: config.verdictMaxUsd,
  });
}
