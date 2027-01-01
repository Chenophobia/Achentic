import { lookAtRound, proofOf, refusedBy, roundLine, sentBefore, viewPull } from "./rounds.mjs";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { build, choiceIn, judge, keepRun, lookAgain, noCommitMessage } from "./agents.mjs";
import { note, noteNo } from "./ticketlog.mjs";
import { clearAlert, writeAlert } from "./alertfiles.mjs";
import { CHECK_FAILURE_LABEL, checkLine, runLine, setupLine } from "./check.mjs";
import { closeOut, commitStaged, mergeKeepingLog, onlyRecords, reopen, withoutWork } from "./closing.mjs";
import { applyDecisions, autoMerges, bringOverFirst, cancelFiled, fileAgain, pending as pendingDecisions, settleBringOver, shipOrMerge } from "./decisions.mjs";
import { refuseDeletesFromCopies } from "./branches.mjs";
import { shortage } from "./disk.mjs";
import { tidy } from "./tidy.mjs";
import { ALLOW_LOG, beyondPages, document, documented, dropDraft, isCode, noteFor, rejectsLog, writeLater } from "./docs.mjs";
import { briefOf, checklistOf, checklistRecord, filedWords, madeIn, pagesWord, plainVerdict, readAnswer, unanswered, withOldCopy } from "./judge.mjs";
import { choicesOf, decide, decidedIn, handOver, keepChoices, openChoices, unsettled } from "./architect.mjs";
import { leaveNote, pagesShape, projectNotes } from "./pages.mjs";
import { LIMIT, nextLimitReset } from "./limits.mjs";
import { EFFORTS, notALevel } from "./models.mjs";
import { notify } from "./notify.mjs";
import { changedFiles, contains, dropCheckout, finding, freezeIfHalted, git, namesIn, pidsSnapshot, quietGit, reapByCwd, tail, readText } from "./proc.mjs";
import { endAgentsOfDeadRuns, sweepScratch } from "./scratch.mjs";
import { ALLOWED, securityCheck } from "./security.mjs";
import { writeShared } from "./shareable.mjs";
import { admit, capOf, dropStarts, endTicket, isSet, portFor, readLimits, turnWait } from "./workers.mjs";
import { followed, hasBranch, logOnce, openDraft, pollDelay, syncMerging } from "./ship.mjs";
import { waitChecker } from "./waits.mjs";
import { candidates, epicOf, heldReason, inOrder, isBreaking, pausedBy, rankOf, readOrder } from "./order.mjs";
import { DECIDED, addTo, commitTicket, effortOf, forecastIds, inboxEntries, isHard, joinReason, titleOf, today, workDir } from "../../sensors/lib/tickets.mjs";
import { closedAt, hasMoved } from "../../sensors/lib/log.mjs";
import { ask, deliver, lookAtNotes, notesAway, notesRoot, queueRecord, queuedNames, queuedRecord } from "../../sensors/lib/notes.mjs";
import { askFiled } from "./filed.mjs";

const PROTECTED = [
  "scripts/gates.sh",
  "scripts/no-comments.sh",
  "scripts/check-docs.mjs",
  "scripts/docs-standard.json",
  ALLOWED,
  "biome.json",
  "tsconfig.json",
  "knip.json",
  "AGENTS.md",
  "CLAUDE.md",
  ".github/",
  ".claude/",
];

const STOP_GRACE_MS = 1000;
const QUEUE_POLL_MS = 10_000;
const CANCEL_POLL_MS = 500;

const rootOf = (state) => dirname(state.dir);
const appOf = (state) => basename(state.dir);

const ok = () => ({ kind: "ok" });
const retry = (message) => ({ kind: "retry", message });
const failedRun = (head, output) => ({ ...retry(`${head}:\n${finding(output)}`), output: `${head}:\n${output}` });
const refused = (message, brief) => ({ ...retry(message), no: true, brief });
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
  if (JSON.stringify(decidedIn(readText(join(repo, job.ticket)))) !== JSON.stringify(job.decisions)) {
    return retry(`Only the architect's answer is written under "${DECIDED}", and ${job.ticket} no longer holds exactly that. Put those sections back as the commits "${job.id}: the architect decided" wrote them, take out any other, and commit.`);
  }
  const filed = filedTicket(config, job);
  if (filedWords(readText(join(repo, job.ticket))) !== filedWords(filed)) {
    return retry(`The words of the checklist in ${job.ticket} changed. Only the foreman writes them. Put them back as they were on ${base}, and commit.`);
  }
  const gap = unanswered(readText(join(repo, job.report)), checklistOf(filed));
  return gap === undefined ? ok() : retry(gap);
}

function filedTicket({ repo, base }, job) {
  return quietGit(repo, "show", `${git(repo, "merge-base", base, "HEAD")}:${job.ticket}`) ?? readText(join(repo, job.ticket)) ?? "";
}

const listFile = (state, id) => join(state.dir, "checklists", `${id}.json`);

function saveChecklist(config, state, job, answer, asked) {
  mkdirSync(dirname(listFile(state, job.id)), { recursive: true });
  const record = checklistRecord(answer, asked, madeIn(readText(join(config.repo, job.report))));
  writeFileSync(listFile(state, job.id), `${JSON.stringify(record, null, 2)}\n`);
}

