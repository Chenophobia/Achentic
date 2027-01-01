import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, realpathSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CHECK_FAILURE_LABEL, checkLine } from "./check.mjs";
import { answerForm } from "./judge.mjs";
import { readLens } from "./lenses.mjs";
import { effortFor, modelEnv, modelsOf } from "./models.mjs";
import { freezeIfHalted, portEnv, run } from "./proc.mjs";
import { inScratch } from "./scratch.mjs";
import { dropStep, freeWorker, takeWorker, workerStarted } from "./workers.mjs";
import { lineValue } from "../../sensors/lib/tickets.mjs";

const PSTACK_CACHE = join(homedir(), ".claude/plugins/cache/cursor-plugins/pstack");

const WORKER_PLUGIN = join(dirname(fileURLToPath(import.meta.url)), "../worker-plugin");
const JUDGE_FILE = join(dirname(fileURLToPath(import.meta.url)), "../roles/judge.md");
const SEAT_POLL_MS = 1000;

const SHARED_TOOLS = [
  "Bash(node *)",
  "Bash(npm *)",
  "Bash(npx *)",
  "Bash(curl *)",
  "Bash(sh scripts/*)",
  "Bash(PORT=* node *)",
  "Bash(PORT=* npm *)",
  "Bash(lsof *)",
  "Bash(pgrep *)",
  "Bash(kill *)",
  "Bash(sleep *)",
  "Bash(cat *)",
  "Bash(ls *)",
  "Bash(grep *)",
  "Bash(wc *)",
  "Bash(diff *)",
];

const BUILDER_TOOLS = [...SHARED_TOOLS, "Bash(git *)"];

const VERIFIER_TOOLS = [
  ...SHARED_TOOLS,
  "Bash(git diff *)",
  "Bash(git log *)",
  "Bash(git show *)",
  "Bash(git status *)",
];

const JUDGE_TOOLS = [...VERIFIER_TOOLS, "Read", "Grep", "Glob", "Skill", "Agent"];
const NO_EDITS = ["Edit", "Write", "NotebookEdit"];

export const WRITER_TOOLS = [
  ...SHARED_TOOLS,
  "Bash(git add *)",
  "Bash(git mv *)",
  "Bash(git rm *)",
  "Bash(git commit *)",
  "Bash(git diff *)",
  "Bash(git log *)",
  "Bash(git show *)",
  "Bash(git status *)",
];

