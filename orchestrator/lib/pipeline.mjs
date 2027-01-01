import { leaveRound, lookAtRound, newRound, proofOf, refusedBy, roundLine, viewPull } from "./rounds.mjs";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { build, judge, measured, noCommitMessage } from "./agents.mjs";
import { clearAlert, writeAlert } from "./alertfiles.mjs";
import { arena } from "./arena.mjs";
import { CHECK_FAILURE_LABEL, checkLine, runLine, setupLine } from "./check.mjs";
import { changesResult, closeOut, commitStaged, mergeKeepingLog, reopen, withoutWork } from "./closing.mjs";
import { applyDecisions, autoMerges, bringOverFirst, fileAgain, pending as pendingDecisions, settleBringOver, shipOrMerge } from "./decisions.mjs";
import { shortage } from "./disk.mjs";
import { tidy } from "./tidy.mjs";
import { ALLOW_LOG, document, documented, rejectsLog } from "./docs.mjs";
import { lensesFor } from "./lenses.mjs";
import { LIMIT, nextLimitReset } from "./limits.mjs";
import { EFFORTS, notALevel } from "./models.mjs";
import { notify } from "./notify.mjs";
import { changedFiles, contains, dropCheckout, finding, freezeIfHalted, git, pidsSnapshot, quietGit, reapByCwd, tail } from "./proc.mjs";
import { endAgentsOfDeadRuns, sweepScratch } from "./scratch.mjs";
import { writeShared } from "./shareable.mjs";
import { admit, capOf, dropStarts, endTicket, isSet, portFor, readLimits, turnWait } from "./workers.mjs";
import { hasBranch, logOnce, openDraft, pollDelay, syncMerging, watched } from "./ship.mjs";
import { waitChecker } from "./waits.mjs";
import { candidates, epicOf, heldReason, inOrder, isBreaking, pausedBy, rankOf, readOrder } from "./order.mjs";
import { addTo, arenaOf, commitTicket, effortOf, forecastIds, inboxEntries, isHard, joinReason, titleOf, today, workDir } from "../../sensors/lib/tickets.mjs";
import { closedAt, hasMoved } from "../../sensors/lib/log.mjs";
import { deliver, lookAtNotes, notesAway, notesRoot, queuedNames } from "../../sensors/lib/notes.mjs";
import { askFiled } from "./filed.mjs";

const PROTECTED = [
  "scripts/gates.sh",
  "scripts/no-comments.sh",
  "scripts/check-docs.mjs",
  "scripts/docs-standard.json",
  "biome.json",
  "tsconfig.json",
  "knip.json",
  "CLAUDE.md",
  ".github/",
  ".claude/",
];

const STOP_GRACE_MS = 1000;
const QUEUE_POLL_MS = 10_000;

const rootOf = (state) => dirname(state.dir);
const appOf = (state) => basename(state.dir);

const ok = () => ({ kind: "ok" });
const retry = (message) => ({ kind: "retry", message });
const block = (message) => ({ kind: "block", message });
const pause = (message) => ({ kind: "pause", message });
const byOthers = (step) => ({ ...step, others: true });
const stops = (step) => step.kind === "pause" || step.kind === "held";
const isPaused = (state, job) => pausedBy(rootOf(state), appOf(state), job.id, job.epic) !== undefined;
const heldFor = (state, { id, epic }) => heldReason(state.dir, id, epic);

const HELD_REASON = "Paused after its last step; its work is saved";

function isProtected(path) {
  return PROTECTED.some((entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry));
}

function scriptsAt(repo, ref) {
  try {
    return JSON.stringify(JSON.parse(git(repo, "show", `${ref}:package.json`)).scripts ?? {});
  } catch {
    return "";
  }
}

function hasCommit(config) {
  return git(config.repo, "rev-list", "--count", `${config.base}..HEAD`) !== "0";
}

function inspect(config, job) {
  const { repo, base } = config;
  const touched = git(repo, "diff", "--name-only", `${base}...HEAD`).split("\n").filter(Boolean);
  const guarded = touched.filter(isProtected);
  if (guarded.length > 0) return block(`Change touches protected files: ${guarded.join(", ")}`);
  if (scriptsAt(repo, base) !== scriptsAt(repo, "HEAD")) {
    return block("Change edits package.json scripts, which the gates run through");
  }
  const missing = [job.design, job.report].filter((path) => !existsSync(join(repo, path)));
  if (missing.length > 0) return retry(`These notes are missing; write and commit them: ${missing.join(", ")}`);
  const dirty = git(repo, "status", "--porcelain");
  if (dirty !== "") return retry(`The working tree is not clean:\n${dirty}`);
  return ok();
}

function keep(state, job, name, line, outcome) {
  state.saveOutput(`${job.id}-${name}.txt`, `$ ${line}\n${outcome.stdout}${outcome.stderr}\nexit ${outcome.code}\n`);
}

async function command(config, state, job, label, line) {
  const outcome = await runLine(config, line);
  keep(state, job, "gates", line, outcome);
  if (outcome.code === 0 && !outcome.timedOut) return ok();
  const reason = outcome.timedOut ? "timed out" : `exited ${outcome.code}`;
  return retry(`${label} (${line}) ${reason}:\n${finding(outcome.stdout + outcome.stderr)}`);
}

async function check(config, state, job) {
  const line = checkLine(config);
  if (line === undefined) return ok();
  const outcome = await runLine(config, line);
  const output = outcome.stdout + outcome.stderr;
  keep(state, job, "check", line, outcome);
  mkdirSync(join(config.repo, ".verify-evidence"), { recursive: true });
  writeFileSync(join(config.repo, ".verify-evidence/orchestrator-check.txt"), `$ ${line}\n${output}\nexit ${outcome.code}\n`);
  if (outcome.code === 0 && !outcome.timedOut) return ok();
  const reason = outcome.timedOut ? "timed out" : `exited ${outcome.code}`;
  return retry(`${CHECK_FAILURE_LABEL} (${line}) ${reason}:\n${finding(output)}`);
}

const REQUEST_WORD = /^[A-Za-z0-9-]+$/;
const REQUEST_LIMIT = 6;
const REQUEST_POLL_MS = 300;

function evidenceDir(repo) {
  return join(repo, ".verify-evidence");
}

function requestFile(repo) {
  return join(evidenceDir(repo), "check-request");
}

function resultFile(repo, n) {
  return join(evidenceDir(repo), `check-result-${n}.txt`);
}

function clearRequests(repo) {
  rmSync(requestFile(repo), { force: true });
  if (!existsSync(evidenceDir(repo))) return;
  for (const name of readdirSync(evidenceDir(repo))) {
    if (/^check-result-\d+\.txt$/.test(name)) rmSync(join(evidenceDir(repo), name));
  }
}

function requestedLine(base, raw) {
  const word = raw.trim();
  if (word === "") return base;
  if (!REQUEST_WORD.test(word)) return undefined;
  const parts = base.split(" ");
  parts[parts.length - 1] = word;
  return parts.join(" ");
}

function waitOrAbort(ms, signal) {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}

