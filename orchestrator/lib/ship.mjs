import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { checkLine } from "./check.mjs";
import { defaultBranchOf, gh, levelBase, quietGit } from "./gh.mjs";
import { git, run, tail } from "./proc.mjs";
import { titleOf, workDir } from "../../sensors/lib/tickets.mjs";

function hasBranch(repo, branch) {
  return Boolean(branch) && git(repo, "branch", "--list", branch) !== "";
}

function blocked(state, id, entry, reason) {
  state.setTicket(id, { ...entry, status: "blocked", reason });
  return { ok: false, text: reason };
}

function sentBack(state, id, entry, finding, reason = "Sent back to the builder on the same branch") {
  state.setTicket(id, { ...entry, status: "resume", finding, reason });
}

function behindBase(config, branch) {
  try {
    git(config.repo, "merge-base", "--is-ancestor", config.base, branch);
    return false;
  } catch {
    return true;
  }
}

async function checkOn(config, line, label) {
  if (line === undefined) return undefined;
  const [bin, ...args] = line.split(" ");
  const outcome = await run(bin, args, { cwd: config.repo, timeoutMs: config.gatesTimeoutMs });
  if (outcome.code === 0 && !outcome.timedOut) return undefined;
  return `${label} (${line}) failed:\n${tail(outcome.stdout + outcome.stderr, 40)}`;
}

async function bringUpToDate(config, state, id, entry) {
  if (!behindBase(config, entry.branch)) return true;
  const { repo, base } = config;
  git(repo, "switch", entry.branch);
  try {
    git(repo, "merge", "-q", "--no-edit", base);
  } catch {
    quietGit(repo, "merge", "--abort");
    git(repo, "switch", base);
    sentBack(state, id, entry, `While its pull request waited, ${base} moved. Bringing it up to date conflicts. Run git merge ${base} on this branch, resolve every conflict so both changes keep working, and commit the merge.`);
    return false;
  }
  const failure = (await checkOn(config, config.gates, "The gates")) ?? (await checkOn(config, checkLine(config), "The check"));
  git(repo, "switch", base);
  if (failure) {
    sentBack(state, id, entry, `While its pull request waited, ${base} moved. It was merged into the branch without conflicts, but the result no longer passes:\n\n${failure}`);
    return false;
  }
  return true;
}

async function findOwnPull(config, branch) {
  const list = JSON.parse(await gh(config, ["pr", "list", "--head", branch, "--state", "open", "--json", "number,url"]));
  return list[0];
}

function bodyFor(config, id, branch, htmlUrl) {
  const verdict = quietGit(config.repo, "show", `${branch}:${workDir(id)}/4-test/verdict.md`) ?? "(no verdict file)";
  return [`Verdict and the verifier's notes:`, "", verdict.trimEnd(), "", `Ticket files: ${htmlUrl}/tree/${branch}/${workDir(id)}`].join("\n");
}

async function openPr(config, state, id, entry) {
  const { repo } = config;
  const branch = entry.branch;
  try {
    git(repo, "push", "origin", `${branch}:${branch}`);
  } catch {
    try {
      git(repo, "push", "--force-with-lease", "origin", `${branch}:${branch}`);
    } catch (error) {
      return blocked(state, id, entry, `Could not push ${branch} to origin: ${tail(String(error.message ?? error), 3)}`);
    }
  }
  const title = `${id}: ${titleOf(quietGit(repo, "show", `${branch}:${workDir(id)}/1-plan/ticket.md`) ?? "", id)}`;
  let htmlUrl;
  let existing;
  try {
    htmlUrl = JSON.parse(await gh(config, ["repo", "view", "--json", "url"])).url;
    existing = await findOwnPull(config, branch);
  } catch (error) {
    return blocked(state, id, entry, `Could not reach gh to open a pull request for ${branch}: ${tail(String(error.message ?? error), 3)}`);
  }
  const body = bodyFor(config, id, branch, htmlUrl);
  let number;
  let url;
  try {
    if (existing === undefined) {
      const base = defaultBranchOf(config) ?? config.base;
      url = (await gh(config, ["pr", "create", "--head", branch, "--base", base, "--title", title, "--body", body])).trim();
      number = url.match(/(\d+)\s*$/)?.[1];
    } else {
      number = String(existing.number);
      url = existing.url;
      await gh(config, ["pr", "edit", number, "--title", title, "--body", body]);
    }
    await gh(config, ["pr", "merge", number, "--auto", "--squash"]);
  } catch (error) {
    return blocked(state, id, entry, `gh could not open or auto-merge the pull request for ${branch}: ${tail(String(error.message ?? error), 3)}`);
  }
  state.setTicket(id, { ...entry, status: "merging", pr: { number: Number(number), url } });
  return { ok: true, text: `pull request #${number} ${existing === undefined ? "opened" : "updated"}, auto-merge requested` };
}

