import { basename, dirname, join } from "node:path";
import { noteMerge, noteNo } from "./ticketlog.mjs";
import { checkLine, runLine, setupLine } from "./check.mjs";
import { changesResult, closeOut, kept, mergeKeepingLog, onlyRecords } from "./closing.mjs";
import { isCode } from "./docs.mjs";
import { inScratch } from "./scratch.mjs";
import { cancelFiled, prepare } from "./decisions.mjs";
import { defaultBranchOf, gh, levelBase } from "./gh.mjs";
import { notify } from "./notify.mjs";
import { epicOf, pausedBy } from "./order.mjs";
import { changedFiles, checkedOut, contains, dropCheckout, git, gitRemote, quietGit, quietGitRemote, reapByCwd, tail } from "./proc.mjs";
import { clashes, covers, failureDetail, lookAtRound, noteFinished, refusedBy, roundLine, startRound, stuckLimit, viewPull } from "./rounds.mjs";
import { guardPush } from "./security.mjs";
import { inLine, turnOf } from "./turn.mjs";
import { turnWait } from "./workers.mjs";
import { judgedRef, ticketTextAt } from "../../sensors/lib/log.mjs";
import { titleOf, today, workDir } from "../../sensors/lib/tickets.mjs";

export function hasBranch(repo, branch) {
  return Boolean(branch) && git(repo, "branch", "--list", branch) !== "";
}

export function isFree(config) {
  return git(config.repo, "status", "--porcelain") === "" && git(config.repo, "branch", "--show-current") === config.base;
}

function blocked(state, id, { stuck, lined, ...entry }, reason) {
  noteNo(state.dir, id, "pull request", reason);
  state.setTicket(id, { ...entry, status: "blocked", reason, finding: undefined });
  return { ok: false, text: reason };
}

const refused = (entry) => ({ ...entry, noes: (entry.noes ?? 0) + 1 });

function sentBack(state, id, { stuck, lined, ...entry }, finding, reason = "Sent back to the builder on the same branch") {
  noteNo(state.dir, id, "pull request", finding);
  state.setTicket(id, { ...entry, status: "resume", finding, reason });
}

function sentBackFirst(config, state, id, files, reason) {
  sentBack(state, id, { ...state.tickets[id], front: true }, conflictFinding(config, files), reason);
}

function mark(state, id, stuck) {
  const { stuck: before, ...entry } = state.tickets[id];
  state.setTicket(id, stuck === undefined ? entry : { ...entry, stuck });
}

async function checkOn(config, line, label) {
  if (!line) return undefined;
  const outcome = await runLine(config, line);
  if (outcome.code === 0 && !outcome.timedOut) return undefined;
  return `${label} (${line}) failed:\n${tail(outcome.stdout + outcome.stderr, 40)}`;
}

async function checkTree(config) {
  const [label, line] = roundLine(config);
  return (await checkOn(config, setupLine(config), "Setting up the checkout"))
    ?? (await checkOn(config, line, `The ${label.toLowerCase()}`))
    ?? (await checkOn(config, checkLine(config), "The check"));
}

export const updating = new Set();

async function mergeAside(config, state, tree, { id, branch, lacking, recheck, onRecheck }) {
  const before = git(config.repo, "rev-parse", branch);
  git(config.repo, "worktree", "prune");
  git(config.repo, "worktree", "add", "-q", "--detach", tree, branch);
  try {
    for (const ref of lacking) {
      try {
        mergeKeepingLog(tree, ["-q", "--no-edit", ref], "ours");
      } catch (error) {
        const conflicts = changedFiles(tree, "--diff-filter=U");
        quietGit(tree, "merge", "--abort");
        if (conflicts.length === 0) throw error;
        return { conflicts: [...new Set(conflicts)] };
      }
    }
    closeOut({ ...config, repo: tree }, id);
    if (recheck) onRecheck?.();
    const failure = recheck ? await checkTree({ ...config, repo: tree, proof: state.tickets[id]?.proof }) : undefined;
    git(config.repo, "update-ref", `refs/heads/${branch}`, git(tree, "rev-parse", "HEAD"), before);
    return { merged: true, recheck, failure, before };
  } finally {
    await reapByCwd(tree, (line) => state.log(line));
    dropCheckout(config.repo, tree);
  }
}