async function answerRequest(config, state, job, line, n, raw, signal) {
  mkdirSync(evidenceDir(config.repo), { recursive: true });
  if (n > REQUEST_LIMIT) {
    writeFileSync(resultFile(config.repo, n), "The limit of 6 check requests for this try is reached.\nexit 2\n");
    return "the limit of 6 is reached";
  }
  const asked = requestedLine(line, raw);
  if (asked === undefined) {
    writeFileSync(resultFile(config.repo, n), "Refused: the request file must be empty, or hold one flow's name in letters, digits and dashes.\nexit 2\n");
    return "refused, the request did not fit";
  }
  const outcome = await runLine(config, asked, signal);
  keep(state, job, `check-request-${n}`, asked, outcome);
  const note = signal.aborted ? "Ended because the builder finished before the check finished." : outcome.timedOut ? "Timed out." : undefined;
  const text = `${note ? `${note}\n` : ""}$ ${asked}\n${outcome.stdout + outcome.stderr}\nexit ${outcome.code}\n`;
  writeFileSync(resultFile(config.repo, n), text);
  return `exit ${outcome.code}`;
}

async function watchRequests(config, state, job, tag, line, signal) {
  for (let n = 0; !signal.aborted; ) {
    if (existsSync(requestFile(config.repo))) {
      n += 1;
      const raw = readFileSync(requestFile(config.repo), "utf8");
      rmSync(requestFile(config.repo), { force: true });
      await notify(config, state, `${tag} · requested check ${n} started`);
      const said = await answerRequest(config, state, job, line, n, raw, signal);
      await notify(config, state, `${tag} · requested check ${n} ended (${said})`);
    }
    await waitOrAbort(REQUEST_POLL_MS, signal);
    await freezeIfHalted();
  }
}

function record(state, id, role, attempt, model, result) {
  state.saveOutput(`${id}-${role}-${attempt}.json`, result.raw);
  state.recordRun({
    ticket: id,
    role,
    attempt,
    model,
    cwd: result.cwd,
    ...measured(result),
    verdict: result.verdict,
  });
}

async function verdict(config, state, job, attempt, signal) {
  const head = git(config.repo, "rev-parse", "HEAD");
  state.note(job.id, { verifying: head });
  const result = await judge(config, job, signal);
  if (result.held) return { kind: "held", verifying: head };
  record(state, job.id, "verifier", attempt, result.model, { ...result, cwd: config.tree });
  if (!result.ok && LIMIT.test(result.error)) return { ...pause(`The verifier stopped at the account's limit: ${result.error}`), verifying: head };
  if (!result.ok) return block(`Verifier run failed: ${result.error}`);
  const moved = git(config.repo, "rev-parse", "HEAD") !== head;
  if (moved || git(config.repo, "status", "--porcelain") !== "") {
    return block("Verifier changed the repository; its verdict is void");
  }
  if (result.verdict === undefined) return block("Verifier gave no VERDICT line");
  if (result.verdict === "FAIL") return retry(`A non-author verifier failed the change:\n\n${result.text}`);
  return { kind: "pass", verdict: result.verdict, text: result.text, tested: head };
}

async function lookBeside(config, state, id, number, round) {
  try {
    return await lookAtRound(config, state, id, round, await viewPull(config, number));
  } catch (error) {
    logOnce(state, `${id}: could not look at the tests at GitHub: ${tail(String(error.message ?? error), 3)}`);
    return { round, outcome: { kind: "pending" } };
  }
}

async function besideRound(config, state, job, attempt) {
  const head = git(config.repo, "rev-parse", "HEAD");
  const sent = hasMoved(config.repo) ? withoutWork(config.repo, job.id) : head;
  let pr;
  try {
    pr = await openDraft(config, job.id, job.branch, sent);
  } catch (error) {
    const why = tail(String(error.message ?? error), 3);
    if (refusedBy(error)) return block(`GitHub refused the branch, so the tests could not start: ${why}`);
    return { ...pause(`GitHub could not be reached, so the tests could not start: ${why}`), verifying: head };
  }
  let round = newRound(state, job.id, state.working[job.id]?.round, sent, attempt === 1 ? "the builder's change" : "the builder's fix");
  state.note(job.id, { pr, round });
  const stop = new AbortController();
  const done = new AbortController();
  const judging = verdict(config, state, job, attempt, stop.signal).finally(() => done.abort());
  judging.catch(() => {});
  let outcome;
  for (;;) {
    const last = done.signal.aborted;
    ({ round, outcome } = await lookBeside(config, state, job.id, pr.number, round));
    state.note(job.id, { round });
    await freezeIfHalted();
    if (last || outcome.kind === "failed" || outcome.kind === "stuck") break;
    await waitOrAbort(pollDelay(config, state), done.signal);
  }
  const answered = done.signal.aborted;
  if (!answered) stop.abort();
  const judged = await judging;
  if (judged.kind !== "pass") round = leaveRound(state, job.id, round, "the change did not pass the judge");
  const seen = { pr, round };
  if (outcome.kind === "stuck") return { ...block(outcome.reason), ...seen };
  if (outcome.kind === "failed") return { ...retry(answered && judged.kind === "retry" ? `${outcome.finding}\n\n${judged.message}` : outcome.finding), ...seen };
  return judged.kind === "pass" ? { ...judged, judged: head, ...seen } : { ...judged, ...seen };
}

function judging(config, state, job, attempt) {
  return config.proof === "github" ? besideRound(config, state, job, attempt) : verdict(config, state, job, attempt);
}

async function writeDocs(config, state, job, attempt) {
  await notify(config, state, `${job.label}: attempt ${attempt} · documenting`);
  const step = await document(config, state, job, attempt);
  if (step.kind === "held") return { kind: "held", verifying: git(config.repo, "rev-parse", "HEAD"), undocumented: true };
  if (step.kind !== "failed") return step;
  if (!LIMIT.test(step.error)) return block(`Documentation writer run failed: ${step.error}`);
  return { ...pause(`The documentation writer stopped at the account's limit: ${step.error}`), finding: "The documentation writer stopped at the account's limit before it finished. Check that your change is committed and the working tree is clean, and change nothing else." };
}

function progress(label, step) {
  if (step.kind === "ok") return `${label} passed`;
  if (step.kind === "pass") return `verdict ${step.verdict}`;
  if (step.kind === "retry") return `${label} failed, sent back to the builder`;
  if (step.kind === "pause") return `${label} paused`;
  if (step.kind === "held") return `${label} waits for Resume`;
  return `${label} stopped the ticket`;
}

async function runChecks(config, state, tag, checks) {
  let step = ok();
  for (const [label, perform] of checks) {
    step = await perform();
    await notify(config, state, `${tag} · ${progress(label, step)}`, step.kind === "retry" || step.kind === "block" ? step.message : "");
    if (step.kind !== "ok") break;
  }
  return step;
}

async function runBuild(config, state, job, tag, request) {
  const line = checkLine(config);
  const controller = new AbortController();
  if (line !== undefined) clearRequests(config.repo);
  const watching = line !== undefined ? watchRequests(config, state, job, tag, line, controller.signal) : undefined;
  try {
    const result = await build(config, { ...job, ...request });
    if (result.session !== undefined) state.note(job.id, { session: result.session });
    return result;
  } finally {
    controller.abort();
    if (watching !== undefined) await watching;
  }
}

async function notesBack(config, state, job) {
  if (job.breaking || !hasMoved(config.repo) || !(await lookAtNotes(config.home, state))) return;
  await notify(config, state, `${job.label}: waiting for the notes folder`);
  do {
    await sleep(config.notesPollMs ?? 30_000);
    await freezeIfHalted();
  } while (await lookAtNotes(config.home, state));
}

