import { join } from "node:path";
import { noteMerge, noteNo } from "./ticketlog.mjs";
import { checkLine, runLine, setupLine } from "./check.mjs";
import { changesResult, closeOut, kept, mergeKeepingLog, onlyRecords } from "./closing.mjs";
import { isCode } from "./docs.mjs";
import { inScratch } from "./scratch.mjs";
import { prepare } from "./decisions.mjs";
import { defaultBranchOf, gh, levelBase } from "./gh.mjs";
import { notify } from "./notify.mjs";
import { changedFiles, contains, dropCheckout, git, gitRemote, quietGit, quietGitRemote, reapByCwd, tail } from "./proc.mjs";
import { covers, failureDetail, leaveRound, lookAtRound, newRound, refusedBy, roundLine, viewPull, whyOf } from "./rounds.mjs";
import { judgedRef, ticketTextAt } from "../../sensors/lib/log.mjs";
import { titleOf, today, workDir } from "../../sensors/lib/tickets.mjs";

export function hasBranch(repo, branch) {
  return Boolean(branch) && git(repo, "branch", "--list", branch) !== "";
}

export function isFree(config) {
  return git(config.repo, "status", "--porcelain") === "" && git(config.repo, "branch", "--show-current") === config.base;
}

function leaving(state, id, entry, why) {
  const round = leaveRound(state, id, entry.pr?.round ?? entry.passed?.round ?? entry.judged?.round, why);
  return entry.pr?.round === undefined ? entry : { ...entry, pr: { ...entry.pr, round } };
}

function blocked(state, id, { stuck, ...entry }, reason) {
  noteNo(state.dir, id, "pull request", reason);
  state.setTicket(id, { ...leaving(state, id, entry, "the ticket is blocked"), status: "blocked", reason, finding: undefined });
  return { ok: false, text: reason };
}

const refused = (entry) => ({ ...entry, noes: (entry.noes ?? 0) + 1 });

function sentBack(state, id, { stuck, ...entry }, finding, reason = "Sent back to the builder on the same branch") {
  noteNo(state.dir, id, "pull request", finding);
  state.setTicket(id, { ...leaving(state, id, entry, "the ticket went back to work"), status: "resume", finding, reason });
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

function checkedOut(repo, branch) {
  return git(repo, "worktree", "list", "--porcelain").split("\n").includes(`branch refs/heads/${branch}`);
}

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
  updating.add(id);
  try {
    const update = await inScratch(config, (dir) => mergeAside(config, state, join(dir, "tree"), { id, branch, lacking, recheck, onRecheck }));
    return { ...update, rejudge };
  } finally {
    updating.delete(id);
  }
}

async function judgedAgain(config, state, id, update) {
  const { stuck, ...entry } = state.tickets[id];
  if (!update.merged || !update.rejudge || update.failure || !String(entry.verdict).startsWith("PASS")) return false;
  if (entry.pr !== undefined && entry.proof !== "github") {
    try {
      await gh(config, ["pr", "merge", String(entry.pr.number), "--disable-auto"]);
    } catch (error) {
      git(config.repo, "update-ref", `refs/heads/${entry.branch}`, update.before);
      throw error;
    }
  }
  state.setTicket(id, { ...entry, status: "resume", attempts: (entry.attempts || 1) - 1, verifying: update.before, reason: `${config.base} brought new code after the verdict, so it is judged again` });
  state.log(`ship: ${id}: ${config.base} brought new code after the verdict, judging it again`);
  return true;
}

function checksNote(config, recheck) {
  return recheck ? "gates and check run again and passed" : `gates and check skipped, ${config.base} brought only decision log, changelog, ticket or work files`;
}

function failedAfterMerge(config, failure) {
  return `While its pull request waited, ${config.base} moved. It was merged into the branch without conflicts, but the result no longer passes:\n\n${failure}`;
}