async function bringUpToDate(config, state, id, branch, target, onRecheck) {
  const lacking = [config.base, target].filter((ref) => ref !== undefined && !contains(config.repo, ref, branch));
  if (lacking.length === 0) return { merged: false };
  if (checkedOut(config.repo, branch)) throw new Error(`${branch} is checked out elsewhere`);
  const recheck = lacking.some((ref) => changesResult(config.repo, branch, ref));
  const rejudge = lacking.some((ref) => changedFiles(config.repo, `${branch}...${ref}`).some(isCode));
  const update = await inScratch(config, (dir) => mergeAside(config, state, join(dir, "tree"), { id, branch, lacking, recheck, onRecheck }));
  return { ...update, rejudge };
}

async function whileUpdating(id, work) {
  updating.add(id);
  try {
    return await work();
  } finally {
    updating.delete(id);
  }
}

async function judgedAgain(config, state, id, update) {
  const { stuck, lined, ...entry } = state.tickets[id];
  if (!update.merged || !update.rejudge || update.failure || !String(entry.verdict).startsWith("PASS")) return false;
  if (entry.pr !== undefined && entry.proof !== "github") {
    try {
      await gh(config, ["pr", "merge", String(entry.pr.number), "--disable-auto"]);
    } catch (error) {
      git(config.repo, "update-ref", `refs/heads/${entry.branch}`, update.before);
      throw error;
    }
  }
  state.setTicket(id, { ...entry, status: "resume", front: true, attempts: (entry.attempts || 1) - 1, verifying: update.before, reason: `${config.base} brought new code after the verdict, so it is judged again` });
  state.log(`ship: ${id}: ${config.base} brought new code after the verdict, judging it again`);
  return true;
}

function checksNote(config, recheck) {
  return recheck ? "gates and check run again and passed" : `gates and check skipped, ${config.base} brought only decision log, changelog, ticket or work files`;
}

function failedAfterMerge(config, failure) {
  return `While it waited to merge, ${config.base} moved. It was merged into the branch without conflicts, but the result no longer passes:\n\n${failure}`;
}

function conflictFinding(config, files) {
  return `While it waited to merge, ${config.base} moved. Bringing it up to date conflicts in ${files.join(", ")}. Run git merge ${config.base} on this branch, resolve every conflict so both changes keep working, and commit the merge.`;
}

function recordsReason(config, branch, files) {
  const where = files.length > 0 ? `in ${files.join(", ")}` : "that git does not find on this machine";
  return `The pull request for ${branch} has a conflict with ${config.base} ${where}, and the run could not clear it. No builder is called for record files: merge ${config.base} into ${branch} and push it, or reject the ticket.`;
}

export async function findOwnPull(config, branch) {
  const list = JSON.parse(await gh(config, ["pr", "list", "--head", branch, "--state", "open", "--json", "number,url,isDraft"]));
  return list[0];
}

const titleFor = (repo, branch, id) => `${id}: ${titleOf(ticketTextAt(repo, branch, id) ?? "", id)}`;

const createPull = async (config, branch, title, body) => {
  const base = (await defaultBranchOf(config)) ?? config.base;
  const url = (await gh(config, ["pr", "create", "--head", branch, "--base", base, "--title", title, "--body", body])).trim();
  return { number: Number(url.match(/(\d+)\s*$/)?.[1]), url };
};

const treeOf = (repo, ref) => quietGit(repo, "rev-parse", `${ref}^{tree}`);

function sentFor(repo, branch, sent) {
  return sent !== undefined && treeOf(repo, sent) === treeOf(repo, branch) ? sent : git(repo, "rev-parse", branch);
}

function bodyFor(config, id, branch, htmlUrl) {
  const judged = quietGit(config.repo, "rev-parse", judgedRef(config.repo, branch, id)) ?? branch;
  const verdict = quietGit(config.repo, "show", `${judged}:${workDir(id)}/4-test/verdict.md`) ?? "(no verdict file)";
  return [`Verdict and the verifier's notes:`, "", verdict.trimEnd(), "", `Ticket files: ${htmlUrl}/tree/${judged}/${workDir(id)}`].join("\n");
}

async function push(config, branch, from = branch) {
  const { repo } = config;
  const what = `${from}:refs/heads/${branch}`;
  guardPush(config, from, branch);
  try {
    await gitRemote(repo, "push", "origin", what);
  } catch {
    await gitRemote(repo, "push", "--force-with-lease", "origin", what);
  }
}