const afterNotes = (config, state, job, perform) => async () => {
  await notesBack(config, state, job);
  return perform();
};

async function keepNotes(config, state) {
  await deliver(config.home, state, (name, item) => {
    const status = state.tickets[name]?.status;
    return item.entry === undefined || status === "merged" || closedAt(config.repo, config.base).has(name);
  });
}

async function attemptOnce(config, state, job, attempt, feedback, session) {
  const tag = `${job.label}: attempt ${attempt}`;
  await notify(config, state, `${tag} · building`);
  let result = await runBuild(config, state, job, tag, { feedback, session });
  if (result.held) return { step: { kind: "held" }, session };
  record(state, job.id, "builder", attempt, result.model, { ...result, cwd: config.tree });
  session = result.session ?? session;
  if (!result.ok && LIMIT.test(result.error)) return { step: pause(`The builder stopped at the account's limit: ${result.error}`), session };
  if (!result.ok) return { step: block(`Builder run failed: ${result.error}`), session };
  if (!hasCommit(config)) {
    await notify(config, state, `${tag} · ended without a commit, continued once`);
    result = await runBuild(config, state, job, tag, { session, continuing: true });
    if (result.held) return { step: { kind: "held" }, session };
    record(state, job.id, "builder-continued", attempt, result.model, { ...result, cwd: config.tree });
    session = result.session ?? session;
    if (!result.ok && LIMIT.test(result.error)) return { step: pause(`The builder stopped at the account's limit: ${result.error}`), session };
    if (!result.ok) return { step: block(`Builder run failed: ${result.error}`), session };
    if (!hasCommit(config)) {
      await notify(config, state, `${tag} · no commit after being continued, sent back`);
      return { step: retry(noCommitMessage()), session };
    }
  }
  const line = checkLine(config);
  const [label, gates] = roundLine(config);
  const checks = [
    ["branch checks", () => inspect(config, job)],
    [label.toLowerCase(), () => command(config, state, job, label, gates)],
    ...(line !== undefined ? [["check", () => check(config, state, job)]] : []),
    ...(documented(config) ? [["documentation", afterNotes(config, state, job, async () => byOthers(await writeDocs(config, state, job, attempt)))]] : []),
    ["verifier", afterNotes(config, state, job, async () => byOthers(await judging(config, state, job, attempt)))],
  ];
  const step = await runChecks(config, state, tag, checks);
  return { step, session };
}

async function reverify(config, state, job, attempt, headAtPause, undocumented) {
  const tag = `${job.label}: attempt ${attempt}`;
  const changed = git(config.repo, "rev-parse", "HEAD") !== headAtPause;
  const [label, gates] = roundLine(config);
  const checks = [
    ...(changed ? [[label.toLowerCase(), () => command(config, state, job, label, gates)]] : []),
    ...(changed && checkLine(config) !== undefined ? [["check", () => check(config, state, job)]] : []),
    ...(undocumented ? [["documentation", afterNotes(config, state, job, async () => byOthers(await writeDocs(config, state, job, attempt)))]] : []),
    ["verifier", afterNotes(config, state, job, async () => byOthers(await judging(config, state, job, attempt)))],
  ];
  return await runChecks(config, state, tag, checks);
}

async function work(config, state, job, earlier = {}) {
  let feedback = earlier.feedback;
  let session = earlier.session;
  let from = earlier.attempts ?? 0;
  let plan = earlier.plan;
  let planning = earlier.planning;
  state.note(job.id, { proof: config.proof });
  if (earlier.passed !== undefined) return { ...earlier.passed, attempts: from, session };
  if (earlier.verifying !== undefined) {
    const attempt = from + 1;
    const step = await reverify(config, state, job, attempt, earlier.verifying, earlier.undocumented);
    if (step.kind === "pass") return { ...step, attempts: attempt, session, last: earlier.last ?? earlier.attempts + config.maxAttempts };
    if (step.kind === "block") return { ...step, attempts: attempt, session };
    if (stops(step)) return { ...step, attempts: attempt - 1, session, finding: step.finding ?? feedback, plan, planning };
    feedback = step.message;
    from = attempt;
  }
  const fresh = earlier.planning ?? (from === 0 && session === undefined && earlier.kept === undefined && !hasCommit(config));
  if (fresh && job.unknownLenses.length > 0) await notify(config, state, `${job.label}: arena · unknown lenses ignored`, job.unknownLenses.join(", "));
  if (fresh && (job.lenses !== undefined || job.routed)) {
    state.note(job.id, { planning: true });
    const decided = await arena(config, state, job);
    if (decided.kind === "block") return byOthers({ ...decided, attempts: 0 });
    if (decided.kind === "held") return byOthers({ ...decided, attempts: 0, session, planning: true });
    if (decided.kind === "pause") return byOthers({ ...decided, attempts: 0, session });
    plan = decided.plan;
    planning = false;
    state.note(job.id, { planning, plan, heard: undefined });
  }
  const last = earlier.last ?? from + config.maxAttempts;
  if (config.proof === "github") state.note(job.id, { last });
  for (let attempt = from + 1; attempt <= last; attempt += 1) {
    const kept = !fresh && attempt === (earlier.attempts ?? 0) + 1 ? earlier.kept : undefined;
    state.note(job.id, { attempts: attempt - 1, finding: feedback, session, verifying: undefined, undocumented: undefined, passed: undefined });
    if (isPaused(state, job)) return { kind: "held", attempts: attempt - 1, session, finding: feedback, plan, planning, kept };
    const outcome = await attemptOnce(config, state, { ...job, arena: plan, kept }, attempt, feedback, session);
    session = outcome.session;
    if (outcome.step.kind === "pass") return { ...outcome.step, attempts: attempt, session, last };
    if (outcome.step.kind === "block") return { ...outcome.step, attempts: attempt, session };
    if (stops(outcome.step)) return { ...outcome.step, attempts: attempt - 1, session, finding: outcome.step.finding ?? feedback, plan, planning };
    feedback = outcome.step.message;
  }
  return { kind: "block", attempts: last, session, message: `Still failing after ${last} attempts. Last finding:\n${feedback}` };
}

function close(config, state, job, result) {
  const { repo } = config;
  const dir = workDir(job.id);
  writeShared(config, `${dir}/1-plan/ticket.md`, readFileSync(join(repo, job.ticket), "utf8"));
  for (const name of ["gates", "check", "docs"]) {
    const saved = join(state.dir, "logs", `${job.id}-${name}.txt`);
    if (existsSync(saved)) writeShared(config, `${dir}/4-test/${name}.txt`, readFileSync(saved, "utf8"));
  }
  writeShared(config, `${dir}/4-test/verdict.md`, result.text);
  git(repo, "add", dir);
  commitStaged(repo, `${job.id}: record plan, test output and verdict ${result.verdict}`);
  closeOut(config, job.id);
}

function keepWork(config, state, job) {
  const { repo } = config;
  if (git(repo, "branch", "--show-current") !== job.branch || git(repo, "status", "--porcelain") === "") return undefined;
  quietGit(repo, "add", "-A", "--ignore-errors");
  try {
    git(repo, "commit", "-q", "--no-verify", "-m", `${job.id}: unfinished work, kept when the ticket stopped`);
  } catch (error) {
    state.log(`${job.id}: could not keep the unfinished work: ${tail(String(error.message ?? error), 3)}`);
    return undefined;
  }
  return git(repo, "rev-parse", "HEAD");
}

