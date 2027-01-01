import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { clearAlert, writeAlert } from "./alertfiles.mjs";
import { keepNote } from "./architect.mjs";
import { noteMerge, noteNo } from "./ticketlog.mjs";
import { hasMoved, judgedRef, show, ticketTextAt, verdictPaths } from "../../sensors/lib/log.mjs";
import { today, workDir } from "../../sensors/lib/tickets.mjs";
import { checkLine, runLine } from "./check.mjs";
import { ALLOW_LOG, rejectsLog } from "./docs.mjs";
import { bringOver, closeOut, forgetRecord, kept, mergeKeepingLog, onlyRecords, reopen, unbrought } from "./closing.mjs";
import { defaultBranchOf, gh, levelBase } from "./gh.mjs";
import { notify } from "./notify.mjs";
import { changedFiles, contains, git, gitRemote, quietGit as quiet, quietGitRemote, tail, readJson } from "./proc.mjs";
import { guardPush } from "./security.mjs";
import { appendNote, writeShared } from "./shareable.mjs";
import { closeMerging, findOwnPull, hasBranch, isFree, logOnce, shipTicket, updating } from "./ship.mjs";

const ACTIONS = ["merge", "retry", "reject", "restart"];
const WAIT_FOR_SAVED_WORK = ["retry", "restart", "reject"];
const NOTE_LIMIT = 4000;

function folder(dir) {
  return join(dir, "decisions");
}

const fileOf = (dir, id) => join(folder(dir), `${id}.json`);
const answerFile = (dir, id) => join(dir, "answers", `${id}.json`);

export const answerOf = (dir, id) => readJson(answerFile(dir, id));

function answer(dir, id, said) {
  mkdirSync(join(dir, "answers"), { recursive: true });
  writeFileSync(answerFile(dir, id), `${JSON.stringify(said)}\n`);
}

function fileDecision(dir, decision) {
  mkdirSync(folder(dir), { recursive: true });
  writeFileSync(fileOf(dir, decision.id), `${JSON.stringify(decision, null, 2)}\n`);
}

export const cancelFiled = (dir, id) => readJson(fileOf(dir, id))?.action === "reject";

export function fileAgain(dir, decision) {
  if (!existsSync(fileOf(dir, decision.id))) fileDecision(dir, decision);
}

export function request(dir, id, action, note = "", from = undefined) {
  if (!ACTIONS.includes(action)) throw new Error(`unknown action ${action}`);
  const decision = { id, action, note: String(note).slice(0, NOTE_LIMIT).trim(), at: new Date().toISOString(), from };
  fileDecision(dir, decision);
  return decision;
}

export function pending(dir) {
  if (!existsSync(folder(dir))) return [];
  return readdirSync(folder(dir)).filter((name) => name.endsWith(".json")).sort().flatMap((name) => {
    const decision = readJson(join(folder(dir), name));
    return ACTIONS.includes(decision?.action) ? [{ ...decision, id: name.slice(0, -5) }] : [];
  });
}

function setAside(config, id, branch) {
  if (!hasBranch(config.repo, branch)) return undefined;
  const stale = `stale/${id}-${Date.now()}`;
  git(config.repo, "branch", "-m", branch, stale);
  return stale;
}

export function sendBack(config, state, id) {
  const entry = state.tickets[id];
  if (entry === undefined) throw new Error(`no record of ticket ${id}`);
  const stale = setAside(config, id, entry.branch);
  forgetRecord(config, id);
  state.forgetTicket(id);
  return stale;
}

function stamp(at) {
  return String(at ?? new Date().toISOString()).slice(0, 16).replace("T", " ");
}

function stop(state, id, entry, reason) {
  noteNo(state.dir, id, "merge", reason);
  state.setTicket(id, { ...entry, status: "blocked", reason, finding: undefined });
  return { ok: false, text: reason };
}