function keep(state, job, name, line, outcome) {
  const text = `$ ${line}\n${outcome.stdout}${outcome.stderr}\nexit ${outcome.code}\n`;
  state.saveOutput(`${job.id}-${name}.txt`, text);
  return text;
}

async function projectLine(config, state, job, { name, label, line, evidence }) {
  const outcome = await runLine(config, line);
  const text = keep(state, job, name, line, outcome);
  if (evidence !== undefined) writeEvidence(config.repo, evidence, text);
  if (outcome.code === 0 && !outcome.timedOut) return ok();
  const reason = outcome.timedOut ? "timed out" : `exited ${outcome.code}`;
  return failedRun(`${label} (${line}) ${reason}`, outcome.stdout + outcome.stderr);
}

function ownChecks(config, state, job) {
  const line = checkLine(config);
  const [label, gates] = roundLine(config);
  return [
    [label.toLowerCase(), () => projectLine(config, state, job, { name: "gates", label, line: gates })],
    ...(line === undefined ? [] : [["check", () => projectLine(config, state, job, { name: "check", label: CHECK_FAILURE_LABEL, line, evidence: "orchestrator-check.txt" })]]),
    ["security checks", () => securityCheck(config, state, job)],
  ];
}

const REQUEST_WORD = /^[A-Za-z0-9-]+$/;
const REQUEST_LIMIT = 6;
const REQUEST_POLL_MS = 300;

function evidenceDir(repo) {
  return join(repo, ".verify-evidence");
}

function writeEvidence(repo, name, text) {
  mkdirSync(evidenceDir(repo), { recursive: true });
  writeFileSync(join(evidenceDir(repo), name), text);
}