function replay(repo, commit, merge) {
  try {
    git(repo, "cherry-pick", "--no-commit", ...(merge ? ["-m", "1"] : []), commit);
  } catch (error) {
    if (git(repo, "status", "--porcelain") === "") throw error;
  }
}

function takeBack(repo, id, kept) {
  if (kept === undefined) return;
  const movedOff = quietGit(repo, "rev-parse", "--verify", "-q", `refs/heads/kept/${id}`) === kept;
  if (quietGit(repo, "merge-base", "--is-ancestor", "HEAD", kept) !== undefined) git(repo, "merge", "-q", "--ff-only", kept);
  const [, , secondParent] = git(repo, "rev-list", "--parents", "-n", "1", kept).split(" ");
  if (git(repo, "rev-parse", "HEAD") === kept) {
    if (secondParent === undefined) git(repo, "reset", "-q", "HEAD~1");
  } else if (movedOff) {
    replay(repo, kept, secondParent !== undefined);
  }
  if (movedOff) git(repo, "branch", "-q", "-D", `kept/${id}`);
}

function stashLeftover(repo, id) {
  const changed = git(repo, "status", "--porcelain", "--untracked-files=all").split("\n");
  const left = changed.some((line) => line !== "" && !line.endsWith("/"));
  if (left) git(repo, "stash", "push", "--include-untracked", "-m", `orchestrator ${id}`);
  return left;
}

function leaveBranch(config, id) {
  stashLeftover(config.repo, id);
  git(config.repo, "switch", config.base);
}

function unjudged(config, state) {
  return candidates(config.repo, appOf(state), state.tickets).filter(({ id }) => state.tickets[id] === undefined || resumes(state, id));
}

function resumes(state, id) {
  const entry = state.tickets[id];
  return entry?.status === "resume" && (entry.notBefore === undefined || Date.parse(entry.notBefore) <= state.now().getTime());
}

function earlier(state, id) {
  const entry = state.tickets[id];
  if (entry?.status !== "resume") return undefined;
  return { feedback: entry.finding, session: entry.session, attempts: entry.attempts ?? 0, verifying: entry.verifying, undocumented: entry.undocumented, kept: entry.kept, plan: entry.plan, planning: entry.planning, passed: entry.passed, heard: entry.heard, proof: entry.proof, last: entry.last, round: entry.pr?.round };
}

function markStarted(state, job, extra) {
  const { feedback, ...before } = earlier(state, job.id) ?? { attempts: 0 };
  state.note(job.id, { run: process.pid, branch: job.branch, finding: feedback, ...before, ...extra });
}

function unblocked(config, state) {
  return inOrder(unjudged(config, state).filter(({ needs }) => needs.length === 0), readOrder(rootOf(state)).up);
}

function startable(config, state, away) {
  const withoutNotes = (one) => one.breaking || state.tickets[one.id] !== undefined;
  return unblocked(config, state).filter((one) => heldFor(state, one) === undefined && (!away || withoutNotes(one)));
}

export function parked(config, state) {
  return unblocked(config, state).map((one) => ({ id: one.id, why: heldFor(state, one) })).filter(({ why }) => why !== undefined);
}

export function ready(config, state) {
  return unblocked(config, state).map(({ id }) => id);
}

export function queue(config, state) {
  return startable(config, state).map(({ id }) => id);
}

export function held(config, state) {
  return unjudged(config, state).filter(({ needs }) => needs.length > 0).map(({ id, needs }) => ({ id, on: needs }));
}

function capReached(config, state) {
  return state.startedToday() >= config.dailyCap;
}

function lacksRoom(config, state, wanted) {
  const short = shortage(state.dir, config);
  if (short === undefined) clearAlert(state, "disk-space");
  else if (wanted) writeAlert(state, "disk-space", short);
  return short !== undefined;
}

function preflight(config, state) {
  const { repo, base } = config;
  if (git(repo, "status", "--porcelain") !== "") return "working tree is not clean";
  if (git(repo, "branch", "--show-current") !== base) return `not on ${base}`;
  if (capReached(config, state)) return `daily cap of ${config.dailyCap} reached`;
  return undefined;
}

function jobFor(config, id) {
  const ticket = `tickets/ready/${id}.md`;
  const text = readFileSync(join(config.repo, ticket), "utf8");
  const title = titleOf(text, id);
  const asked = arenaOf(text) ?? (config.arenaAuto ? { auto: true } : undefined);
  const { lenses, unknown } = lensesFor(config, asked);
  return { id, title, ticket, breaking: isBreaking(text), epic: epicOf(text), effort: effortOf(text), hard: isHard(text), lenses, routed: asked?.auto === true, unknownLenses: unknown, branch: `agent/${id}`, label: `${id} ${title}`, design: `${workDir(id)}/2-design/design.md`, report: `${workDir(id)}/3-build/report.md` };
}

function refusal(config, state, job) {
  if (job.effort !== undefined && !EFFORTS.includes(job.effort)) return notALevel("Its Effort line says", job.effort, "delete the line");
  if (git(config.repo, "branch", "--list", job.branch) === "" || earlier(state, job.id) !== undefined) return undefined;
  return "Branch already exists";
}

async function taken(config, state, job) {
  const reason = refusal(config, state, job);
  if (reason === undefined) return false;
  state.setTicket(job.id, { ...state.tickets[job.id], status: "blocked", branch: job.branch, reason });
  await notify(config, state, `${job.label}: blocked`, reason);
  return true;
}

function resumeTime(config, state, message) {
  const nowMs = state.now().getTime();
  return new Date(nextLimitReset(message, nowMs) ?? nowMs + (config.pauseMs ?? 0)).toISOString();
}

function proofFields(state, id, result) {
  const { judged, round, last, pr, tested } = result;
  const mark = state.working[id];
  if (mark?.proof !== "github") return { proof: mark?.proof, tested };
  const limit = last ?? mark.last;
  const opened = pr ?? mark.pr;
  return { proof: mark.proof, limit, pr: opened && { ...opened, judged, round }, ...(stops(result) ? { last: limit } : {}) };
}