async function numberEntry(config, id, branch, number) {
  git(config.repo, "switch", branch);
  try {
    closeOut(config, id, { pr: number });
  } finally {
    git(config.repo, "switch", config.base);
  }
  await push(config, branch);
}

function awaitMerge(state, id, { stuck, lined, ...entry }, pr, passedAt) {
  const github = entry.proof === "github" ? { passedAt } : {};
  state.setTicket(id, { ...entry, status: "merging", pr: { ...pr, ...github, pushedAt: state.now().toISOString() } });
}

async function openPr(config, state, id, entry) {
  const { repo } = config;
  const branch = entry.branch;
  const github = entry.proof === "github";
  const passedAt = entry.verdict === undefined ? git(repo, "rev-parse", branch) : entry.passedAt ?? entry.pr?.passedAt;
  const fail = (what, error) => {
    const reason = `${what}: ${tail(String(error.message ?? error), 3)}`;
    if (!github || refusedBy(error)) return blocked(state, id, entry, reason);
    logOnce(state, `ship: ${id}: ${reason}; it keeps its turn and is tried again`);
    return { ok: true, text: "keeps its turn until GitHub can be reached" };
  };
  const first = sentFor(repo, branch, state.rounds[id]?.sha);
  try {
    await push(config, branch, first);
  } catch (error) {
    return fail(`Could not push ${branch} to origin`, error);
  }
  const title = titleFor(repo, branch, id);
  let htmlUrl;
  let existing;
  try {
    htmlUrl = JSON.parse(await gh(config, ["repo", "view", "--json", "url"])).url;
    existing = await findOwnPull(config, branch);
  } catch (error) {
    return fail(`Could not reach gh to open a pull request for ${branch}`, error);
  }
  const body = bodyFor(config, id, branch, htmlUrl);
  let number;
  let url;
  try {
    if (existing === undefined) {
      ({ number, url } = await createPull(config, branch, title, body));
      number = String(number);
    } else {
      number = String(existing.number);
      url = existing.url;
      await gh(config, ["pr", "edit", number, "--title", title, "--body", body]);
    }
    if (github) startRound(config, state, id, first, Number(number));
    else {
      await numberEntry(config, id, branch, Number(number));
      await gh(config, ["pr", "merge", number, "--auto", "--squash"]);
    }
  } catch (error) {
    return fail(`gh could not open or auto-merge the pull request for ${branch}`, error);
  }
  awaitMerge(state, id, entry, { number: Number(number), url }, passedAt);
  const then = github ? "it merges when all tests at GitHub pass" : "auto-merge requested";
  return { ok: true, text: `pull request #${number} ${existing === undefined ? "opened" : "updated"}, ${then}` };
}

export async function shipTicket(config, state, id, decision = {}) {
  const { repo } = config;
  const entry = state.tickets[id];
  if (entry === undefined) return { ok: false, text: `no record of ticket ${id}` };
  if (!hasBranch(repo, entry.branch)) return blocked(state, id, entry, `Branch ${entry.branch} no longer exists, so there is nothing to ship.`);
  try {
    prepare(config, id, entry, decision);
  } catch (error) {
    return blocked(state, id, entry, `Could not get ${entry.branch} ready to merge: ${tail(String(error.message ?? error), 3)}`);
  }
  if (entry.proof !== "github") return whileUpdating(id, () => sendOut(config, state, id));
  const { stuck, ...rest } = entry;
  state.setTicket(id, { ...rest, status: "merging", lined: state.now().toISOString() });
  const ahead = whoseTurn(config, state);
  return ahead === id ? takeTurn(config, state, id) : { ok: true, text: lowerFirst(turnWait(ahead)) };
}

const lowerFirst = (text) => `${text[0].toLowerCase()}${text.slice(1)}`;

export function whoseTurn(config, state) {
  const isPaused = (id) => pausedBy(dirname(state.dir), basename(state.dir), id, epicOf(ticketTextAt(config.repo, state.tickets[id].branch, id) ?? "")) !== undefined;
  return turnOf(state, isPaused);
}

function takeTurn(config, state, id) {
  state.setTurn(id);
  return whileUpdating(id, () => sendOut(config, state, id));
}