function requestFile(repo) {
  return join(evidenceDir(repo), "check-request");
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

const answeredRequests = (repo) => (existsSync(evidenceDir(repo)) ? readdirSync(evidenceDir(repo)).filter((name) => /^check-result-\d+\.txt$/.test(name)).length : 0);

async function answerRequest(config, state, job, line, n, limit, raw, signal, who) {
  const answer = (text) => writeEvidence(config.repo, `check-result-${n}.txt`, text);
  if (n > limit) {
    answer("The limit of 6 check requests for this try is reached.\nexit 2\n");
    return "the limit of 6 is reached";
  }
  const asked = requestedLine(line, raw);
  if (asked === undefined) {
    answer("Refused: the request file must be empty, or hold one flow's name in letters, digits and dashes.\nexit 2\n");
    return "refused, the request did not fit";
  }
  const outcome = await runLine(config, asked, signal);
  const text = keep(state, job, `check-request-${n}`, asked, outcome);
  const note = signal.aborted ? `Ended because the ${who} finished before the check finished.` : outcome.timedOut ? "Timed out." : undefined;
  answer(`${note ? `${note}\n` : ""}${text}`);
  return `exit ${outcome.code}`;
}

async function watchRequests(config, state, job, tag, line, signal, who) {
  const earlierAnswers = answeredRequests(config.repo);
  for (let n = earlierAnswers; !signal.aborted; ) {
    if (existsSync(requestFile(config.repo))) {
      n += 1;
      const raw = readFileSync(requestFile(config.repo), "utf8");
      rmSync(requestFile(config.repo), { force: true });
      await notify(config, state, `${tag} · requested check ${n} started`);
      const said = await answerRequest(config, state, job, line, n, earlierAnswers + REQUEST_LIMIT, raw, signal, who);
      await notify(config, state, `${tag} · requested check ${n} ended (${said})`);
    }
    await waitOrAbort(REQUEST_POLL_MS, signal);
    await freezeIfHalted();
  }
}

function record(state, id, role, attempt, model, result, log = `${id}-${role}-${attempt}.json`) {
  keepRun(state, log, { ticket: id, role, attempt, model, log, cwd: result.cwd, verdict: result.verdict }, result);
}

async function watched(config, state, job, tag, who, task) {
  const line = checkLine(config);
  if (line === undefined) return task();
  const controller = new AbortController();
  if (who === "builder") clearRequests(config.repo);
  else rmSync(requestFile(config.repo), { force: true });
  const watching = watchRequests(config, state, job, tag, line, controller.signal, who);
  try {
    return await task();
  } finally {
    controller.abort();
    await watching;
  }
}

function proofIn({ repo }, copy) {
  if (quietGit(repo, "check-ignore", "-q", ".verify-evidence") === undefined) return copy.data.new;
  const dir = join(evidenceDir(repo), "judge");
  mkdirSync(dir, { recursive: true });
  return dir;
}

async function verdict(config, state, job, attempt, signal) {
  const head = git(config.repo, "rev-parse", "HEAD");
  state.note(job.id, { verifying: head, judged: undefined });
  const filed = filedTicket(config, job);
  const asked = checklistOf(filed);
  const before = git(config.repo, "merge-base", config.base, "HEAD");
  const tag = `${job.label}: attempt ${attempt}`;
  const why = [];
  for (let go = 1; go <= 2; go += 1) {
    const step = await withOldCopy(config, before, async (copy) => {
      const around = { filed, before, copy, asked, proof: proofIn(config, copy), documented: documented(config) };
      const result = await watched(config, state, job, tag, "judge", () => judge(config, job, around, signal));
      if (result.held) return { kind: "held", verifying: head };
      const answer = result.ok ? readAnswer(result.text, asked) : { outcome: "blocked", why: `Verifier run failed: ${result.error}` };
      record(state, job.id, "verifier", attempt, result.model, { ...result, verdict: answer.word, cwd: config.tree });
      if (signal?.aborted) return { kind: "stopped" };
      if (!result.ok && LIMIT.test(result.error)) return { ...pause(`The verifier stopped at the account's limit: ${result.error}`), verifying: head };
      if (git(config.repo, "rev-parse", "HEAD") !== head || git(config.repo, "status", "--porcelain") !== "") {
        return block("Verifier changed the repository; its verdict is void");
      }
      const question = result.ok ? choiceIn(result.text) : undefined;
      if (question) return { kind: "choice", choice: { who: "judge", question, known: result.text } };
      if (answer.outcome === "blocked") {
        why.push(answer.why);
        return undefined;
      }
      saveChecklist(config, state, job, answer, asked);
      if (answer.outcome === "fail") return { ...retry(`A non-author verifier failed the change:\n\n${result.text}`), brief: briefOf(answer, asked) };
      return { kind: "pass", verdict: answer.word, text: plainVerdict(result.text), passedAt: head, judgeSession: result.session, model: result.model, effort: result.effort };
    });
    if (step !== undefined) return step;
    if (go === 1) await notify(config, state, `${tag} · the judge could not judge it, judging once more`, why[0]);
  }
  return block(`The judge could not judge this ticket, tried twice, so the change was not judged.\nFirst: ${why[0]}\nSecond: ${why[1]}`);
}

async function lookBeside(config, state, id, number) {
  try {
    return await lookAtRound(config, state, id, await viewPull(config, number));
  } catch (error) {
    logOnce(state, `${id}: could not look at the tests at GitHub: ${tail(String(error.message ?? error), 3)}`);
    return { kind: "pending" };
  }
}

async function besideRound(config, state, job, attempt) {
  const head = git(config.repo, "rev-parse", "HEAD");
  const built = hasMoved(config.repo) ? withoutWork(config.repo, job.id) : head;
  const sent = sentBefore(config.repo, state.rounds[job.id]?.sha, built);
  const code = state.rounds[job.id] === undefined ? "the builder's change" : "the builder's fix";
  let pr;
  try {
    pr = await openDraft(config, state, job.id, job.branch, sent, code);
  } catch (error) {
    const why = tail(String(error.message ?? error), 3);
    if (refusedBy(error)) return block(`GitHub refused the branch, so the tests could not start: ${why}`);
    return { ...pause(`GitHub could not be reached, so the tests could not start: ${why}`), verifying: head };
  }
  state.note(job.id, { pr });
  const stop = new AbortController();
  const done = new AbortController();
  const verdictRun = verdict(config, state, job, attempt, stop.signal).finally(() => done.abort());
  verdictRun.catch(() => {});
  let outcome;
  for (;;) {
    const last = done.signal.aborted;
    outcome = await lookBeside(config, state, job.id, pr.number);
    await freezeIfHalted();
    if (last || outcome.kind === "failed" || outcome.kind === "stuck") break;
    await waitOrAbort(pollDelay(config, state), done.signal);
  }
  const answered = done.signal.aborted;
  if (!answered) stop.abort();
  const judged = await verdictRun;
  if (judged.kind === "retry" || judged.kind === "block") state.leaveRound(job.id, "the change did not pass the judge");
  const seen = { pr };
  if (judged.kind === "choice" && (outcome.kind === "stuck" || outcome.kind === "failed")) {
    const stopped = handOver(state, job.id, judged.choice);
    if (stopped) return { ...stopped, ...seen };
  }
  if (outcome.kind === "stuck") return { ...block(outcome.reason), ...seen };
  if (outcome.kind === "failed") return { ...retry(answered && judged.kind === "retry" ? `${outcome.finding}\n\n${judged.message}` : outcome.finding), ...seen };
  return judged.kind === "pass" ? { ...judged, passedAt: head, ...seen } : { ...judged, ...seen };
}

function judging(config, state, job, attempt) {
  return config.proof === "github" ? besideRound(config, state, job, attempt) : verdict(config, state, job, attempt);
}

function secondLook(config, state, job, attempt, passed) {
  return async (changed, since, round, notes) => {
    const head = git(config.repo, "rev-parse", "HEAD");
    for (let go = 1; go <= 2; go += 1) {
      const result = await lookAgain(config, { session: passed.judgeSession, model: passed.model, effort: passed.effort, changed, since, notes });
      if (result.held) return { kind: "held" };
      record(state, job.id, "verifier", attempt, passed.model, { ...result, cwd: config.tree }, `${job.id}-verifier-pages-${attempt}-${round}-${go}.json`);
      if (!result.ok && LIMIT.test(result.error)) return { kind: "failed", error: `the judge, at its second look: ${result.error}` };
      if (git(config.repo, "rev-parse", "HEAD") !== head || git(config.repo, "status", "--porcelain") !== "") break;
      const question = result.ok ? choiceIn(result.text) : undefined;
      if (question) return { kind: "asks", choice: { who: "judge", question, known: result.text } };
      const word = result.ok ? pagesWord(result.text) : undefined;
      if (word !== undefined) return { ok: word === "PASS", finding: `The judge who tried the app read your pages and found them wrong:\n\n${result.text}` };
    }
    return { ok: false, unseen: true, finding: "The judge could not look at the pages." };
  };
}

function pageNotes({ dropped, forOwner }) {
  return [
    ...(dropped ? [`## A note on the guide pages\n\nThe guide pages are merged as they were, because the new text did not pass.\n\n${dropped}`] : []),
    ...(forOwner ? [`## From the documentation writer\n\n${forOwner}`] : []),
  ].join("\n\n");
}

function tellForeman(state, job, { dropped, forOwner }) {
  if (forOwner) leaveNote(state, job.id, "The documentation writer found something for you", forOwner);
  if (dropped) leaveNote(state, job.id, "Merged without new pages", `The pages were not accepted, so the code merges without them:\n\n${dropped}`);
}

async function settlePages(config, state, job, attempt, passed) {
  if (passed.kind !== "pass" || !documented(config)) return passed;
  const tag = `${job.label}: attempt ${attempt}`;
  const { kind, head = git(config.repo, "rev-parse", "HEAD"), ...judged } = passed;
  state.note(job.id, { judged: { ...judged, head }, verifying: undefined });
  if (pagesShape(config.repo)) await notesBack(config, state, job);
  await notify(config, state, `${tag} · documenting`);
  const written = await document(config, state, job, attempt, { seen: passed.text, look: secondLook(config, state, job, attempt, passed) });
  if (written.kind === "asks") return byOthers({ kind: "choice", choice: written.choice });
  if (written.kind === "held") return byOthers({ kind: "held", judged: { ...judged, head } });
  if (written.kind === "away") return byOthers({ ...pause(`The documentation writer waits: ${written.error}`), finding: "The notes folder was away while the pages were written. Change nothing.", judged: { ...judged, head } });
  if (written.kind === "failed") {
    const finding = "The documentation writer stopped at the account's limit before it finished. Check that your change is committed and the working tree is clean, and change nothing else.";
    return byOthers({ ...pause(`The documentation writer stopped at the account's limit: ${written.error}`), finding, judged: { ...judged, head } });
  }
  await notify(config, state, `${tag} · ${written.dropped ? "documentation dropped, the guide pages stay as they were" : "documentation passed"}`, written.dropped ?? "");
  const checked = git(config.repo, "rev-parse", "HEAD") !== head ? await runChecks(config, state, tag, [["security checks", () => securityCheck(config, state, job)]]) : ok();
  if (checked.kind !== "ok") return byOthers(checked);
  if (pagesShape(config.repo)) tellForeman(state, job, written);
  const withPages = config.proof === "github" ? { passedAt: git(config.repo, "rev-parse", "HEAD") } : {};
  return byOthers({ ...passed, ...withPages, notes: pageNotes(written), unwritten: written.unwritten });
}

function progress(label, step) {
  if (step.kind === "ok") return `${label} passed`;
  if (step.kind === "pass") return `verdict ${step.verdict}`;
  if (step.kind === "retry") return `${label} failed, sent back to the builder`;
  if (step.kind === "pause") return `${label} paused`;
  if (step.kind === "held") return `${label} waits for Resume`;
  if (step.kind === "choice") return `${label} asks the architect`;
  return `${label} stopped the ticket`;
}

async function runChecks(config, state, tag, checks) {
  let step = ok();
  for (const [label, perform] of checks) {
    step = await perform();
    await notify(config, state, `${tag} · ${progress(label, step)}`, step.kind === "retry" || step.kind === "block" ? step.message : "");
    if (step.kind === "retry") noteNo(config.home, config.ticket, label, step.brief || step.output || step.message);
    if (step.kind !== "ok") break;
  }
  return step;
}

async function runBuild(config, state, job, tag, request) {
  return watched(config, state, job, tag, "builder", async () => {
    const result = await build(config, { ...job, ...request });
    if (result.session !== undefined) state.note(job.id, { session: result.session });
    return result;
  });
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

async function dropLeftDrafts(config, state) {
  if (!hasMoved(config.repo) || !pagesShape(config.repo)) return;
  const { ids = [] } = await ask(config.home, { op: "drafts" });
  const live = (id) => id === "first-pages" || state.working[id] !== undefined || [id, `${id}-later`].some((name) => queuedRecord(config.home, name) !== undefined) || existsSync(join(config.repo, "tickets/ready", `${id}.md`));
  for (const id of ids.filter((one) => !live(one.replace(/\.next$/, "")))) await ask(config.home, { op: "drop", draft: id });
}

async function deliverRecords(config, state) {
  const merged = (id) => state.tickets[id]?.status === "merged" || closedAt(config.repo, config.base).has(id);
  const ready = (name, item) => (item.later === undefined ? item.entry === undefined || merged(name) : merged(item.later));
  await deliver(config.home, state, ready, (item, clash) => writeLater(config, state, item, clash));
}

async function keepNotes(config, state) {
  await deliverRecords(config, state);
  await dropLeftDrafts(config, state);
}

function built(config, job) {
  const records = new RegExp(`^(${job.ticket}|docs/adr/${job.id}(-\\d+)?\\.md|${workDir(job.id)}/2-design/arena/.*)$`);
  return changedFiles(config.repo, `${config.base}...HEAD`).some((path) => !records.test(path));
}

async function attemptOnce(config, state, job, attempt, feedback, session) {
  const tag = `${job.label}: attempt ${attempt}`;
  await notify(config, state, `${tag} · building`);
  let result = await runBuild(config, state, job, tag, { feedback, session });
  if (result.held) return { step: { kind: "held" }, session };
  let question = result.ok ? choiceIn(result.text) : undefined;
  if (job.decided && result.ok) keepChoices(state, job.id, { tell: undefined });
  record(state, job.id, "builder", attempt, result.model, { ...result, cwd: config.tree }, question ? `${job.id}-builder-${attempt}-asked-${job.decisions.length}.json` : undefined);
  session = result.session ?? session;
  if (!result.ok && LIMIT.test(result.error)) return { step: pause(`The builder stopped at the account's limit: ${result.error}`), session };
  if (!result.ok) return { step: block(`Builder run failed: ${result.error}`), session };
  if (!question && !built(config, job)) {
    await notify(config, state, `${tag} · ended without a commit, continued once`);
    result = await runBuild(config, state, job, tag, { session, continuing: true });
    if (result.held) return { step: { kind: "held" }, session };
    question = result.ok ? choiceIn(result.text) : undefined;
    record(state, job.id, "builder-continued", attempt, result.model, { ...result, cwd: config.tree });
    session = result.session ?? session;
    if (!result.ok && LIMIT.test(result.error)) return { step: pause(`The builder stopped at the account's limit: ${result.error}`), session };
    if (!result.ok) return { step: block(`Builder run failed: ${result.error}`), session };
    if (!question && !built(config, job)) {
      await notify(config, state, `${tag} · no commit after being continued, sent back`);
      noteNo(config.home, config.ticket, "orchestrator", noCommitMessage());
      return { step: retry(noCommitMessage()), session };
    }
  }
  if (question) return { step: { kind: "choice", choice: { who: "builder", question, known: result.text } }, session };
  const checks = [
    ["branch checks", () => inspect(config, job)],
    ...ownChecks(config, state, job),
    ["verifier", afterNotes(config, state, job, async () => byOthers(await judging(config, state, job, attempt)))],
  ];
  const step = await settlePages(config, state, job, attempt, await runChecks(config, state, tag, checks));
  return { step, session };
}

async function reverify(config, state, job, attempt, headAtPause) {
  const tag = `${job.label}: attempt ${attempt}`;
  const changed = git(config.repo, "rev-parse", "HEAD") !== headAtPause;
  const [label, gates] = roundLine(config);
  const checks = [
    ...(changed ? ownChecks(config, state, job) : []),
    ["verifier", afterNotes(config, state, job, async () => byOthers(await judging(config, state, job, attempt)))],
  ];
  return settlePages(config, state, job, attempt, await runChecks(config, state, tag, checks));
}

async function resumeJudging(config, state, job, attempt, { judged, verifying }) {
  if (judged === undefined || beyondPages(config.repo, judged.head, noteFor(job)).length > 0) {
    return reverify(config, state, job, attempt, verifying ?? judged.head);
  }
  dropDraft(config.repo, judged.head);
  return settlePages(config, state, job, attempt, { kind: "pass", ...judged });
}

async function work(config, state, job, earlier = {}) {
  let feedback = earlier.feedback;
  let session = earlier.session;
  let from = earlier.attempts ?? 0;
  let brief = earlier.brief;
  let noes = earlier.noes ?? 0;
  state.note(job.id, { proof: config.proof });
  if (earlier.attempts === undefined && projectNotes(config) !== undefined) await ask(config.home, { op: "drop", draft: job.id });
  openChoices(config, state, job);
  const asking = () => unsettled(config, state, job).length > 0;
  const marked = asking();
  if (earlier.passed !== undefined && !marked) return { ...earlier.passed, attempts: from, noes, session };
  const handed = (choice, attempts) => {
    const stopped = handOver(state, job.id, choice);
    if (choice.who !== "builder") feedback = undefined;
    return stopped && { ...stopped, attempts, session, finding: feedback ?? "" };
  };
  const last = earlier.last ?? from + config.maxAttempts;
  if (!marked && (earlier.verifying !== undefined || earlier.judged !== undefined)) {
    const attempt = from + 1;
    state.note(job.id, { last });
    const step = await resumeJudging(config, state, job, attempt, earlier);
    if (step.kind === "pass" && !asking()) return { ...step, attempts: attempt, session, noes, last };
    if (step.kind === "block") return { ...step, attempts: attempt, session };
    if (stops(step)) return { ...step, attempts: attempt - 1, session, last, noes, finding: step.finding ?? feedback };
    if (step.kind === "choice") {
      const stopped = handed(step.choice, from);
      if (stopped) return stopped;
    } else if (step.kind === "pass") {
      feedback = undefined;
    } else {
      feedback = step.message;
      brief = step.brief;
      from = attempt;
      noes += 1;
    }
  }
  if (config.proof === "github") state.note(job.id, { last });
  for (let attempt = from + 1; attempt <= last && noes < config.maxAttempts; ) {
    const kept = attempt === (earlier.attempts ?? 0) + 1 ? earlier.kept : undefined;
    state.note(job.id, { attempts: attempt - 1, finding: feedback, session, last, noes, verifying: undefined, judged: undefined, passed: undefined });
    const waiting = { attempts: attempt - 1, session, last, noes, finding: feedback, kept };
    if (isPaused(state, job)) return { kind: "held", ...waiting };
    const { decisions, open, tell } = choicesOf(state, job.id);
    const filed = unsettled(config, state, job);
    const question = filed.length > 0 ? { question: filed.join(" "), filed } : open;
    if (question) {
      keepWork(config, state, job);
      const answer = await decide(config, state, job, question);
      if (answer.kind !== "ok") return byOthers({ ...answer, ...waiting, finding: feedback ?? "" });
      keepChoices(state, job.id, { open: question === open ? undefined : open, tell: session !== undefined });
      continue;
    }
    const outcome = await attemptOnce(config, state, { ...job, decisions, decided: tell, kept }, attempt, feedback, session);
    session = outcome.session;
    if (outcome.step.kind === "choice") {
      const stopped = handed(outcome.step.choice, attempt - 1);
      if (stopped) return stopped;
      continue;
    }
    if (outcome.step.kind === "pass") {
      if (!asking()) return { ...outcome.step, attempts: attempt, session, noes, last };
      feedback = undefined;
      continue;
    }
    if (outcome.step.kind === "block") return { ...outcome.step, attempts: attempt, session };
    if (stops(outcome.step)) return { ...outcome.step, attempts: attempt - 1, session, last, noes, finding: outcome.step.finding ?? feedback };
    feedback = outcome.step.message;
    brief = outcome.step.brief;
    from = attempt;
    noes += 1;
    attempt += 1;
  }
  const plainly = brief || String(feedback).split("\n")[0];
  return { kind: "block", attempts: from, session, message: `Still failing after ${from} attempts. Nothing was merged.\nWhat stopped it, in plain words:\n${plainly}\n\nLast finding:\n${feedback}` };
}

function close(config, state, job, result) {
  const { repo } = config;
  const dir = workDir(job.id);
  writeShared(config, `${dir}/1-plan/ticket.md`, readFileSync(join(repo, job.ticket), "utf8"));
  for (const name of ["gates", "check", "docs"]) {
    const saved = join(state.dir, "logs", `${job.id}-${name}.txt`);
    if (existsSync(saved)) writeShared(config, `${dir}/4-test/${name}.txt`, readFileSync(saved, "utf8"));
  }
  writeShared(config, `${dir}/4-test/verdict.md`, [result.text, result.notes].filter(Boolean).join("\n\n"));
  const list = readText(listFile(state, job.id));
  if (list !== undefined) writeShared(config, `${dir}/4-test/checklist.json`, list);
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
  return candidates(config.repo, appOf(state), state.tickets).filter(({ id }) => (state.tickets[id] === undefined || resumes(state, id)) && !cancelFiled(state.dir, id));
}

function resumes(state, id) {
  const entry = state.tickets[id];
  return entry?.status === "resume" && (entry.notBefore === undefined || Date.parse(entry.notBefore) <= state.now().getTime());
}

function earlier(state, id) {
  const entry = state.tickets[id];
  if (entry?.status !== "resume") return undefined;
  return { feedback: entry.finding || undefined, session: entry.session, attempts: entry.attempts ?? 0, last: entry.last, noes: entry.noes, verifying: entry.verifying, judged: entry.judged, kept: entry.kept, passed: entry.passed, heard: entry.heard, proof: entry.proof };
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
  return { id, title, ticket, breaking: isBreaking(text), epic: epicOf(text), effort: effortOf(text), hard: isHard(text), filed: text, branch: `agent/${id}`, label: `${id} ${title}`, design: `${workDir(id)}/2-design/design.md`, report: `${workDir(id)}/3-build/report.md` };
}

function refusal(config, state, job) {
  if (job.effort !== undefined && !EFFORTS.includes(job.effort)) return notALevel("Its Effort line says", job.effort, "delete the line");
  if (git(config.repo, "branch", "--list", job.branch) === "" || earlier(state, job.id) !== undefined) return undefined;
  return "Branch already exists";
}

async function taken(config, state, job) {
  const reason = refusal(config, state, job);
  if (reason === undefined) return false;
  noteNo(state.dir, job.id, "orchestrator, the ticket stops", reason);
  state.setTicket(job.id, { ...state.tickets[job.id], status: "blocked", branch: job.branch, reason });
  await notify(config, state, `${job.label}: blocked`, reason);
  return true;
}

function resumeTime(config, state, message) {
  const nowMs = state.now().getTime();
  return new Date(nextLimitReset(message, nowMs) ?? nowMs + (config.pauseMs ?? 0)).toISOString();
}

function proofFields(state, id, result) {
  const { passedAt, last, pr } = result;
  const mark = state.working[id];
  if (mark?.proof !== "github") return { proof: mark?.proof, passedAt };
  const limit = last ?? mark.last;
  const opened = pr ?? mark.pr;
  return { proof: mark.proof, limit, pr: opened && { ...opened, passedAt }, ...(stops(result) ? { last: limit } : {}) };
}

async function settle(config, state, job, result) {
  if (cancelFiled(state.dir, job.id)) return "cancelled";
  if (result.kind === "pass" && autoMerges(config, result) && isPaused(state, job)) {
    const { kind, verdict, text, notes, unwritten, passedAt, pr, last, attempts, noes, session } = result;
    return settle(config, state, job, { kind: "held", others: true, passed: { kind, verdict, text, notes, unwritten, passedAt, pr, last }, attempts, noes, session });
  }
  if (result.kind === "pass") {
    if (result.unwritten) queueRecord(config.home, `${job.id}-later`, { later: job.id, ticket: readText(join(config.repo, job.ticket)) });
    close(config, state, job, result);
    const decision = { id: job.id, action: "merge", by: `the orchestrator (verdict ${result.verdict}, auto-merge on)` };
    const finding = `A non-author verifier passed the change (${result.verdict}):\n\n${result.text}`;
    state.setTicket(job.id, { status: "review", branch: job.branch, verdict: result.verdict, attempts: result.attempts, noes: result.noes, session: result.session, finding, ...proofFields(state, job.id, result) },autoMerges(config, result) ? { decision } : undefined);
    const logged = hasMoved(config.repo) ? "Its entry goes into the notes folder when it merges." : rejectsLog(config.repo) ? `Its files stay in ${workDir(job.id)}/: ${ALLOW_LOG}.` : "Its entry is in docs/ADR.md on that branch.";
    await notify(config, state, `${job.label}: ready to merge (${result.verdict})`, `Branch ${job.branch}, ${result.attempts} attempt(s). ${logged}`);
    return "review";
  }
  const kept = result.others ? undefined : keepWork(config, state, job);
  if (stops(result)) {
    const byOwner = result.kind === "held";
    const notBefore = byOwner ? undefined : resumeTime(config, state, result.message);
    state.setTicket(job.id, { status: "resume", branch: job.branch, reason: byOwner ? HELD_REASON : result.message, finding: result.finding, attempts: result.attempts, session: result.session, notBefore, verifying: result.verifying, judged: result.judged, last: result.last, noes: result.noes, kept: kept ?? (byOwner ? result.kept : undefined), passed: result.passed, heard: state.working[job.id]?.heard, ...proofFields(state, job.id, result) });
    note(state.dir, job.id, { type: "pause", reason: byOwner ? HELD_REASON : result.message.split("\n")[0], until: notBefore });
    await notify(config, state, `${job.label}: ${byOwner ? "waits for Resume" : "paused, it continues by itself"}`, byOwner ? HELD_REASON : `Continues at ${notBefore}.\n${result.message}`);
    return byOwner ? "held" : "paused";
  }
  noteNo(state.dir, job.id, "orchestrator, the ticket stops", result.message);
  state.setTicket(job.id, { status: "blocked", branch: job.branch, reason: result.message, finding: result.finding, attempts: result.attempts, session: result.session, kept, ...proofFields(state, job.id, result) });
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

async function applyCancel(config, state, id) {
  const { pr, branch } = state.working[id] ?? {};
  state.leaveRound(id, "the ticket was cancelled");
  if (pr === undefined) state.end(id);
  else state.setTicket(id, { ...state.tickets[id], branch, pr });
  await thenTidy(config, state, () => applyDecisions(config, state));
  return "cancelled";
}

async function land(config, state, id, result) {
  if (result === "cancelled") return applyCancel(config, state, id);
  const decision = state.working[id]?.decision;
  if (result !== "review" || decision === undefined) return result;
  let landed;
  try {
    landed = await thenTidy(config, state, () => shipOrMerge(config, state, id, decision));
  } finally {
    state.end(id);
  }
  if (cancelFiled(state.dir, id)) return applyCancel(config, state, id);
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
  const cancelled = () => cancelFiled(state.dir, job.id);
  const stop = new AbortController();
  const watch = setInterval(() => cancelled() && stop.abort(), CANCEL_POLL_MS).unref();
  return { ...config, ticket: job.id, proof, paused: () => cancelled() || isPaused(state, job), signal: stop.signal, watch, port, attemptHome };
}

async function endAttempt(state, local, id, reapOptions) {
  clearInterval(local.watch);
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
    noteNo(state.dir, job.id, "orchestrator, the ticket stops", reason);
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
  const moved = `While you worked, other tickets were merged into ${local.base}.`;
  if (contains(local.tree, local.base, "HEAD")) return unsettled(local, state, job).length === 0 ? result : { kind: "retry", free: true, message: moved };
  const brought = changedFiles(local.tree, `HEAD...${local.base}`);
  const recheck = !onlyRecords(brought);
  const rejudge = brought.some(isCode);
  try {
    mergeKeepingLog(local.tree, ["-q", "--no-edit", local.base], "ours");
  } catch {
    const files = changedFiles(local.tree, "--diff-filter=U");
    quietGit(local.tree, "merge", "--abort");
    await notify(local, state, `${job.label}: conflicts with ${local.base}, sent back to the builder`);
    noteNo(state.dir, job.id, "merge conflict", `Conflicts with ${local.base} in ${files.join(", ")}`);
    return retry(`${moved} Your branch now conflicts with it. Run git merge ${local.base} on this branch, resolve every conflict so that both your change and theirs keep working, and commit the merge. Do not rebase and do not discard their work. The files in conflict: ${files.join(", ")}.`);
  }
  if (!recheck) {
    await notify(local, state, `${job.label}: brought up to date with ${local.base}, gates and check skipped, it brought only decision log, changelog, ticket or work files`);
    return catchUp(local, state, job, result);
  }
  await notify(local, state, `${job.label}: brought up to date with ${local.base}, checking again`);
  for (const [, verify] of ownChecks(local, state, job)) {
    const step = await verify();
    if (step.kind === "ok") continue;
    if (step.kind === "block") return { ...result, ...step };
    await notify(local, state, `${job.label}: no longer passes with ${local.base} merged in, sent back to the builder`);
    noteNo(state.dir, job.id, "checks after other tickets merged", step.output ?? step.message);
    return refused(`${moved} ${local.base} was merged into your branch without conflicts, but the result no longer passes:\n\n${step.message}`);
  }
  const passedAt = git(local.tree, "rev-parse", "HEAD");
  if (!rejudge) return catchUp(local, state, job, { ...result, passedAt });
  await notify(local, state, `${job.label}: the code changed after the verdict, judging it again`);
  const again = await verdict(local, state, job, result.attempts);
  if (again.kind === "choice") {
    const stopped = handOver(state, job.id, again.choice);
    if (stopped) return { ...stopped, attempts: result.attempts, session: result.session, noes: result.noes };
    return { kind: "retry", free: true, message: moved };
  }
  if (again.kind === "retry") noteNo(state.dir, job.id, "judge after other tickets merged", again.brief || again.message);
  if (again.kind === "retry") return refused(`${moved} ${local.base} was merged into your branch without conflicts, and the result was judged again.\n\n${again.message}`, again.brief);
  if (again.kind !== "pass") return byOthers({ ...again, attempts: stops(again) ? result.attempts - 1 : result.attempts, session: result.session, noes: result.noes });
  return catchUp(local, state, job, { ...result, passedAt, verdict: again.verdict, text: again.text });
}

async function landFromTree(config, state, { job, local, result }) {
  try {
    const autoMerging = result.kind === "pass" && autoMerges(config, result);
    const final = autoMerging ? await catchUp(local, state, job, result) : result;
    if (final.kind === "retry" && !cancelFiled(state.dir, job.id)) return final;
    const status = await settle(local, state, job, final);
    await dropTree(config, state, local, job.id);
    return await land(config, state, job.id, status);
  } catch (error) {
    await dropTree(config, state, local, job.id);
    noteNo(state.dir, job.id, "orchestrator, the ticket stops", error.message);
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

const finished = (state) => Object.values(state.tickets).filter((entry) => entry.status === "merged" || entry.cancelled).length;

async function thenTidy(config, state, work) {
  const before = finished(state);
  const result = await work();
  if (finished(state) > before) await tidyUp(config, state);
  return result;
}

async function look(config, state) {
  await settleBringOver(config, state);
  return thenTidy(config, state, () => syncMerging(config, state));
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
      const writesBase = cancelFiled(state.dir, job.id) || (result.kind === "pass" && autoMerges(config, result));
      const outcome = await (writesBase ? turn(job, landing) : landing());
      if (outcome.kind !== "retry") return { id: job.id, outcome };
      last ??= result.attempts + config.maxAttempts;
      result = await buildInTree(local, state, job, { feedback: outcome.message, session: result.session, attempts: result.attempts - (outcome.free ? 1 : 0), last, noes: result.noes + (outcome.no ? 1 : 0), brief: outcome.brief });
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
      await thenTidy(config, state, () => applyDecisions(config, state));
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
  return ["merged", "merging", "resumed", "review", "paused", "held", "cancelled", "blocked"].filter((word) => count(word) > 0).map((word) => `${count(word)} ${word}`).join(", ");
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
  const pagesOnly = progress.judged !== undefined && git(repo, "branch", "--show-current") === branch && beyondPages(repo, progress.judged.head, noteFor({ id })).length === 0;
  if (pagesOnly) dropDraft(repo, progress.judged.head);
  const kept = savedCommit(config, state, repo, id, mark);
  note(state.dir, id, { type: "pause", reason: "The run was stopped" });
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
    await thenTidy(config, state, () => applyDecisions(config, state));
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
    refuseDeletesFromCopies(config.repo);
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
    } else if (result === "idle" && followed(state).length > 0) {
      const waiting = followed(state);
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
      const goesOn = ["merged", "merging", "resumed", "held", "cancelled"].some((word) => result.includes(word));
      const freed = ["blocked", "review"].some((word) => result.includes(word)) && (queue(config, state).length > 0 || followed(state).length > 0);
      if (!goesOn && !freed) return results;
    }
  }
}