async function settle(config, state, job, result) {
  if (result.kind === "pass" && autoMerges(config, result) && isPaused(state, job)) {
    const { kind, verdict, text, attempts, session, judged, round, pr, last, tested } = result;
    return settle(config, state, job, { kind: "held", others: true, passed: { kind, verdict, text, judged, round, pr, last, tested }, attempts, session });
  }
  if (result.kind === "pass") {
    close(config, state, job, result);
    const decision = { id: job.id, action: "merge", by: `the orchestrator (verdict ${result.verdict}, auto-merge on)` };
    const finding = `A non-author verifier passed the change (${result.verdict}):\n\n${result.text}`;
    const proof = proofFields(state, job.id, result);
    state.setTicket(job.id, { status: "review", branch: job.branch, verdict: result.verdict, attempts: result.attempts, session: result.session, finding, ...proof },autoMerges(config, result) ? { decision } : undefined);
    const logged = hasMoved(config.repo) ? "Its entry goes into the notes folder when it merges." : rejectsLog(config.repo) ? `Its files stay in ${workDir(job.id)}/: ${ALLOW_LOG}.` : "Its entry is in docs/ADR.md on that branch.";
    await notify(config, state, `${job.label}: ready to merge (${result.verdict})`, `Branch ${job.branch}, ${result.attempts} attempt(s). ${logged}`);
    return "review";
  }
  const kept = result.others ? undefined : keepWork(config, state, job);
  if (stops(result)) {
    const byOwner = result.kind === "held";
    const notBefore = byOwner ? undefined : resumeTime(config, state, result.message);
    state.setTicket(job.id, { status: "resume", branch: job.branch, reason: byOwner ? HELD_REASON : result.message, finding: result.finding, attempts: result.attempts, session: result.session, notBefore, verifying: result.verifying, undocumented: result.undocumented, kept: kept ?? (byOwner ? result.kept : undefined), plan: result.plan, planning: result.planning, passed: result.passed, heard: state.working[job.id]?.heard, ...proofFields(state, job.id, result) });
    await notify(config, state, `${job.label}: ${byOwner ? "waits for Resume" : "paused, it continues by itself"}`, byOwner ? HELD_REASON : `Continues at ${notBefore}.\n${result.message}`);
    return byOwner ? "held" : "paused";
  }
  state.setTicket(job.id, { status: "blocked", branch: job.branch, reason: result.message, attempts: result.attempts, session: result.session, kept, ...proofFields(state, job.id, result) });
  await notify(config, state, `${job.label}: blocked`, result.message);
  return "blocked";
}

async function handle(config, state, id) {
  const job = jobFor(config, id);
  if (await taken(config, state, job)) return "blocked";
  const local = attemptConfig(config, state, job);
  const pidsBefore = pidsSnapshot();
  const before = earlier(state, id);
  markStarted(state, job, { before: [...pidsBefore] });
  if (before === undefined) {
    state.countStart();
    git(config.repo, "switch", "-c", job.branch, config.base);
  } else {
    git(config.repo, "switch", job.branch);
    reopen(config, id);
    takeBack(config.repo, id, before.kept);
  }
  await notify(config, state, `${job.label}: ${before === undefined ? "started" : "continued"}`, `Project ${basename(config.repo)}, branch ${job.branch}`);
  try {
    return await settle(config, state, job, await work(local, state, job, before));
  } catch (error) {
    state.end(id);
    throw error;
  } finally {
    await endAttempt(state, local, id, { before: pidsBefore, orphansOnly: true });
    leaveBranch(config, id);
  }
}

async function land(config, state, id, result) {
  const decision = state.working[id]?.decision;
  if (result !== "review" || decision === undefined) return result;
  let landed;
  try {
    landed = await shipOrMerge(config, state, id, decision);
  } finally {
    state.end(id);
  }
  const title = landed.ok && config.merge === "pr" ? `${id}: ${landed.text}` : `${id}: ${landed.ok ? "merged" : "not merged"}`;
  await notify(config, state, title, landed.ok && config.merge === "pr" ? "" : landed.text);
  const status = state.tickets[id]?.status;
  if (status === "merging") return "merging";
  if (status === "resume") return "resumed";
  return landed.ok ? "merged" : "blocked";
}

function attemptConfig(config, state, job) {
  const size = config.portBlock ?? 10;
  const port = portFor(rootOf(state), { app: appOf(state), ticket: job.id, pid: process.pid, base: config.portBase ?? 4510, size });
  const dir = join(state.dir, "attempt-homes", job.id);
  rmSync(dir, { recursive: true, force: true });
  const attemptHome = join(dir, "home");
  mkdirSync(attemptHome, { recursive: true });
  const proof = state.working[job.id]?.proof ?? state.tickets[job.id]?.proof ?? proofOf(config);
  return { ...config, ticket: job.id, paused: () => isPaused(state, job), port, attemptHome, proof };
}

async function endAttempt(state, local, id, reapOptions) {
  await reapByCwd(local.tree ?? local.repo, (line) => state.log(line), reapOptions);
  endTicket(rootOf(state), appOf(state), id);
  rmSync(join(state.dir, "attempt-homes", id), { recursive: true, force: true });
}

function treeFor(config, state, job) {
  const tree = join(state.dir, "worktrees", job.id);
  rmSync(tree, { recursive: true, force: true });
  git(config.repo, "worktree", "prune");
  const before = earlier(state, job.id);
  if (before === undefined) git(config.repo, "worktree", "add", "-q", "-b", job.branch, tree, config.base);
  else {
    git(config.repo, "worktree", "add", "-q", tree, job.branch);
    reopen({ ...config, repo: tree }, job.id);
    takeBack(tree, job.id, before.kept);
  }
  const shared = git(config.repo, "rev-parse", "--path-format=absolute", "--git-common-dir");
  return { ...attemptConfig(config, state, job), repo: tree, tree, writable: [shared] };
}

async function treeOrBlock(config, state, job) {
  try {
    return treeFor(config, state, job);
  } catch (error) {
    const reason = `Could not make a checkout for the ticket: ${error.message}`;
    state.setTicket(job.id, { status: "blocked", branch: job.branch, reason });
    await notify(config, state, `${job.label}: blocked`, reason);
    return undefined;
  }
}

async function dropTree(config, state, local, id) {
  await endAttempt(state, local, id);
  try {
    stashLeftover(local.tree, id);
  } catch {}
  dropCheckout(config.repo, local.tree);
}

async function prepare(local) {
  const line = setupLine(local);
  if (line === "") return ok();
  const outcome = await runLine(local, line);
  if (outcome.code === 0 && !outcome.timedOut) return ok();
  return block(`Setting up the ticket's checkout (${line}) failed:\n${tail(outcome.stdout + outcome.stderr, 40)}`);
}

async function buildInTree(local, state, job, again) {
  try {
    if (again === undefined) {
      const set = await prepare(local);
      if (set.kind === "block") return { ...set, attempts: 0 };
    }
    return await work(local, state, job, again ?? earlier(state, job.id));
  } catch (error) {
    return { kind: "block", attempts: 0, message: `The orchestrator failed on this ticket: ${error.message}` };
  }
}

async function catchUp(local, state, job, result) {
  if (contains(local.tree, local.base, "HEAD")) return result;
  const moved = `While you worked, other tickets were merged into ${local.base}.`;
  const recheck = changesResult(local.tree, "HEAD", local.base);
  try {
    mergeKeepingLog(local.tree, ["-q", "--no-edit", local.base], "ours");
  } catch {
    const files = changedFiles(local.tree, "--diff-filter=U");
    quietGit(local.tree, "merge", "--abort");
    await notify(local, state, `${job.label}: conflicts with ${local.base}, sent back to the builder`);
    return retry(`${moved} Your branch now conflicts with it. Run git merge ${local.base} on this branch, resolve every conflict so that both your change and theirs keep working, and commit the merge. Do not rebase and do not discard their work. The files in conflict: ${files.join(", ")}.`);
  }
  if (!recheck) {
    await notify(local, state, `${job.label}: brought up to date with ${local.base}, gates and check skipped, it brought only decision log, changelog, ticket or work files`);
    return catchUp(local, state, job, result);
  }
  await notify(local, state, `${job.label}: brought up to date with ${local.base}, checking again`);
  for (const verify of [() => command(local, state, job, ...roundLine(local)), () => check(local, state, job)]) {
    const step = await verify();
    if (step.kind === "ok") continue;
    await notify(local, state, `${job.label}: no longer passes with ${local.base} merged in, sent back to the builder`);
    return retry(`${moved} ${local.base} was merged into your branch without conflicts, but the result no longer passes:\n\n${step.message}`);
  }
  return catchUp(local, state, job, { ...result, tested: git(local.tree, "rev-parse", "HEAD") });
}