function checksAfterMerge(config, before, passedAt) {
  const { repo } = config;
  const lockChanged = existsSync(join(repo, "package-lock.json")) && git(repo, "diff", "--name-only", before, "HEAD", "--", "package-lock.json") !== "";
  const line = checkLine(config);
  const since = passedAt !== undefined && contains(repo, passedAt, "HEAD") ? changedFiles(repo, passedAt, "HEAD") : undefined;
  const proven = since !== undefined && !since.includes("CHANGELOG.md") && onlyRecords(since);
  return [
    lockChanged ? ["npm ci", "npm ci"] : undefined,
    proven ? undefined : ["The gates", config.gates],
    line !== undefined ? ["The check", line] : undefined,
  ].filter(Boolean);
}

async function firstFailure(config, before, passedAt) {
  for (const [label, line] of checksAfterMerge(config, before, passedAt)) {
    const outcome = await runLine(config, line);
    if (outcome.code !== 0 || outcome.timedOut) return `${label} (${line}) failed:\n${tail(outcome.stdout + outcome.stderr, 40)}`;
  }
  return undefined;
}

function mergeUnchecked(config, state, subject, branch) {
  const before = git(config.repo, "rev-parse", "HEAD");
  state.setUnchecked({ before, subject });
  try {
    mergeKeepingLog(config.repo, ["-q", "--no-ff", "-m", subject, branch]);
  } catch (error) {
    quiet(config.repo, "merge", "--abort");
    state.setUnchecked(undefined);
    throw error;
  }
  return before;
}

async function checkBase(config, state, before, passedAt) {
  const failed = await firstFailure(config, before, passedAt);
  if (failed) git(config.repo, "reset", "-q", "--hard", before);
  state.setUnchecked(undefined);
  return failed;
}

export function prepare(config, id, entry, decision = {}) {
  const { repo } = config;
  const at = judgedRef(repo, entry.branch, id);
  const judged = entry.verdict !== undefined && verdictPaths(id).some((path) => show(repo, at, path) !== undefined);
  if (git(repo, "diff", "--cached", "--name-only") !== "") throw new Error(`${repo} has staged changes`);
  git(repo, "switch", entry.branch);
  try {
    if (!judged || decision.note) {
      reopen(config, id);
      const path = `${workDir(id)}/4-test/verdict.md`;
      const who = decision.by ?? "you, in mission control";
      if (judged) appendNote(config, path, `Merged by ${who} (${stamp(decision.at)})`, decision.note, `${id}: record the review note`);
      else {
        const why = decision.note ? `\nReason given:\n\n${decision.note}\n` : "";
        const last = entry.reason ? `\nWhy it had stopped:\n\n${entry.reason}\n` : "";
        writeShared(config, path, `# Merged without a passing verdict\n\nMerged by ${who} at ${stamp(decision.at)}.\n${why}${last}\nVERDICT: OVERRIDE`);
        git(repo, "add", path);
        git(repo, "commit", "-q", "--allow-empty", "-m", `${id}: record the decision to merge without a passing verdict`);
      }
    }
    closeOut(config, id, { date: today(), pr: entry.pr?.number });
  } finally {
    git(repo, "switch", config.base);
  }
}

async function merge(config, state, id, decision = {}) {
  const { repo } = config;
  const entry = state.tickets[id];
  if (entry === undefined) return { ok: false, text: `no record of ticket ${id}` };
  if (!hasBranch(repo, entry.branch)) return stop(state, id, entry, `Branch ${entry.branch} no longer exists, so there is nothing to merge.`);
  const who = decision.by ?? "you, in mission control";
  try {
    prepare(config, id, entry, decision);
  } catch (error) {
    return stop(state, id, entry, `Could not get ${entry.branch} ready to merge: ${tail(String(error.message ?? error), 3)}`);
  }
  let before;
  try {
    before = mergeUnchecked(config, state, `Merge ${entry.branch}: approved by ${who}`, entry.branch);
  } catch {
    return stop(state, id, entry, `Merging ${entry.branch} into ${config.base} had conflicts, so nothing was merged. Start over so the builder begins again from ${config.base}, or merge it by hand.`);
  }
  const failed = await checkBase(config, state, before, entry.passedAt);
  if (failed) return stop(state, id, entry, `Merged into ${config.base}, then undone because a check failed there. ${failed}`);
  if (cancelFiled(state.dir, id)) {
    git(repo, "reset", "-q", "--hard", before);
    return { ok: false, text: "cancelled, so the merge was taken back" };
  }
  state.setTicket(id, { ...entry, status: "merged", mergedBy: who, ...kept(ticketTextAt(repo, entry.branch, id)) });
  noteMerge(state.dir, id, who, repo, before, "HEAD");
  return { ok: true, text: `merged into ${config.base}, gates green` };
}