async function nextTakesTurn(config, state) {
  const id = whoseTurn(config, state);
  if (!inLine(state.tickets[id]) || updating.has(id)) return;
  const { ok, text } = await takeTurn(config, state, id);
  if (ok) logOnce(state, `ship: ${id}: ${text}`);
  else await notify(config, state, `${id}: not merged`, text);
}

async function sendOut(config, state, id) {
  const entry = state.tickets[id];
  let update;
  try {
    update = await bringUpToDate(config, state, id, entry.branch, await level(config));
  } catch (error) {
    return blocked(state, id, entry, `Could not bring ${entry.branch} up to date: ${tail(String(error.message ?? error), 3)}`);
  }
  if (update.conflicts && onlyRecords(update.conflicts)) return blocked(state, id, entry, recordsReason(config, entry.branch, update.conflicts));
  if (update.conflicts || update.failure) {
    if (update.conflicts) sentBackFirst(config, state, id, update.conflicts);
    else sentBack(state, id, refused(entry), failedAfterMerge(config, update.failure));
    return { ok: true, text: "sent back to the builder, the base moved while it waited to merge" };
  }
  if (update.merged) state.log(`ship: ${id}: brought up to date with ${config.base} before its pull request; ${checksNote(config, update.recheck)}`);
  if (cancelFiled(state.dir, id)) return { ok: false, text: "cancelled, so not shipped" };
  try {
    if (await judgedAgain(config, state, id, update)) return { ok: true, text: "the base brought new code after the verdict, so it is judged again" };
  } catch (error) {
    return blocked(state, id, entry, `Could not hold back the pull request of ${entry.branch} to judge the new code: ${tail(String(error.message ?? error), 3)}`);
  }
  return openPr(config, state, id, state.tickets[id]);
}

const isMerging = (state, id) => state.tickets[id]?.status === "merging";

export function merging(state) {
  return Object.keys(state.tickets).filter((id) => isMerging(state, id));
}

export function pollDelay(config, state) {
  return state.ghDown ? config.prPollDownMs ?? 5 * 60_000 : config.prPollMs ?? 30_000;
}

async function settleMerged(config, state, id, entry, pull) {
  const defaultBranch = await defaultBranchOf(config);
  if (defaultBranch === undefined) {
    state.log(`ship: could not reach origin to level ${config.base} after ${id} merged; the run stops`);
    return false;
  }
  const since = quietGit(config.repo, "merge-base", `origin/${defaultBranch}`, config.base);
  try {
    await gitRemote(config.repo, "fetch", "-q", "origin", defaultBranch);
  } catch (error) {
    state.log(`ship: could not fetch origin to level ${config.base} after ${id} merged: ${tail(String(error.message ?? error), 3)}; the run stops`);
    return false;
  }
  if (!isMerging(state, id) || !isFree(config)) return true;
  const { sha, conflicts } = levelBase(config, defaultBranch, since);
  if (sha === undefined) {
    state.log(`ship: bringing ${config.base} in line with ${defaultBranch} after ${id} merged would conflict; left ${config.base} as it was, the run stops${conflicts?.length ? ` (${conflicts.join(", ")})` : ""}`);
    return false;
  }
  const mergedBy = pull.mergedBy?.login ?? pull.mergedBy ?? "GitHub";
  const ticket = ticketTextAt(config.repo, entry.branch, id);
  const at = pull.mergedAt ?? new Date().toISOString();
  closeOut(config, id, { date: today(at), pr: entry.pr?.number });
  state.setTicket(id, { ...entry, status: "merged", mergedBy, mergedHead: pull.headRefOid, ...kept(ticket, at) });
  const squashed = pull.mergeCommit?.oid;
  const known = squashed && quietGit(config.repo, "cat-file", "-e", squashed) !== undefined;
  noteMerge(state.dir, id, mergedBy, config.repo, ...(known ? [`${squashed}^`, squashed] : [`${since}...${entry.branch}`]));
  state.log(`ship: ${id}: merged by ${mergedBy} via pull request #${entry.pr.number}`);
  return true;
}

function overlaps(repo, branch, target) {
  if (target === undefined || contains(repo, target, branch)) return false;
  const own = new Set(changedFiles(repo, `${target}...${branch}`));
  return changedFiles(repo, `${branch}...${target}`).some((path) => own.has(path));
}