async function landFromTree(config, state, { job, local, result }) {
  try {
    const autoMerging = result.kind === "pass" && autoMerges(config, result);
    const final = autoMerging ? await catchUp(local, state, job, result) : result;
    if (final.kind === "retry") return final;
    const status = await settle(local, state, job, final);
    await dropTree(config, state, local, job.id);
    return await land(config, state, job.id, status);
  } catch (error) {
    await dropTree(config, state, local, job.id);
    state.setTicket(job.id, { status: "blocked", branch: job.branch, reason: `The orchestrator failed on this ticket: ${error.message}` });
    await notify(config, state, `${job.label}: blocked`, error.message);
    return "blocked";
  }
}

function mergeTurns(state) {
  let ahead;
  let free = Promise.resolve();
  const turn = (job, merge) => {
    const behind = ahead?.id;
    ahead = job;
    if (behind !== undefined) {
      state.note(job.id, { behind });
      state.log(`${job.label}: ${turnWait(behind)}`);
    }
    const mine = free.then(() => {
      if (behind !== undefined) {
        state.note(job.id, { behind: undefined });
        state.log(`${job.label}: its turn to merge has come, going on`);
      }
      return merge();
    }).finally(() => {
      if (ahead === job) ahead = undefined;
    });
    free = mine.catch(() => {});
    return mine;
  };
  turn.isFree = () => ahead === undefined;
  return turn;
}

function ticker(nextDelayMs, task) {
  let stopped = false;
  let timer;
  let inFlight = Promise.resolve();
  const schedule = () => {
    timer = setTimeout(tick, nextDelayMs());
  };
  const tick = () => {
    inFlight = freezeIfHalted().then(task).catch(() => {});
    inFlight.then(() => {
      if (!stopped) schedule();
    });
  };
  schedule();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await inFlight;
  };
}

async function look(config, state) {
  await settleBringOver(config, state);
  return syncMerging(config, state);
}

function watchMerging(config, state, fillOnce) {
  return ticker(
    () => pollDelay(config, state),
    async () => {
      await look(config, state);
      if (fillOnce) await fillOnce();
    },
  );
}

function watchQueue(config, state, fillOnce) {
  return ticker(() => config.poolPollMs ?? QUEUE_POLL_MS, fillOnce);
}

async function buildRound(config, state, build) {
  const stopWatch = watchMerging(config, state);
  try {
    return await build();
  } finally {
    await stopWatch();
  }
}

const projectCap = (config, state) => capOf(readLimits(rootOf(state)), appOf(state), config.parallel ?? 1);

function roomLeft(config, state, poolSize) {
  const cap = projectCap(config, state);
  const shared = readLimits(rootOf(state)).total !== undefined;
  const places = shared && cap > 0 ? Infinity : cap - poolSize;
  return Math.max(0, Math.min(places, config.dailyCap - state.startedToday()));
}

async function fleetBuild(config, state, checker) {
  const pool = new Map();
  const turn = mergeTurns(state);
  const outcomes = [];
  let paused = false;
  let short = false;
  let away;
  let filling;
  let checking;
  let pending = false;
  let added = () => {};

  const carry = async (job, local) => {
    let result = await buildInTree(local, state, job);
    for (let last; ; ) {
      if (result.kind === "pause" && !paused) {
        paused = true;
        state.writeWaiting({ reason: "account limit", since: state.now().toISOString(), until: resumeTime(config, state, result.message), tickets: queue(config, state) });
      }
      const landing = () => landFromTree(config, state, { job, local, result });
      const outcome = await (result.kind === "pass" && autoMerges(config, result) ? turn(job, landing) : landing());
      if (outcome.kind !== "retry") return { id: job.id, outcome };
      last ??= result.attempts + config.maxAttempts;
      result = await buildInTree(local, state, job, { feedback: outcome.message, session: result.session, attempts: result.attempts, last });
    }
  };

  const admitOne = async (id) => {
    const job = jobFor(config, id);
    if (await taken(config, state, job)) {
      endTicket(rootOf(state), appOf(state), id);
      outcomes.push("blocked");
      return;
    }
    markStarted(state, job);
    const local = await treeOrBlock(config, state, job);
    if (local === undefined) {
      endTicket(rootOf(state), appOf(state), id);
      outcomes.push("blocked");
      return;
    }
    state.note(id, { tree: local.tree });
    const before = earlier(state, job.id);
    if (before === undefined) state.countStart();
    await notify(config, state, `${job.label}: ${before === undefined ? "started" : "continued"}`, `Project ${basename(config.repo)}, branch ${job.branch}, alongside ${pool.size} other(s), ports from ${local.port}`);
    pool.set(id, carry(job, local));
    added();
  };

  const writeBase = async () => {
    if (!turn.isFree()) return;
    const id = pendingDecisions(state.dir).find((decision) => decision.action === "merge")?.id;
    await turn({ id, label: id }, async () => {
      await drainInbox(config, state);
      await applyDecisions(config, state);
      checker.apply();
    });
  };

  const fill = async () => {
    try {
      do {
        pending = false;
        await writeBase();
        dropStarts(rootOf(state), appOf(state));
        if (paused) return;
        away = await notesAway(config, state);
        for (const one of startable(config, state, away)) {
          const { id } = one;
          if (pool.has(id)) continue;
          const urgent = away !== undefined && one.breaking;
          if (roomLeft(config, state, urgent ? 0 : pool.size) <= 0) break;
          if (short && shortage(state.dir, config) !== undefined) return;
          short = lacksRoom(config, state, true);
          if (short) return;
          if (!admit(rootOf(state), { app: appOf(state), ticket: id, pid: process.pid, rank: rankOf(one, readOrder(rootOf(state)).up), cap: config.parallel ?? 1 }) && !urgent) break;
          await admitOne(id);
        }
      } while (pending);
      checking ??= checker.ask()?.then(fillAfterCheck);
    } finally {
      filling = undefined;
    }
  };

  const fillOnce = () => {
    pending = true;
    filling ??= fill();
    return filling;
  };

  const fillAfterCheck = async () => {
    checking = undefined;
    try {
      await fillOnce();
    } catch (error) {
      state.log(`waits: nothing started after the check: ${error.message}`);
    }
  };

  const heldByNumbers = () =>
    !paused && !short && isSet(rootOf(state), appOf(state)) && config.dailyCap > state.startedToday() && startable(config, state, away).some(({ id }) => !pool.has(id));

  const stopMerge = watchMerging(config, state, fillOnce);
  const stopQueue = watchQueue(config, state, fillOnce);
  try {
    await fillOnce();
    while (pool.size > 0 || checking !== undefined || heldByNumbers()) {
      if (pool.size === 0 && checking === undefined) {
        await sleep(config.poolPollMs ?? QUEUE_POLL_MS);
        await freezeIfHalted();
        continue;
      }
      const grown = new Promise((resolve) => {
        added = resolve;
      });
      const finished = await Promise.race([...pool.values(), checking, grown].filter(Boolean));
      if (finished === undefined) continue;
      pool.delete(finished.id);
      outcomes.push(finished.outcome);
      checker.askAgainLater();
      await fillOnce();
    }
  } finally {
    await stopMerge();
    await stopQueue();
    dropStarts(rootOf(state), appOf(state));
  }
  const held = away && startable(config, state, away).length < queue(config, state).length;
  return [summary(outcomes), held && "no notes"].filter(Boolean).join(", ") || "skipped";
}