function leaveOutKept(repo, id, entry) {
  if (!entry?.kept || !hasBranch(repo, entry.branch) || git(repo, "rev-parse", entry.branch) !== entry.kept) return;
  git(repo, "branch", "-f", `kept/${id}`, entry.kept);
  git(repo, "branch", "-f", entry.branch, `${entry.kept}^`);
}

export function shipOrMerge(config, state, id, decision = {}) {
  if (cancelFiled(state.dir, id)) return { ok: false, text: "cancelled, so not merged" };
  leaveOutKept(config.repo, id, state.tickets[id]);
  return config.merge === "pr" ? shipTicket(config, state, id, decision) : merge(config, state, id, decision);
}

function noteOnTicket(config, id, decision) {
  const ticket = `tickets/ready/${id}.md`;
  if (decision.note && existsSync(join(config.repo, ticket))) {
    appendNote(config, ticket, `Notes from your review (${stamp(decision.at)})`, decision.note, `${id}: notes from review, sent back`);
  }
}

function carryOn(state, id, note) {
  const entry = state.tickets[id];
  const finding = [entry.finding ?? entry.reason, note].filter(Boolean).join("\n\n") || undefined;
  state.setTicket(id, { status: "resume", branch: entry.branch, session: entry.session, attempts: entry.attempts, kept: entry.kept, pr: entry.pr, finding, reason: "Sent back to the builder on the same branch" });
}

function retry(config, state, id, decision) {
  const entry = state.tickets[id];
  if (entry === undefined) return { ok: false, text: `no record of ticket ${id}` };
  noteOnTicket(config, id, decision);
  noteNo(state.dir, id, "you", decision.note || "Sent back to the builder");
  if (!hasBranch(config.repo, entry.branch)) {
    sendBack(config, state, id);
    return { ok: true, text: `started fresh, because ${entry.branch ? `branch ${entry.branch} no longer exists` : "it has no branch"}` };
  }
  carryOn(state, id, decision.note);
  return { ok: true, text: `carries on ${entry.attempts ? `from try ${entry.attempts}` : "where it stopped"} on ${entry.branch}` };
}

function restart(config, state, id, decision) {
  if (state.tickets[id] === undefined) return { ok: false, text: `no record of ticket ${id}` };
  noteOnTicket(config, id, decision);
  noteNo(state.dir, id, "you", decision.note || "Start over");
  const stale = sendBack(config, state, id);
  return { ok: true, text: `starts over${stale ? `, the old work is kept as ${stale}` : ""}` };
}

async function reject(config, state, id, decision) {
  const { repo } = config;
  const entry = state.tickets[id] ?? {};
  if (entry.status === "merged") return { ok: false, text: "already merged, so nothing was deleted" };
  if ((entry.status === "merging" || entry.pr !== undefined) && !(await closeMerging(config, state, id, decision))) return { ok: false, text: "its pull request could not be closed, so nothing was deleted" };
  const from = `tickets/ready/${id}.md`;
  const to = `tickets/rejected/${id}.md`;
  if (existsSync(join(repo, from))) {
    mkdirSync(join(repo, "tickets/rejected"), { recursive: true });
    git(repo, "mv", from, to);
    appendNote(config, to, `Cancelled (${stamp(decision.at)})`, decision.note || "Cancelled in mission control.", `${id}: cancelled in mission control`);
  }
  noteNo(state.dir, id, "you, rejected", decision.note || "Cancelled in mission control");
  forgetRecord(config, id);
  state.setTicket(id, { ...entry, status: "rejected", cancelled: state.now().toISOString(), reason: decision.note || "Cancelled in mission control" });
  return { ok: true, text: "cancelled and cleaned up" };
}