export async function shipTicket(config, state, id, decision = {}) {
  const { repo } = config;
  const entry = state.tickets[id];
  if (entry === undefined) return { ok: false, text: `no record of ticket ${id}` };
  if (!hasBranch(repo, entry.branch)) return blocked(state, id, entry, `Branch ${entry.branch} no longer exists, so there is nothing to ship.`);
  if (decision.note) {
    const path = `${workDir(id)}/4-test/verdict.md`;
    git(repo, "switch", entry.branch);
    appendFileSync(join(repo, path), `\n## Merged by ${decision.by ?? "you, in mission control"}\n${decision.note}\n`);
    git(repo, "add", path);
    git(repo, "commit", "-q", "-m", `${id}: record the review note`);
    git(repo, "switch", config.base);
  }
  const caughtUp = await bringUpToDate(config, state, id, entry);
  if (!caughtUp) return { ok: true, text: "sent back to the builder, the base moved while its pull request waited" };
  return openPr(config, state, id, state.tickets[id]);
}

export function merging(state) {
  return Object.entries(state.tickets).filter(([, entry]) => entry.status === "merging").map(([id]) => id);
}

export function pollDelay(config, state) {
  return state.ghDown ? config.prPollDownMs ?? 5 * 60_000 : config.prPollMs ?? 30_000;
}

const LOG_LINE = /^([^\t]+)\t([^\t]+)\t(\S+) (.*)$/;
const TAP_FAIL = /^not ok\b/;
const MARK = /\berror\b|\bFAIL\b/;

function parseLogLine(line) {
  const match = LOG_LINE.exec(line);
  return match ? { job: match[1], text: match[4] } : { job: undefined, text: line };
}

function tapBlock(parsed, i, picked) {
  picked.add(i);
  let j = i + 1;
  while (j < parsed.length && /^\s/.test(parsed[j].text) && parsed[j].text.trim() !== "" && !/^(ok|not ok)\b/.test(parsed[j].text.trim())) {
    picked.add(j);
    j += 1;
  }
}

function relevantLines(raw, limit) {
  const parsed = raw.trimEnd().split("\n").map(parseLogLine);
  const picked = new Set();
  parsed.forEach((entry, i) => {
    if (TAP_FAIL.test(entry.text)) tapBlock(parsed, i, picked);
  });
  parsed.forEach((entry, i) => {
    if (picked.has(i) || TAP_FAIL.test(entry.text) || !MARK.test(entry.text)) return;
    for (let k = Math.max(0, i - 5); k <= Math.min(parsed.length - 1, i + 5); k += 1) picked.add(k);
  });
  if (picked.size === 0) return undefined;
  const indices = [...picked].sort((a, b) => a - b).slice(0, limit);
  const lines = [];
  let job;
  let previous = -2;
  for (const i of indices) {
    const entry = parsed[i];
    if (entry.job !== undefined && (entry.job !== job || i !== previous + 1)) {
      lines.push(entry.job);
      job = entry.job;
    }
    lines.push(entry.text);
    previous = i;
  }
  return lines.join("\n");
}

async function failureDetail(config, failed) {
  const lines = [];
  for (const check of failed) {
    const runId = check.detailsUrl?.match(/\/runs\/(\d+)/)?.[1];
    let log = "";
    if (runId !== undefined) {
      try {
        const raw = await gh(config, ["run", "view", runId, "--log-failed"]);
        log = relevantLines(raw, 120) ?? tail(raw, 60);
      } catch {}
    }
    lines.push(`- ${check.name}${log ? `:\n${log}` : ""}`);
  }
  return lines.join("\n\n");
}