function filesInConflict(config, branch, target) {
  if (target === undefined) return [];
  try {
    git(config.repo, "merge-tree", "--write-tree", "--name-only", "--no-messages", target, branch);
    return [];
  } catch (error) {
    return String(error.stdout ?? "").trim().split("\n").slice(1);
  }
}

async function sendUp(config, state, id, branch, sha) {
  await push(config, branch, sha);
  const { proof, pr } = state.tickets[id];
  if (proof === "github") startRound(config, state, id, sha, pr.number);
}

async function pushNewer(config, state, id, branch) {
  const head = quietGit(config.repo, "rev-parse", branch);
  if (head === quietGit(config.repo, "rev-parse", `origin/${branch}`)) return false;
  await sendUp(config, state, id, branch, head);
  return true;
}

const reported = (stuck) => stuck?.what === "conflict" && stuck.logged === true;

const troubles = new Set();

export function logOnce(state, line) {
  const key = state.dir + line;
  if (!troubles.has(key)) state.log(line);
  troubles.add(key);
}

async function cannotClear(config, state, id, target, files, trouble) {
  const entry = state.tickets[id];
  const number = entry.pr.number;
  const found = files ?? filesInConflict(config, entry.branch, target);
  const where = found.length > 0 ? ` in ${found.join(", ")}` : "";
  if (!reported(entry.stuck)) {
    state.log(`ship: ${id}: pull request #${number} conflicts with ${config.base}${where} and the run cannot clear it${trouble ? `: ${trouble}` : ""}`);
    return mark(state, id, { what: "conflict", logged: true, since: entry.stuck?.what === "conflict" ? entry.stuck.since : state.now().toISOString(), text: `Conflicts with ${config.base}${where}. The run cannot clear it and keeps trying` });
  }
  if (state.now().getTime() - Date.parse(entry.stuck.since) < stuckLimit(config)) return undefined;
  if (!onlyRecords(found)) return sentBackFirst(config, state, id, found, `Pull request #${number} conflicts with ${config.base}${where}`);
  const reason = recordsReason(config, entry.branch, found);
  blocked(state, id, entry, reason);
  return notify(config, state, `${id}: blocked`, reason);
}

async function clearConflict(config, state, id, target, conflicting) {
  const { branch, pr } = state.tickets[id];
  const working = () => {
    if (conflicting && !reported(state.tickets[id].stuck)) mark(state, id, { what: "conflict", since: state.now().toISOString(), text: `Conflicts with ${config.base}. The run is bringing it up to date and testing it again` });
  };
  let update = {};
  let pushed = false;
  let trouble;
  try {
    update = await whileUpdating(id, () => bringUpToDate(config, state, id, branch, target, working));
    if (!isMerging(state, id) || (await judgedAgain(config, state, id, update))) return undefined;
    if (!update.conflicts && !update.failure) pushed = await pushNewer(config, state, id, branch);
  } catch (error) {
    trouble = tail(String(error.message ?? error), 3);
  }
  const entry = state.tickets[id];
  if (entry?.status !== "merging") return undefined;
  if (update.failure) return sentBack(state, id, refused(entry), failedAfterMerge(config, update.failure));
  if (update.conflicts && !onlyRecords(update.conflicts)) return sentBackFirst(config, state, id, update.conflicts, `Pull request #${pr.number} conflicts with ${config.base} in ${update.conflicts.join(", ")}`);
  if (pushed) {
    state.log(`ship: ${id}: pull request #${pr.number} brought up to date with ${config.base} and pushed; ${checksNote(config, update.recheck)}`);
    const { stuck, ...rest } = entry;
    return state.setTicket(id, { ...rest, ...(reported(stuck) ? { stuck } : {}), pr: { ...pr, pushedAt: state.now().toISOString() } });
  }
  if (conflicting || update.conflicts) return cannotClear(config, state, id, target, update.conflicts, trouble);
  if (trouble) logOnce(state, `ship: ${id}: could not bring pull request #${pr.number} up to date: ${trouble}`);
  return undefined;
}