const APPLY = { merge: shipOrMerge, retry, reject, restart };

function asked({ at, from }) {
  const time = at ? ` ${String(at).slice(11, 19)}` : "";
  return `asked${time} ${from ? `from ${from}` : "by a request file that did not come through the page"}`;
}

export async function applyDecisions(config, state) {
  const list = pending(state.dir);
  if (list.length === 0) return 0;
  if (git(config.repo, "status", "--porcelain") !== "" || git(config.repo, "branch", "--show-current") !== config.base) {
    state.log(`decisions waiting: repository is not clean on ${config.base}`);
    return 0;
  }
  let applied = 0;
  for (const decision of list) {
    if (updating.has(decision.id)) continue;
    const building = state.working[decision.id] !== undefined;
    if (building && WAIT_FOR_SAVED_WORK.includes(decision.action)) continue;
    applied += 1;
    if (!building) state.note(decision.id, { decision });
    rmSync(fileOf(state.dir, decision.id), { force: true });
    const known = state.tickets[decision.id] !== undefined || existsSync(join(config.repo, "tickets/ready", `${decision.id}.md`));
    let result = { ok: false, text: "no such ticket" };
    try {
      if (known) result = await APPLY[decision.action](config, state, decision.id, decision);
    } finally {
      if (!building) state.end(decision.id);
    }
    answer(state.dir, decision.id, { at: decision.at, action: decision.action, ok: result.ok, text: result.text });
    await notify(config, state, `${decision.id}: ${decision.action} ${result.ok ? "done" : "refused"}, ${asked(decision)}`, result.text);
  }
  return applied;
}

export function autoMerges(config, entry) {
  if (entry?.verdict === "PASS") return config.autoMerge === true || config.autoMerge === "notes";
  return entry?.verdict === "PASS+NOTES" && config.autoMerge === "notes";
}

export function resume(config, state, id, note) {
  const entry = state.tickets[id];
  if (entry === undefined) throw new Error(`no record of ticket ${id}`);
  if (!hasBranch(config.repo, entry.branch)) throw new Error(`branch ${entry.branch} no longer exists; retry without --keep`);
  if (state.working[id] !== undefined) throw new Error(`${id} was cut off or is still in work; send it back after the next run has saved its work`);
  noteNo(state.dir, id, "you", note || "Sent back to the builder");
  keepNote(state, id, note);
  carryOn(state, id, note);
}

const BRING_OVER = "agent/decision-log";
const BRING_TITLE = "Decision log: merged tickets get their entry";

function dropBranch(repo, branch = BRING_OVER) {
  quiet(repo, "branch", "-q", "-D", branch);
}

function writeBringOver(config, state, ids) {
  const { repo } = config;
  dropBranch(repo);
  git(repo, "switch", "-q", "-c", BRING_OVER, config.base);
  try {
    return bringOver(config, ids, state.tickets);
  } finally {
    quiet(repo, "reset", "-q", "--hard");
    git(repo, "switch", "-q", config.base);
  }
}

export async function openBringOver(config, state, { branch = BRING_OVER, title = BRING_TITLE, body } = {}) {
  guardPush(config, branch);
  await gitRemote(config.repo, "push", "-q", "--force", "origin", `${branch}:${branch}`);
  const base = (await defaultBranchOf(config)) ?? config.base;
  const said = body ?? `The work files of tickets already merged leave the main branch; ${hasMoved(config.repo) ? "the notes folder" : "docs/ADR.md"} keeps what each one did.`;
  const open = await findOwnPull(config, branch);
  const url = open?.url ?? (await gh(config, ["pr", "create", "--head", branch, "--base", base, "--title", title, "--body", said])).trim();
  const number = open?.number ?? Number(url.match(/(\d+)\s*$/)?.[1]);
  await gh(config, ["pr", "merge", String(number), "--auto", "--squash"]);
  state.setBringOver({ number, url, branch });
}