async function settleMerged(config, state, id, entry, pull) {
  const defaultBranch = defaultBranchOf(config);
  if (defaultBranch === undefined) {
    state.log(`ship: could not reach origin to level ${config.base} after ${id} merged; the run stops`);
    return false;
  }
  const since = quietGit(config.repo, "merge-base", `origin/${defaultBranch}`, config.base);
  try {
    git(config.repo, "fetch", "-q", "origin", defaultBranch);
  } catch (error) {
    state.log(`ship: could not fetch origin to level ${config.base} after ${id} merged: ${tail(String(error.message ?? error), 3)}; the run stops`);
    return false;
  }
  const { sha, conflicts } = levelBase(config, defaultBranch, since);
  if (sha === undefined) {
    state.log(`ship: bringing ${config.base} in line with ${defaultBranch} after ${id} merged would conflict; left ${config.base} as it was, the run stops${conflicts?.length ? ` (${conflicts.join(", ")})` : ""}`);
    return false;
  }
  quietGit(config.repo, "push", "origin", "--delete", entry.branch);
  const mergedBy = pull.mergedBy?.login ?? pull.mergedBy ?? "GitHub";
  state.setTicket(id, { ...entry, status: "merged", mergedBy });
  state.log(`ship: ${id}: merged by ${mergedBy} via pull request #${entry.pr.number}`);
  return true;
}

async function reconcile(config, state, id, safe) {
  const entry = state.tickets[id];
  const number = entry.pr?.number;
  let pull;
  try {
    pull = JSON.parse(await gh(config, ["pr", "view", String(number), "--json", "number,state,url,mergeable,mergeStateStatus,statusCheckRollup,mergedBy"]));
  } catch (error) {
    state.log(`ship: could not look at pull request #${number} for ${id}: ${tail(String(error.message ?? error), 3)}`);
    return { down: true, stop: false };
  }
  if (pull.state === "MERGED") {
    if (!safe) return { down: false, stop: false };
    const leveled = await settleMerged(config, state, id, entry, pull);
    return { down: false, stop: !leveled };
  }
  if (pull.state === "CLOSED") {
    state.setTicket(id, { ...entry, status: "blocked", reason: `pull request #${number} was closed without merging` });
    return { down: false, stop: false };
  }
  const failed = (pull.statusCheckRollup ?? []).filter((check) => check.conclusion === "FAILURE");
  if (failed.length > 0) {
    const names = failed.map((check) => check.name).join(", ");
    sentBack(state, id, entry, `Pull request #${number}'s checks failed:\n\n${await failureDetail(config, failed)}`, `Pull request #${number}'s checks failed: ${names}`);
    return { down: false, stop: false };
  }
  if (safe && (pull.mergeStateStatus === "DIRTY" || pull.mergeable === "CONFLICTING")) {
    if (await bringUpToDate(config, state, id, entry)) {
      const opened = await openPr(config, state, id, state.tickets[id]);
      if (!opened.ok) state.log(`ship: ${id}: ${opened.text}`);
    }
    return { down: false, stop: false };
  }
  return { down: false, stop: false };
}

export async function syncMerging(config, state) {
  const ids = merging(state);
  if (ids.length === 0) {
    state.ghDown = false;
    return { down: false, stop: false };
  }
  const safe = git(config.repo, "status", "--porcelain") === "" && git(config.repo, "branch", "--show-current") === config.base;
  let down = false;
  let stop = false;
  for (const id of ids) {
    const result = await reconcile(config, state, id, safe);
    down = down || result.down;
    stop = stop || result.stop;
  }
  state.ghDown = down;
  return { down, stop };
}

export function logLeftover(config, state) {
  if (config.publish !== undefined) return;
  const defaultBranch = defaultBranchOf(config);
  if (defaultBranch === undefined) return;
  quietGit(config.repo, "fetch", "-q", "origin", defaultBranch);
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
    quietGit(config.repo, "push", "origin", "--delete", entry.branch);
  } catch (error) {
    state.log(`ship: could not close pull request #${number} for ${id}: ${tail(String(error.message ?? error), 3)}`);
  }
}