function watchChecks(config, state, id, pull) {
  const { pr, stuck, updatedAt } = state.tickets[id];
  const silent = (pull.statusCheckRollup ?? []).length === 0;
  const since = pr.pushedAt ?? updatedAt;
  if (stuck !== undefined) {
    if (stuck.what === "nochecks" && silent) return;
    if (stuck.logged) state.log(`ship: ${id}: pull request #${pr.number} ${stuck.what === "nochecks" ? "has checks now" : "can merge again"}`);
    mark(state, id, undefined);
  } else if (silent && state.now().getTime() - Date.parse(since) >= stuckLimit(config)) {
    state.log(`ship: ${id}: pull request #${pr.number}: no checks have started, since ${since}`);
    mark(state, id, { what: "nochecks", logged: true, since, text: "No checks have started on it" });
  }
}

async function tryAgain(config, state, id, extra, finding, reason) {
  const entry = { ...state.tickets[id], ...extra };
  const { limit, attempts } = entry;
  if (limit === undefined || attempts < limit) return sentBack(state, id, { ...entry, last: limit }, finding, reason);
  const why = `Still failing after ${attempts} attempts. Last finding:\n${finding}`;
  blocked(state, id, entry, why);
  return notify(config, state, `${id}: blocked`, why);
}

async function watchRound(config, state, id, pull, sha) {
  const entry = state.tickets[id];
  const { pr } = entry;
  startRound(config, state, id, sha, pr.number);
  const { kind, names, finding, reason } = await lookAtRound(config, state, id, pull);
  if (state.tickets[id] !== entry) return "changed";
  if (kind === "failed") await tryAgain(config, state, id, { noes: (entry.noes ?? 0) + 1 }, finding, `Pull request #${pr.number}'s checks failed: ${names}`);
  if (kind === "stuck") {
    blocked(state, id, state.tickets[id], reason);
    await notify(config, state, `${id}: blocked`, reason);
  }
  return kind;
}

async function proveAndMerge(config, state, id, pull, target, conflicting) {
  const { branch, pr } = state.tickets[id];
  const round = state.rounds[id];
  if (round?.reopen) return watchRound(config, state, id, pull, round.sha);
  const head = sentFor(config.repo, branch, round?.sha);
  const number = String(pr.number);
  if (pull.headRefOid !== head) {
    if ([round?.sha, round?.before].includes(pull.headRefOid) || contains(config.repo, pull.headRefOid, head)) return sendUp(config, state, id, branch, head);
    const reason = `Pull request #${number} holds commits on ${branch} that this machine did not make, so nothing proves them.`;
    blocked(state, id, state.tickets[id], reason);
    return notify(config, state, `${id}: blocked`, reason);
  }
  const behind = target !== undefined && !contains(config.repo, target, branch) && changesResult(config.repo, branch, target);
  noteFinished(state, id, pull);
  if (conflicting || behind) return clearConflict(config, state, id, target, conflicting);
  const kind = await watchRound(config, state, id, pull, head);
  if (kind !== "green" && kind !== "pending") return undefined;
  if (!covers(config.repo, [config.base, target], pr.passedAt, head)) {
    return tryAgain(config, state, id, { verifying: pr.passedAt ?? "", front: true }, "The code on the branch changed after the judge looked at it.", "The judge looks at the change again");
  }
  if (pull.isDraft) await gh(config, ["pr", "ready", number]);
  if (kind !== "green" || pull.mergeable === "UNKNOWN" || target === undefined) return undefined;
  await gh(config, ["pr", "merge", number, "--squash", "--match-head-commit", head]);
  return "merged";
}

async function cannotGoOn(config, state, id, error) {
  const { pr, stuck } = state.tickets[id];
  const reason = `pull request #${pr.number} cannot go on: ${tail(String(error.message ?? error), 3)}`;
  const before = stuck?.what === "trouble" ? stuck : undefined;
  const since = before?.since ?? state.now().toISOString();
  logOnce(state, `ship: ${id}: ${reason}`);
  if (!refusedBy(error) || state.now().getTime() - Date.parse(since) < stuckLimit(config)) {
    return before?.text === reason ? undefined : mark(state, id, { what: "trouble", since, text: reason });
  }
  blocked(state, id, state.tickets[id], reason);
  return notify(config, state, `${id}: blocked`, reason);
}