function summary(outcomes) {
  if (outcomes.length === 1) return outcomes[0];
  const count = (word) => outcomes.filter((outcome) => outcome === word).length;
  return ["merged", "merging", "resumed", "review", "paused", "held", "blocked"].filter((word) => count(word) > 0).map((word) => `${count(word)} ${word}`).join(", ");
}

function classified(config, state, entry) {
  const target = addTo(entry.text);
  if (target === undefined) return { ...entry, kind: "idea" };
  const reason = joinReason(config.repo, state.tickets, target);
  return reason === undefined ? { ...entry, kind: "addition", target } : { ...entry, kind: "idea", target, reason };
}

function demoteHeadings(text) {
  return text.replace(/^(#+)(\s)/gm, "$1#$2");
}

function withoutTitleAndAddTo(text) {
  return text.replace(/^#\s+.+\n+/, "").replace(/^Add to:[ \t]*\S+.*\n?/im, "").trim();
}

function addToTicket(repo, target, entry) {
  const title = titleOf(entry.text, entry.name);
  const section = `## Added ${today()}: ${title}\n\n${demoteHeadings(withoutTitleAndAddTo(entry.text))}\n`;
  const path = join("tickets/ready", `${target}.md`);
  const ticketText = readFileSync(join(repo, path), "utf8");
  const updated = /\n## Constraints\b/.test(ticketText)
    ? ticketText.replace(/\n## Constraints\b/, `\n\n${section}\n## Constraints`)
    : `${ticketText.trimEnd()}\n\n${section}`;
  writeFileSync(join(repo, path), updated);
  git(repo, "add", path);
  git(repo, "commit", "-q", "-m", `${target}: added: ${title}`);
  return title;
}

export function inboxIdeas(config, state) {
  const ideas = inboxEntries(state.dir).map((entry) => classified(config, state, entry)).filter((entry) => entry.kind === "idea");
  const ids = forecastIds(config.repo, ideas.length);
  return ideas.map((entry, index) => ({ id: ids[index], title: titleOf(entry.text, entry.name) }));
}

export function inboxAdditions(config, state) {
  return inboxEntries(state.dir)
    .map((entry) => classified(config, state, entry))
    .filter((entry) => entry.kind === "addition")
    .map((entry) => ({ id: entry.target, title: titleOf(entry.text, entry.name) }));
}

async function drainInbox(config, state) {
  const entries = inboxEntries(state.dir).map((entry) => classified(config, state, entry));
  if (entries.length === 0) return;
  if (git(config.repo, "status", "--porcelain") !== "" || git(config.repo, "branch", "--show-current") !== config.base) return;
  const ideas = entries.filter((entry) => entry.kind === "idea");
  if (ideas.length > 0) await askFiled(config);
  const ids = forecastIds(config.repo, ideas.length);
  let next = 0;
  for (const entry of entries) {
    if (entry.kind === "addition") {
      const title = addToTicket(config.repo, entry.target, entry);
      rmSync(join(state.dir, "inbox", entry.name));
      await notify(config, state, `added to ${entry.target}`, title);
      continue;
    }
    const id = ids[next++];
    const body = entry.reason === undefined ? entry.text.trimEnd() : entry.text.replace(/^Add to:[ \t]*\S+.*$/im, `Follows: ${entry.target}`).trimEnd();
    const text = `${body}\n\n## Constraints\n- Do not edit gate or CI configuration.\n- Commit locally on the branch \`agent/${id}\`. Do not push.\n`;
    const title = titleOf(body, "ticket");
    commitTicket(config.repo, id, text, `${id}: ${title} (from mission control)`);
    rmSync(join(state.dir, "inbox", entry.name));
    const detail = entry.reason === undefined ? `Project ${basename(config.repo)}, from mission control` : `${entry.target} has ${entry.reason}, so this follows it as its own ticket`;
    await notify(config, state, `${id} ${title}: queued`, detail);
  }
}

export async function tidyUp(config, state) {
  try {
    await keepNotes(config, state);
    await tidy(config, state);
  } catch (error) {
    state.log(`tidy: ${tail(String(error.message ?? error), 3)}`);
  }
}

function savedCommit(config, state, repo, id, { branch, kept }) {
  const made = keepWork({ ...config, repo }, state, { id, branch });
  if (made !== undefined || kept === undefined) return made;
  return [branch, `kept/${id}`].some((name) => quietGit(repo, "rev-parse", "--verify", "-q", `refs/heads/${name}`) === kept) ? kept : undefined;
}

async function recoverTicket(config, state, id, mark) {
  if (mark.decision !== undefined) {
    fileAgain(state.dir, mark.decision);
    state.end(id);
    return state.log(`${id}: stopped before its ${mark.decision.action} was done, it is done at the next run`);
  }
  const { run, branch, tree, before, behind, ...progress } = mark;
  const own = run === process.pid;
  const inTree = tree !== undefined && quietGit(tree, "branch", "--show-current") === branch;
  const repo = inTree ? tree : config.repo;
  const reap = (options) => reapByCwd(repo, (line) => state.log(line), { graceMs: STOP_GRACE_MS, ...options });
  if (inTree) await reap();
  else if (own && before !== undefined) await reap({ before: new Set(before), orphansOnly: true });
  if (!hasBranch(config.repo, branch)) return state.end(id);
  if (git(repo, "branch", "--show-current") === branch) rmSync(resolve(repo, git(repo, "rev-parse", "--git-path", "index.lock")), { force: true });
  const kept = savedCommit(config, state, repo, id, mark);
  state.setTicket(id, { status: "resume", branch, reason: "The run was stopped", ...progress, kept, verifying: kept === undefined ? mark.verifying : undefined });
  const at = git(config.repo, "rev-parse", "--short", branch);
  return state.log(`${id}: stopped, its work is on branch ${branch} at ${at}${kept === undefined ? "" : " with the unfinished changes in that commit"}, it continues ${own ? "at the next run" : "from there"}`);
}

async function putCheckoutBack(config, state) {
  if (!existsSync(state.changing)) return;
  const { repo, base } = config;
  await reapByCwd(repo, (line) => state.log(line), { graceMs: STOP_GRACE_MS, orphansOnly: true, only: "git" });
  rmSync(resolve(repo, git(repo, "rev-parse", "--git-path", "index.lock")), { force: true });
  const marks = Object.entries(state.working);
  const current = git(repo, "branch", "--show-current");
  if (marks.some(([, mark]) => mark.decision === undefined && mark.branch === current)) return;
  quietGit(repo, "rebase", "--abort");
  quietGit(repo, "merge", "--abort");
  const stashed = stashLeftover(repo, "interrupted");
  git(repo, "switch", "-q", base);
  state.log(`a git command was cut off in the main checkout, which is back on ${base}${stashed ? `; what was half done is in the stash "orchestrator interrupted"` : ""}`);
}

function undoUnchecked(config, state) {
  const merge = state.getUnchecked();
  if (merge === undefined) return;
  const { repo, base } = config;
  const [parents, subject] = git(repo, "log", "-1", "--format=%P%x09%s").split("\t");
  const stands = git(repo, "branch", "--show-current") === base && subject === merge.subject && parents.startsWith(`${merge.before} `);
  if (stands) {
    if (quietGit(repo, "reset", "-q", "--keep", merge.before) === undefined) return state.log(`could not undo the unchecked merge on ${base}: the checkout has changes in the way`);
    state.log(`undid "${merge.subject}" on ${base}: its checks had not passed`);
  }
  state.setUnchecked(undefined);
}

const namesIn = (dir) => (existsSync(dir) ? readdirSync(dir) : []);

export async function recover(config, state) {
  const log = (line) => state.log(line);
  const homes = join(state.dir, "attempt-homes");
  const started = new Set([...Object.keys(state.working), ...namesIn(homes)]);
  await endAgentsOfDeadRuns(config, log);
  sweepScratch(config, log);
  await putCheckoutBack(config, state);
  for (const [id, mark] of Object.entries(state.working)) await recoverTicket(config, state, id, mark);
  rmSync(homes, { recursive: true, force: true });
  const open = [...started].find((id) => git(config.repo, "branch", "--show-current") === `agent/${id}`);
  if (open !== undefined) leaveBranch(config, open);
  undoUnchecked(config, state);
  const trees = join(state.dir, "worktrees");
  for (const id of namesIn(trees)) await dropTree(config, state, { tree: join(trees, id) }, id);
}

async function awaitCheck(config, state, checker) {
  for (let checking; queue(config, state).length === 0 && (checking = checker.ask()) !== undefined; ) {
    const nap = new AbortController();
    await Promise.race([checking, sleep(config.poolPollMs ?? 60_000, undefined, { signal: nap.signal })]).finally(() => nap.abort());
    await look(config, state);
    await drainInbox(config, state);
    await applyDecisions(config, state);
    checker.apply();
  }
}

function checkerFor(config, state) {
  const checker = waitChecker(config, state);
  return { ...checker, ask: () => (pausedBy(rootOf(state), appOf(state)) === undefined ? checker.ask() : undefined) };
}

export async function runOnce(config, state, checker = checkerFor(config, state)) {
  if (!state.lock({ run: true })) {
    state.log("another run holds the lock");
    return "locked";
  }
  try {
    await recover(config, state);
    const synced = await look(config, state);
    if (synced.stop) return "stopped";
    const away = await notesAway(config, state);
    await drainInbox(config, state);
    await applyDecisions(config, state);
    checker.apply();
    await tidyUp(config, state);
    await awaitCheck(config, state, checker);
    const next = startable(config, state, away).map(({ id }) => id);
    const short = lacksRoom(config, state, next.length > 0);
    if (next.length === 0) return away && (queue(config, state).length > 0 || queuedNames(config.home).length > 0) ? "no notes" : "idle";
    if (short) return "skipped";
    const problem = preflight(config, state);
    if (problem !== undefined) {
      state.log(`skipped: ${problem}`);
      return "skipped";
    }
    await bringOverFirst(config, state);
    const shared = config.ownCheckouts || hasMoved(config.repo) || isSet(rootOf(state), appOf(state)) || state.tickets[next[0]]?.passed !== undefined;
    const room = Math.min(config.parallel ?? 1, config.dailyCap - state.startedToday());
    if (!shared && room <= 1) {
      checker.ask();
      const result = await buildRound(config, state, () => handle(config, state, next[0]));
      const landed = await land(config, state, next[0], result);
      await awaitCheck(config, state, checker);
      await checker.stop();
      checker.askAgainLater();
      checker.apply();
      return landed;
    }
    return await fleetBuild(config, state, checker);
  } finally {
    await checker.stop();
    await tidyUp(config, state);
    state.clearWaiting();
    state.unlock();
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function resuming(state) {
  return Object.entries(state.tickets).filter(([, entry]) => entry.status === "resume");
}

function nextDayStart(nowMs) {
  const next = new Date(nowMs);
  next.setHours(24, 0, 0, 0);
  return next.getTime();
}

async function waitOut(state, sleep, info, untilMs) {
  const nowMs = state.now().getTime();
  state.writeWaiting({ ...info, since: new Date(nowMs).toISOString(), until: new Date(untilMs).toISOString() });
  await sleep(Math.max(0, untilMs - nowMs));
  await freezeIfHalted();
  state.clearWaiting();
}

export async function runAll(config, state, { once = runOnce, sleep = wait } = {}) {
  state.clearWaiting();
  const results = [];
  const checker = checkerFor(config, state);
  for (let pauses = 0; ; ) {
    const result = await once(config, state, checker);
    const waitsForNotes = (word) => word?.endsWith("no notes") && notesRoot() !== undefined;
    if (waitsForNotes(result) || (result === "locked" && waitsForNotes(results.at(-1)))) {
      if (result !== "locked" && result !== results.at(-1)) results.push(result);
      await waitOut(state, sleep, { reason: "notes folder", tickets: queue(config, state) }, state.now().getTime() + (config.notesPollMs ?? 30_000));
    } else if (result.includes("paused")) {
      if (pauses >= (config.maxPauses ?? 0)) {
        results.push(`${result}, the waits are used up`);
        return results;
      }
      results.push(result);
      pauses += 1;
      const waiting = resuming(state).filter(([, entry]) => entry.notBefore !== undefined);
      const fallback = state.now().getTime() + (config.pauseMs ?? 0);
      const untilMs = waiting.length > 0 ? Math.min(...waiting.map(([, entry]) => Date.parse(entry.notBefore))) : fallback;
      await waitOut(state, sleep, { reason: "account limit", tickets: waiting.map(([id]) => id) }, untilMs);
    } else if (result === "skipped" && capReached(config, state) && queue(config, state).length > 0) {
      if (pauses >= (config.maxPauses ?? 0)) {
        results.push(`daily cap of ${config.dailyCap} reached, the waits are used up`);
        return results;
      }
      results.push(result);
      pauses += 1;
      await waitOut(state, sleep, { reason: "daily cap", tickets: queue(config, state) }, nextDayStart(state.now().getTime()));
    } else if (result === "idle" && watched(state).length > 0) {
      const waiting = watched(state);
      const lastChange = Math.max(...waiting.map((id) => Date.parse(state.tickets[id].updatedAt ?? 0)));
      const named = waiting.map((id) => `${id} (pull request #${state.tickets[id].pr?.number})`).join(", ");
      if (state.now().getTime() - lastChange >= (config.prWaitMs ?? 60 * 60_000)) {
        results.push(`${result}, left waiting without change: ${named}`);
        return results;
      }
      results.push(result);
      await waitOut(state, sleep, { reason: "pull request", tickets: waiting }, state.now().getTime() + pollDelay(config, state));
    } else {
      results.push(result);
      const goesOn = ["merged", "merging", "resumed", "held"].some((word) => result.includes(word));
      const freed = ["blocked", "review"].some((word) => result.includes(word)) && (queue(config, state).length > 0 || watched(state).length > 0);
      if (!goesOn && !freed) return results;
    }
  }
}