function conflictFinding(config, files) {
  return `While its pull request waited, ${config.base} moved. Bringing it up to date conflicts in ${files.join(", ")}. Run git merge ${config.base} on this branch, resolve every conflict so both changes keep working, and commit the merge.`;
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

const createPull = async (config, branch, title, body, ...more) => {
  const base = (await defaultBranchOf(config)) ?? config.base;
  const url = (await gh(config, ["pr", "create", "--head", branch, "--base", base, "--title", title, "--body", body, ...more])).trim();
  return { number: Number(url.match(/(\d+)\s*$/)?.[1]), url };
};

const treeOf = (repo, ref) => quietGit(repo, "rev-parse", `${ref}^{tree}`);

function sentFor(repo, branch, sent) {
  return sent !== undefined && treeOf(repo, sent) === treeOf(repo, branch) ? sent : git(repo, "rev-parse", branch);
}

export async function openDraft(config, id, branch, sent) {
  await push(config.repo, branch, sent);
  const existing = await findOwnPull(config, branch);
  if (existing === undefined) return createPull(config, branch, titleFor(config.repo, branch, id), "All tests run here while the judge looks at the change.", "--draft");
  if (!existing.isDraft) await gh(config, ["pr", "ready", String(existing.number), "--undo"]);
  return { number: existing.number, url: existing.url };
}

function bodyFor(config, id, branch, htmlUrl) {
  const judged = quietGit(config.repo, "rev-parse", judgedRef(config.repo, branch, id)) ?? branch;
  const verdict = quietGit(config.repo, "show", `${judged}:${workDir(id)}/4-test/verdict.md`) ?? "(no verdict file)";
  return [`Verdict and the verifier's notes:`, "", verdict.trimEnd(), "", `Ticket files: ${htmlUrl}/tree/${judged}/${workDir(id)}`].join("\n");
}

async function push(repo, branch, from = branch) {
  const what = `${from}:refs/heads/${branch}`;
  try {
    await gitRemote(repo, "push", "origin", what);
  } catch {
    await gitRemote(repo, "push", "--force-with-lease", "origin", what);
  }
}

async function numberEntry(config, id, branch, number, sent) {
  git(config.repo, "switch", branch);
  try {
    closeOut(config, id, { pr: number });
  } finally {
    git(config.repo, "switch", config.base);
  }
  await push(config.repo, branch, sentFor(config.repo, branch, sent));
}

function awaitMerge(state, id, { stuck, ...entry }, pr, passedAt) {
  const round = pr.number === entry.pr?.number ? entry.pr.round : leaveRound(state, id, entry.pr?.round, "a new pull request replaced the closed one");
  const github = entry.proof === "github" ? { passedAt, round } : {};
  state.setTicket(id, { ...entry, status: "merging", pr: { ...pr, ...github, pushedAt: state.now().toISOString() } });
}

async function openPr(config, state, id, entry) {
  const { repo } = config;
  const branch = entry.branch;
  const github = entry.proof === "github";
  const passedAt = entry.verdict === undefined ? git(repo, "rev-parse", branch) : entry.pr?.passedAt;
  const fail = (reason) => {
    if (!github || entry.pr === undefined) return blocked(state, id, entry, reason);
    state.log(`ship: ${id}: ${reason}; it is tried again while the run watches the pull request`);
    awaitMerge(state, id, entry, entry.pr, passedAt);
    return { ok: true, text: `pull request #${entry.pr.number} waits for GitHub` };
  };
  try {
    await push(repo, branch, sentFor(repo, branch, entry.pr?.round?.sha));
  } catch (error) {
    return fail(`Could not push ${branch} to origin: ${tail(String(error.message ?? error), 3)}`);
  }
  const title = titleFor(repo, branch, id);
  let htmlUrl;
  let existing;
  try {
    htmlUrl = JSON.parse(await gh(config, ["repo", "view", "--json", "url"])).url;
    existing = await findOwnPull(config, branch);
  } catch (error) {
    return fail(`Could not reach gh to open a pull request for ${branch}: ${tail(String(error.message ?? error), 3)}`);
  }
  const body = bodyFor(config, id, branch, htmlUrl);
  let number;
  let url;
  try {
    if (existing === undefined) {
      ({ number, url } = await createPull(config, branch, title, body, ...(github ? ["--draft"] : [])));
      number = String(number);
    } else {
      number = String(existing.number);
      url = existing.url;
      await gh(config, ["pr", "edit", number, "--title", title, "--body", body]);
    }
    await numberEntry(config, id, branch, Number(number), entry.pr?.round?.sha);
    if (!github) await gh(config, ["pr", "merge", number, "--auto", "--squash"]);
  } catch (error) {
    return fail(`gh could not open or auto-merge the pull request for ${branch}: ${tail(String(error.message ?? error), 3)}`);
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
  let update;
  try {
    update = await bringUpToDate(config, state, id, entry.branch, await level(config));
  } catch (error) {
    return blocked(state, id, entry, `Could not bring ${entry.branch} up to date: ${tail(String(error.message ?? error), 3)}`);
  }
  if (update.conflicts && onlyRecords(update.conflicts)) return blocked(state, id, entry, recordsReason(config, entry.branch, update.conflicts));
  if (update.conflicts || update.failure) {
    sentBack(state, id, update.failure ? refused(entry) : entry, update.failure ? failedAfterMerge(config, update.failure) : conflictFinding(config, update.conflicts));
    return { ok: true, text: "sent back to the builder, the base moved while its pull request waited" };
  }
  if (update.merged) state.log(`ship: ${id}: brought up to date with ${config.base} before its pull request; ${checksNote(config, update.recheck)}`);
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

function isTested(state, id) {
  const entry = state.tickets[id];
  return entry?.status === "review" && entry.proof === "github" && state.working[id] === undefined && entry.pr?.round !== undefined && !entry.pr.round.ended;
}

export function followed(state) {
  return Object.keys(state.tickets).filter((id) => isMerging(state, id) || isTested(state, id));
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
  state.setTicket(id, { ...leaving(state, id, entry, "the pull request was merged"), status: "merged", mergedBy, ...kept(ticket, at) });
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

async function pushNewer(repo, branch) {
  if (quietGit(repo, "rev-parse", branch) === quietGit(repo, "rev-parse", `origin/${branch}`)) return false;
  await push(repo, branch);
  return true;
}

const reported = (stuck) => stuck?.what === "conflict" && stuck.logged === true;

const troubles = new Set();

export function logOnce(state, line) {
  const key = state.dir + line;
  if (!troubles.has(key)) state.log(line);
  troubles.add(key);
}

function stuckLimit(config) {
  return config.prStuckMs ?? 10 * 60_000;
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
  if (!onlyRecords(found)) return sentBack(state, id, entry, conflictFinding(config, found), `Pull request #${number} conflicts with ${config.base}${where}`);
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
    update = await bringUpToDate(config, state, id, branch, target, working);
    if (!isMerging(state, id) || (await judgedAgain(config, state, id, update))) return undefined;
    if (!update.conflicts && !update.failure) pushed = await pushNewer(config.repo, branch);
  } catch (error) {
    trouble = tail(String(error.message ?? error), 3);
  }
  const entry = state.tickets[id];
  if (entry?.status !== "merging") return undefined;
  if (update.failure) return sentBack(state, id, refused(entry), failedAfterMerge(config, update.failure));
  if (update.conflicts && !onlyRecords(update.conflicts)) return sentBack(state, id, entry, conflictFinding(config, update.conflicts), `Pull request #${pr.number} conflicts with ${config.base} in ${update.conflicts.join(", ")}`);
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
  const seen = await lookAtRound(config, state, id, newRound(state, id, pr.round, sha, whyOf(config, sha)), pull);
  if (state.tickets[id] !== entry) return "changed";
  if (seen.round !== pr.round) state.setTicket(id, { ...entry, pr: { ...pr, round: seen.round } });
  const { kind, names, finding, reason } = seen.outcome;
  if (kind === "failed") await tryAgain(config, state, id, { noes: (entry.noes ?? 0) + 1 }, finding, `Pull request #${pr.number}'s checks failed: ${names}`);
  if (kind === "stuck") {
    blocked(state, id, state.tickets[id], reason);
    await notify(config, state, `${id}: blocked`, reason);
  }
  return kind;
}

async function proveAndMerge(config, state, id, pull, target, conflicting) {
  const { status, branch, pr } = state.tickets[id];
  const untestable = conflicting && (pull.statusCheckRollup ?? []).length === 0;
  if (pr.round?.reopen || (status === "review" && !untestable)) return watchRound(config, state, id, pull, pr.round.sha);
  if (status === "review") return undefined;
  const head = sentFor(config.repo, branch, pr.round?.sha);
  const number = String(pr.number);
  if (pull.headRefOid !== head) {
    if (pull.headRefOid === pr.round?.sha || contains(config.repo, pull.headRefOid, head)) return push(config.repo, branch, head);
    const reason = `Pull request #${number} holds commits on ${branch} that this machine did not make, so nothing proves them.`;
    blocked(state, id, state.tickets[id], reason);
    return notify(config, state, `${id}: blocked`, reason);
  }
  const behind = target !== undefined && !contains(config.repo, target, branch) && changesResult(config.repo, branch, target);
  if (conflicting || behind) return clearConflict(config, state, id, target, conflicting);
  const kind = await watchRound(config, state, id, pull, head);
  if (kind !== "green" && kind !== "pending") return undefined;
  if (!covers(config.repo, [config.base, target], pr.passedAt, head)) {
    return tryAgain(config, state, id, { verifying: pr.passedAt ?? "" }, "The code on the branch changed after the judge looked at it.", "The judge looks at the change again");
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
  if (pull.state === "CLOSED" && !entry.pr.round?.reopen) {
    blocked(state, id, entry, `pull request #${number} was closed without merging`);
    return { down: false, stop: false };
  }
  const conflicting = pull.mergeStateStatus === "DIRTY" || pull.mergeable === "CONFLICTING";
  if (entry.proof === "github") {
    const after = async () => {
      if (!followed(state).includes(id)) return;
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
  const ids = followed(state);
  if (ids.length === 0) {
    state.ghDown = false;
    return { down: false, stop: false };
  }
  const target = merging(state).length > 0 ? await level(config) : undefined;
  let down = false;
  let stop = false;
  const waiting = [];
  for (const id of ids) {
    if (!followed(state).includes(id)) continue;
    const result = await reconcile(config, state, id, target);
    down = down || result.down;
    stop = stop || result.stop;
    if (result.after) waiting.push(result.after);
  }
  for (const after of waiting) if ((await after()) === true) break;
  state.ghDown = down;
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
  leaving(state, id, entry, "the ticket was rejected");
  const number = entry.pr?.number;
  try {
    if (number !== undefined) await gh(config, ["pr", "close", String(number), "--comment", decision.note || "Rejected in mission control."]);
    await quietGitRemote(config.repo, "push", "origin", "--delete", entry.branch);
  } catch (error) {
    state.log(`ship: could not close pull request #${number} for ${id}: ${tail(String(error.message ?? error), 3)}`);
  }
}