async function reconcile(config, state, id, target) {
  const entry = state.tickets[id];
  const number = entry.pr?.number;
  let pull;
  try {
    pull = await viewPull(config, number);
  } catch (error) {
    state.log(`ship: could not look at pull request #${number} for ${id}: ${tail(String(error.message ?? error), 3)}`);
    return { down: true, stop: false };
  }
  if (state.tickets[id] !== entry) return { down: false, stop: false };
  if (pull.state === "MERGED") {
    if (!isFree(config)) return { down: false, stop: false };
    const leveled = await settleMerged(config, state, id, entry, pull);
    return { down: false, stop: !leveled };
  }
  if (pull.state === "CLOSED" && !state.rounds[id]?.reopen) {
    blocked(state, id, entry, `pull request #${number} was closed without merging`);
    return { down: false, stop: false };
  }
  const conflicting = clashes(pull);
  if (entry.proof === "github") {
    if (whoseTurn(config, state) !== id) return { down: false, stop: false };
    if (state.turn !== id) state.setTurn(id);
    const after = async () => {
      if (!isMerging(state, id)) return;
      try {
        const done = await proveAndMerge(config, state, id, pull, target, conflicting);
        if (isMerging(state, id) && state.tickets[id].stuck?.what === "trouble") mark(state, id, undefined);
        return done === "merged";
      } catch (error) {
        await cannotGoOn(config, state, id, error);
        return false;
      }
    };
    return { down: false, stop: false, after };
  }
  const failed = (pull.statusCheckRollup ?? []).filter((check) => check.conclusion === "FAILURE");
  if (failed.length > 0) {
    const names = failed.map((check) => check.name).join(", ");
    sentBack(state, id, entry, `Pull request #${number}'s checks failed:\n\n${await failureDetail(config, failed)}`, `Pull request #${number}'s checks failed: ${names}`);
    return { down: false, stop: false };
  }
  const after = async () => {
    if (!isMerging(state, id)) return;
    if (conflicting || overlaps(config.repo, entry.branch, target)) await clearConflict(config, state, id, target, conflicting);
    else if (pull.mergeable !== "UNKNOWN") watchChecks(config, state, id, pull);
  };
  return { down: false, stop: false, after };
}

async function level(config) {
  const name = await defaultBranchOf(config);
  if (name === undefined) return undefined;
  const since = quietGit(config.repo, "merge-base", `origin/${name}`, config.base);
  if ((await quietGitRemote(config.repo, "fetch", "-q", "origin", name)) === undefined) return undefined;
  const target = `origin/${name}`;
  if (!contains(config.repo, target, config.base) && isFree(config)) levelBase(config, name, since);
  return target;
}

export async function syncMerging(config, state) {
  const ids = merging(state);
  if (ids.length === 0) {
    state.ghDown = false;
    return { down: false, stop: false };
  }
  const target = await level(config);
  let down = false;
  let stop = false;
  const waiting = [];
  for (const id of ids) {
    if (!isMerging(state, id) || inLine(state.tickets[id])) continue;
    const result = await reconcile(config, state, id, target);
    down = down || result.down;
    stop = stop || result.stop;
    if (result.after) waiting.push(result.after);
  }
  for (const after of waiting) if ((await after()) === true) break;
  state.ghDown = down;
  if (!down && !stop) await nextTakesTurn(config, state);
  return { down, stop };
}

export async function logLeftover(config, state) {
  if (config.publish !== undefined) return;
  const defaultBranch = await defaultBranchOf(config);
  if (defaultBranch === undefined) return;
  await quietGitRemote(config.repo, "fetch", "-q", "origin", defaultBranch);
  const ahead = quietGit(config.repo, "rev-list", "--count", `origin/${defaultBranch}..${config.base}`);
  if (!ahead || ahead === "0") return;
  const subjects = quietGit(config.repo, "log", "--format=%s", `origin/${defaultBranch}..${config.base}`) ?? "";
  state.log(`ship: ${config.base} holds ${ahead} commit(s) GitHub lacks and ACHENTIC_PUBLISH is not set: ${subjects.split("\n").join("; ")}`);
}

export async function closeMerging(config, state, id, decision) {
  const entry = state.tickets[id];
  const number = entry.pr?.number;
  try {
    if (number !== undefined) await gh(config, ["pr", "close", String(number), "--comment", decision.note || "Rejected in mission control."]);
  } catch (error) {
    state.log(`ship: could not close pull request #${number} for ${id}: ${tail(String(error.message ?? error), 3)}`);
    return false;
  }
  await quietGitRemote(config.repo, "push", "origin", "--delete", entry.branch);
  return true;
}