async function mergeBringOver(config, state) {
  const before = mergeUnchecked(config, state, BRING_TITLE, BRING_OVER);
  const failed = await checkBase(config, state, before);
  dropBranch(config.repo);
  if (failed) throw new Error(failed);
}

export async function bringOverFirst(config, state) {
  const ids = unbrought(config.repo, state.tickets);
  if (ids.length === 0 || state.getBringOver() !== undefined) return;
  if (!hasMoved(config.repo) && rejectsLog(config.repo)) return state.log(`decision log: ${ALLOW_LOG}`);
  try {
    const done = writeBringOver(config, state, ids);
    if (config.merge === "pr") await openBringOver(config, state);
    else await mergeBringOver(config, state);
    for (const { id, pr, ...keep } of done) state.setTicket(id, { status: "merged", ...keep, ...state.tickets[id], ...(state.tickets[id]?.pr || !pr ? {} : { pr: { number: pr } }) });
    state.log(`decision log: ${ids.length} merged ticket(s) brought over${config.merge === "pr" ? `, pull request #${state.getBringOver().number}` : ""}`);
  } catch (error) {
    state.log(`decision log: could not bring the merged tickets over: ${tail(String(error.message ?? error), 5)}`);
  }
}

function tellStuckRemoval(config, state, why) {
  writeAlert(state, `${basename(config.home)}-records-move`, "The old decision log was not removed", `The pull request ${why}, so new tickets and releases wait. Run move-records --yes again.`);
}

export async function settleBringOver(config, state) {
  const open = state.getBringOver();
  if (open === undefined) return;
  const branch = open.branch ?? BRING_OVER;
  try {
    const pull = JSON.parse(await gh(config, ["pr", "view", String(open.number), "--json", "state,mergeable,statusCheckRollup"]));
    const defaultBranch = await defaultBranchOf(config);
    if (pull.state === "OPEN" && pull.mergeable === "CONFLICTING") {
      await gh(config, ["pr", "close", String(open.number), "--comment", "The main branch moved; this is made again from where it is now."]);
      state.setBringOver(undefined);
      if (branch !== BRING_OVER) tellStuckRemoval(config, state, "conflicted and was closed");
      return await quietGitRemote(config.repo, "push", "origin", "--delete", branch);
    }
    const stuck = pull.state === "CLOSED" ? "was closed without merging" : (pull.statusCheckRollup ?? []).some((check) => check.conclusion === "FAILURE") ? "fails its checks" : undefined;
    if (stuck && stuck !== open.stuck) state.log(`decision log: pull request #${open.number} ${stuck}, so merged tickets still have their files on ${config.base}`);
    if (stuck !== open.stuck) state.setBringOver({ ...open, stuck });
    if (branch !== BRING_OVER && stuck) tellStuckRemoval(config, state, stuck);
    if (branch !== BRING_OVER && pull.state === "CLOSED") return state.setBringOver(undefined);
    if (pull.state !== "MERGED" || defaultBranch === undefined || !isFree(config)) return;
    const since = quiet(config.repo, "merge-base", `origin/${defaultBranch}`, config.base);
    await gitRemote(config.repo, "fetch", "-q", "origin", defaultBranch);
    if (!isFree(config) || levelBase(config, defaultBranch, since).sha === undefined) return;
    await quietGitRemote(config.repo, "push", "origin", "--delete", branch);
    dropBranch(config.repo, branch);
    state.setBringOver(undefined);
    clearAlert(state, `${basename(config.home)}-records-move`);
  } catch (error) {
    logOnce(state, `decision log: could not look at pull request #${open.number}: ${tail(String(error.message ?? error), 3)}`);
  }
}