export const READ_ONLY_TOOLS = [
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

const RUN_ENDS_NOTE = [
  "Your run ends with your last message. A helper, a monitor or a command you left running in the background is stopped the moment your run ends, whether or not it was done.",
  "Run every helper in the foreground and wait for it to finish inside this run. Never end a turn to wait for a completion notification.",
].join(" ");

export const NO_COMMIT_MESSAGE = [
  "Your run ended without a commit.",
  "Whatever you left in the background was stopped.",
  "Do what is left yourself, in the foreground, and commit.",
].join(" ");

const STOPPED_NOTE = "You were stopped before you finished. Go on with the ticket from where you left off.";

function keptNote(kept) {
  return [
    "Work from before this ticket stopped is in this checkout, unfinished and unchecked. Do not start again: read it, keep what works, and finish it.",
    `git status shows what was not committed, and git show ${kept} shows it as it was when the ticket stopped.`,
    "If git log lists that commit, it was made in the middle of a merge and may hold conflict markers.",
  ].join(" ");
}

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

const WAIT_LINE =
  "The shell line for waiting is: mkdir -p .verify-evidence; N=$(( $(ls .verify-evidence/check-result-*.txt 2>/dev/null | wc -l) + 1 )); : > .verify-evidence/check-request; while [ ! -f \".verify-evidence/check-result-$N.txt\" ]; do sleep 2; done; cat \".verify-evidence/check-result-$N.txt\"";

function arenaNote(arena, design) {
  if (arena === undefined) return [];
  if (arena.decision === undefined) {
    return [
      `Researchers proposed competing designs for this ticket in ${arena.dir}, and no judge chose between them.`,
      `Read every file there before you write ${design}, pick the best or combine them, and record in ${design} each proposal in a line and why the winner won.`,
    ];
  }
  return [
    `The design for this ticket was already decided by an arena of researchers and a judge: read ${arena.decision} first; the proposals behind it are beside it in ${arena.dir}.`,
    `Build that design and do not reopen the choice. In ${design} summarise it, and record anything the code forced you to do differently and why.`,
  ];
}

function checkRequestNote(check) {
  if (check === undefined) return [];
  return [
    `The orchestrator runs ${check} after you, outside the sandbox, and saves it to .verify-evidence/orchestrator-check.txt, but you do not have to wait until then to see it.`,
    "While you build, you can ask for that same check to run, as often as you need, up to six times this try: write an empty file at .verify-evidence/check-request (make the folder first if it is not there), or put one flow's name in it, letters, digits and dashes only, to run just that flow, then wait for the matching result.",
    WAIT_LINE,
    "Read that result and any screenshots in .verify-evidence/ before you decide you are done. On a ticket that changes a screen, ask for this check and read its result before you say you are done.",
  ];
}

const CHECK_FIX_SENTENCE =
  "Before you commit this fix, have the check run on it and read the answer; a failing flow can be asked for by its name, the same way as before.";

function failedCheck(check, feedback) {
  return check !== undefined && feedback !== undefined && feedback.startsWith(`${CHECK_FAILURE_LABEL} (`);
}

export function buildPrompt({ ticket, branch, design, report, arena, check }) {
  return [
    `/pstack:poteto-mode Implement the ticket in ${ticket}.`,
    "Treat the ticket text as the task definition. Read CLAUDE.md first.",
    "Work only inside this repository.",
    `Branch ${branch} is already checked out: commit there, do not switch branches, do not push.`,
    RUN_ENDS_NOTE,
    `Design before you build: once you have traced the code, and before changing it, write ${design} (under 40 lines):`,
    "what you found, the shapes you considered, the one you chose and why, the files you expect to touch, the risks.",
    "Subtract before you add: before writing new code, look for what this ticket lets you delete, merge or simplify in the code it touches, so the codebase ends leaner and not only larger, and do that first.",
    `Give ${design} a section headed Removed or simplified that lists it, or says in one line why nothing could go.`,
    ...arenaNote(arena, design),
    ...checkRequestNote(check),
    "If the ticket has a ## Checklist, or else a ## Done-check, the report has a section headed ## Checklist that answers each of its lines as <number>. <what you made and where>, counted from 1 through any ## Added sections (a done-check written as one paragraph is line 1), and a section headed ## Beyond the checklist that names what you made that no line asks for, or says Nothing. Never change the words of a checklist line.",
    `When the work is done write ${report} (under 40 lines besides those two sections): what changed and why, what you removed or simplified, how you proved it, every gate failure and how you resolved it, what you could not verify.`,
    "Commit both notes with the change. Leave the working tree clean. Stop every process you start.",
    "End with one short paragraph naming the playbook you followed.",
  ].join(" ");
}

function retryPrompt(feedback, check) {
  return [
    ...(failedCheck(check, feedback) ? [CHECK_FIX_SENTENCE] : []),
    "The orchestrator rejected the change. Its finding is below; treat it as a bug report against your work.",
    "Fix it on the same branch with the Bug fix playbook, commit, leave the working tree clean,",
    "stop every process you start, and end with the same short report.",
    ...(check !== undefined ? [checkRequestNote(check).join(" ")] : []),
    "",
    feedback,
  ].join("\n");
}

function nudgePrompt(message, check) {
  return [message, ...(check !== undefined ? [checkRequestNote(check).join(" ")] : [])].join("\n\n");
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

function portsNote(config) {
  if (config.port === undefined) return [];
  const size = config.portBlock ?? 10;
  const half = Math.floor(size / 2);
  return [`Serve the new copy on ports ${config.port} to ${config.port + half - 1} and the old one on ${config.port + half} to ${config.port + size - 1}.`];
}

function judgeCheckNote(check) {
  if (check === undefined) return [];
  return [
    `Then run the project's own check, ${check}, or read the orchestrator's run of it in .verify-evidence/orchestrator-check.txt.`,
    "To have that check run for you outside the sandbox, for instance to drive screens in a hidden browser, write an empty file at .verify-evidence/check-request, or put one flow's name in it, letters, digits and dashes only, up to six times, and wait for the matching result.",
    WAIT_LINE,
    "A sandbox that cannot open a browser is not a reason to answer BLOCKED while this works.",
  ];
}

export function judgePrompt(config, job, { instructions, before, copy, asked, hard, proof, documented }) {
  const tryOut = tryOutSkills(config.repo);
  return [
    instructions,
    "",
    "## This ticket",
    "",
    `You are the independent verifier of ticket ${job.id}, a change you did not write.`,
    `The change is branch ${job.branch} compared with ${config.base} (ticket: ${job.ticket}); this folder holds the new version, already on that branch.`,
    `The builder's notes are ${job.design} and ${job.report}.`,
    copy.problem === undefined
      ? `The old version, at ${before}, is checked out and set up in ${copy.tree}.`
      : `The old version, at ${before}, is checked out in ${copy.tree}, but setting it up failed. ${copy.problem}`,
    `Give the new copy the empty data folder ${copy.data.new} and the old one ${copy.data.old}. Both copies and whatever you start from them end with you.`,
    ...portsNote(config),
    `Read ${pstackSkill("blast-radius")} and follow it.`,
    tryOut.length > 0
      ? `The try-out skill of this project says how to start and use it: read ${tryOut.join(" and ")}.`
      : "This project has no try-out skill: work out how to start and use it from README.md and its scripts, and say that you did.",
    ...(hard ? [`This ticket is marked hard or security: read ${pstackSkill("interrogate")} and follow it.`] : []),
    `Run the checks yourself: ${config.gates}.`,
    ...judgeCheckNote(checkLine(config)),
    ...(documented ? ["A documentation writer corrects the guide pages after your PASS, so do not judge them now."] : []),
    `Save pictures and long output in ${proof} and name the file in the proof.`,
    "",
    "## The checklist",
    "",
    ...(asked.length > 0
      ? asked.map((line, index) => `${index + 1}. ${line}`)
      : ["This ticket has no checklist and no done-check lines: judge point 1 against its goal."]),
    "",
    answerForm(asked),
    "",
    RUN_ENDS_NOTE,
  ].join("\n");
}

function lookPrompt(changed, since) {
  return [
    "The documentation writer has corrected the guide pages. This is your second look, as your instructions describe it.",
    `The changed pages are ${changed.join(", ")}. git diff ${since} HEAD shows what changed.`,
    "Name each wrong sentence, its page and what is really true. Do not judge the code again.",
    "End with exactly one line: PAGES: PASS or PAGES: FAIL",
    RUN_ENDS_NOTE,
  ].join(" ");
}

function parse(outcome) {
  if (outcome.timedOut) return { ok: false, error: "timed out", text: "" };
  try {
    const body = JSON.parse(outcome.stdout);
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
    };
  } catch {
    const detail = outcome.stderr.trim() || outcome.stdout.trim().slice(0, 500);
    return { ok: false, error: `exit ${outcome.code}: ${detail}`, text: "" };
  }
}

async function seated(config, signal, lens, work) {
  if (config.home === undefined) return work({}, () => {});
  const root = dirname(config.home);
  const seat = randomUUID();
  const who = { app: basename(config.home), ticket: config.ticket, pid: process.pid, lens };
  for (let said = false; !takeWorker(root, seat, who); said = true) {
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

async function claude(config, { prompt, model, effort, mode, tools, resume, timeoutMs, maxUsd, signal, lens, apart = false, refused = [], also = [] }) {
  const text = `${config.sandbox ? `${prompt}\n\n${SANDBOX_NOTE}` : prompt}${sharedNote(config)}`;
  const args = ["-p", text, "--model", model, "--permission-mode", mode];
  if (resume !== undefined) args.push("--resume", resume);
  args.push("--allowedTools", ...tools);
  args.push("--max-budget-usd", String(maxUsd));
  args.push("--disallowedTools", "Workflow", "SendMessage", ...refused, "--plugin-dir", WORKER_PLUGIN);
  args.push("--add-dir", PSTACK_CACHE, ...(apart ? [config.repo] : []), ...also, "--output-format", "json");
  const env = portEnv(config);
  const level = { CLAUDE_CODE_EFFORT_LEVEL: effort };
  const settingsEnv = apart ? { ...level, ACHENTIC_ADDED_DIR: config.repo } : level;
  return seated(config, signal, lens, async (seat, taken) => {
    const started = Date.now();
    const outcome = await inScratch(config, async (dir, onSpawn, endLeft) => {
      const spawned = (pid) => {
        onSpawn(pid);
        taken(pid);
      };
      const ran = await run(config.claudeBin, [...args, ...settingsArgs({ ...config, writable: [...(config.writable ?? []), ...also.flatMap((path) => [path, realpathSync(path)])] }, dir, settingsEnv)], { cwd: apart ? dir : config.repo, timeoutMs, signal, env: { ...env, ...modelEnv(env), ...level, ...seat, ACHENTIC_AGENT: "1", TMPDIR: dir, CLAUDE_CODE_TMPDIR: dir }, onSpawn: spawned });
      await endLeft();
      return ran;
    });
    return { ...parse(outcome), effort, wallMs: Date.now() - started, raw: outcome.stdout || outcome.stderr };
  });
}

export function measured({ ok, session, turns, durationMs, wallMs, costUsd, models, effort }) {
  return { ok, session, turns, durationMs, wallMs, costUsd, models, effort };
}

const ENGINES = { claude };

export function ask(config, { engine = "claude", ...request }) {
  const send = ENGINES[engine];
  if (send === undefined) return Promise.resolve({ ok: false, error: `no engine named ${engine}`, text: "", raw: "", wallMs: 0 });
  return send(config, request);
}

function continuePrompt(prompt, feedback, kept) {
  if (feedback === undefined) return prompt;
  return [
    prompt,
    "",
    ...(kept === undefined ? ["An earlier attempt at this ticket is already committed on this branch. Do not start again: read it, keep what works, and finish it."] : []),
    "This is where it stood when it stopped:",
    "",
    feedback,
  ].join("\n");
}

function builderPrompt(config, { ticket, branch, design, report, arena, feedback, session, continuing, kept }) {
  const check = checkLine(config);
  if (continuing) return nudgePrompt(NO_COMMIT_MESSAGE, check);
  if (session === undefined) return continuePrompt(buildPrompt({ ticket, branch, design, report, arena, check }), feedback, kept);
  return feedback === undefined ? nudgePrompt(STOPPED_NOTE, check) : retryPrompt(feedback, check);
}

function runBuilder(config, job) {
  const prompt = builderPrompt(config, job);
  return claude(config, {
    prompt: job.kept === undefined ? prompt : `${prompt}\n\n${keptNote(job.kept)}`,
    model: config.builderModel,
    effort: effortFor(config, "builder", job.effort),
    mode: "acceptEdits",
    tools: BUILDER_TOOLS,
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
  if (job.session === undefined || !neverOpened(result)) return result;
  return runBuilder(config, { ...job, session: undefined, continuing: false });
}

export async function judge(config, job, around) {
  const role = readLens(JUDGE_FILE);
  const security = /^yes\b/i.test(lineValue(around.filed, "Security") ?? "");
  const hard = security || /^hard\b/i.test(lineValue(around.filed, "Hardness") ?? "");
  const model = config.verifierModel ?? role.model;
  const result = await claude(config, {
    prompt: judgePrompt(config, job, { ...around, instructions: role.body, hard }),
    model,
    effort: security ? "xhigh" : effortFor(config, "verifier"),
    mode: "default",
    tools: JUDGE_TOOLS,
    refused: NO_EDITS,
    also: [around.copy.dir],
    timeoutMs: config.verdictTimeoutMs,
    maxUsd: config.verdictMaxUsd,
  });
  return { ...result, model };
}

export function lookAgain(config, { session, model, effort, changed, since }) {
  return claude(config, {
    prompt: lookPrompt(changed, since),
    model,
    effort,
    mode: "default",
    tools: JUDGE_TOOLS,
    refused: NO_EDITS,
    resume: session,
    timeoutMs: config.verdictTimeoutMs,
    maxUsd: config.verdictMaxUsd,
  });
}
