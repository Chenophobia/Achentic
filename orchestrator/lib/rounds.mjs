import { join } from "node:path";
import { onlyRecords } from "./closing.mjs";
import { isCode } from "./docs.mjs";
import { gh } from "./gh.mjs";
import { changedFiles, contains, finding, git, lines, quietGit, readText, tail } from "./proc.mjs";

const VIEW = "number,state,url,mergeable,mergeStateStatus,statusCheckRollup,mergedBy,mergedAt,mergeCommit,headRefOid,isDraft";
const PASSED = new Set(["SUCCESS", "NEUTRAL"]);
const FAILED = new Set(["FAILURE", "ERROR"]);
const RUNNING = new Set(["PENDING", "EXPECTED"]);
const OUT_OF_TIME = /exceeded the maximum execution time/i;
const SPEC_TIMED = /(?:✔|✖)\s+(.+?)\s+\((\d+(?:\.\d+)?)ms\)/;
const TAP_NAME = /\bok \d+ - (.+?)(?: # .*)?$/;
const TAP_TIME = /\sduration_ms: (\d+(?:\.\d+)?)$/;
const WORKFLOW_RUN = /\/actions\/runs\/\d+/;
const SLOWEST = 10;
const REFUSED = /\[(remote )?rejected\]|permission denied|permission to \S+ denied|repository not found|returned error: 4\d\d|HTTP 4\d\d|GraphQL: /i;
const PASSING = /rate limit|too quickly|something went wrong|timed? ?out|(returned error:|HTTP) (408|429)/i;

export const stuckLimit = (config) => config.prStuckMs ?? 10 * 60_000;

export const clashes = (pull) => pull.mergeStateStatus === "DIRTY" || pull.mergeable === "CONFLICTING";

export function sentBefore(repo, sent, built) {
  const content = (ref) => quietGit(repo, "rev-parse", `${ref}^{tree}`, `${ref}^`);
  return sent !== undefined && content(sent) === content(built) ? sent : built;
}

export function refusedBy(error) {
  const said = String(error.message ?? error).replace(/^[\s\S]*?(exited \d+: |\n)/, "");
  return REFUSED.test(said) && !PASSING.test(said);
}

export function quickLine(config) {
  if (config.quick !== undefined) return config.quick;
  const script = config.gates.split(" ").find((part) => part.endsWith(".sh"));
  const knows = script !== undefined && /\bquick\b/.test(readText(join(config.repo, script)) ?? "");
  return knows ? `${config.gates} quick` : undefined;
}

function declared(config) {
  try {
    return JSON.parse(quietGit(config.repo, "show", `${config.base}:achentic.json`)).round;
  } catch {
    return undefined;
  }
}

export function proofOf(config) {
  const github = (config.round ?? declared(config)) === "github" && config.merge === "pr" && quickLine(config) !== undefined;
  return github ? "github" : "machine";
}

export function roundLine(config) {
  return config.proof === "github" ? ["Quick checks", quickLine(config)] : ["Gates", config.gates];
}

export async function viewPull(config, number) {
  return JSON.parse(await gh(config, ["pr", "view", String(number), "--json", VIEW]));
}

export function covers(repo, bases, passedAt, head) {
  if (!passedAt || !contains(repo, passedAt, head)) return false;
  const since = git(repo, "rev-list", "--first-parent", "--parents", `${passedAt}..${head}`).split("\n").filter(Boolean);
  return since.every((line) => {
    const [sha, first, ...joined] = line.split(" ");
    if (joined.length === 0) return onlyRecords(changedFiles(repo, first, sha));
    return joined.every((other) => bases.some((base) => base !== undefined && contains(repo, other, base)));
  });
}

export function causeOf(repo, base, before, sha, code) {
  if (before === sha) return "a new pull request";
  if (before === undefined || quietGit(repo, "cat-file", "-e", before) === undefined) return code;
  const bases = [base, `origin/${base}`].filter((ref) => quietGit(repo, "rev-parse", "-q", "--verify", ref) !== undefined);
  const added = (...less) => lines(git(repo, "rev-list", sha, `^${before}`, ...less)).length;
  if (added(...bases.map((ref) => `^${ref}`)) < added()) return `the join with ${base}`;
  const changed = changedFiles(repo, before, sha);
  if (onlyRecords(changed)) return "the records";
  return changed.some(isCode) ? code : "the guide pages";
}

export function startRound(config, state, id, sha, pull, code = "a change on the branch") {
  const last = state.rounds[id];
  if (last?.sha === sha && last.pull === pull && !last.left) return;
  state.endRound(id, "was replaced by a newer push");
  const why = last?.sha === sha && last.pull === pull ? last.why : causeOf(config.repo, config.base, last?.sha, sha, code);
  state.setRound(id, { sha, before: last?.sha, pull, why, since: state.now().toISOString() });
}

const runOf = (check) => check.detailsUrl?.match(/\/runs\/(\d+)/)?.[1];
const namesOf = (checks) => checks.map((check) => check.name ?? check.context).join(", ");

async function runText(config, id, ...more) {
  try {
    return await gh(config, ["run", "view", id, ...more]);
  } catch {
    return "";
  }
}

export async function failureDetail(config, failed) {
  const lines = [];
  const read = new Set([undefined]);
  for (const check of failed) {
    const id = runOf(check);
    const log = read.has(id) ? "" : await runText(config, id, "--log-failed");
    read.add(id);
    lines.push(`- ${check.name ?? check.context}${log.trim() ? `:\n${finding(log)}` : ""}`);
  }
  return lines.join("\n\n");
}

function timesIn(log) {
  const timed = [];
  let name;
  for (const line of log.split(/\r?\n/)) {
    const spec = SPEC_TIMED.exec(line);
    if (spec) timed.push({ name: spec[1], ms: Number(spec[2]) });
    name = TAP_NAME.exec(line)?.[1] ?? name;
    const tap = TAP_TIME.exec(line);
    if (tap && name) timed.push({ name, ms: Number(tap[1]) });
    if (tap) name = undefined;
  }
  return timed;
}

async function slowest(config, checks) {
  const logs = [];
  for (const id of new Set(checks.map(runOf).filter(Boolean))) logs.push(await runText(config, id, "--log"));
  const log = logs.join("\n");
  const timed = timesIn(log).sort((a, b) => b.ms - a.ms).slice(0, SLOWEST);
  if (timed.length === 0) return `The log names no test times. Its last lines:\n${tail(log, 30)}`;
  return `The slowest ones:\n${timed.map(({ name, ms }) => `- ${Math.round(ms / 1000)} s: ${name}`).join("\n")}`;
}

function resultOf(check) {
  if (check.status !== undefined && check.status !== "COMPLETED") return undefined;
  const result = check.conclusion || check.state;
  return RUNNING.has(result) ? undefined : result;
}

async function howBroken(config, broken) {
  for (const check of broken) {
    if (check.conclusion === "TIMED_OUT") return "ran out of time";
    const id = runOf(check);
    if (id !== undefined && check.conclusion === "CANCELLED" && OUT_OF_TIME.test(await runText(config, id))) return "ran out of time";
  }
  return broken.every((check) => check.conclusion === "STARTUP_FAILURE") ? "never started" : "was cancelled";
}

async function rerun(config, broken) {
  const ids = [...new Set(broken.map(runOf).filter(Boolean))];
  for (const id of ids) await gh(config, ["run", "rerun", id]);
  return ids.length > 0;
}

async function reopened(config, round, pull) {
  if (pull.state !== "CLOSED") await gh(config, ["pr", "close", String(pull.number)]);
  await gh(config, ["pr", "reopen", String(pull.number)]);
  return { ...round, reopen: undefined };
}

async function stillRunning(config, sha) {
  return JSON.parse(await gh(config, ["run", "list", "--commit", sha, "--json", "status"])).some((run) => run.status !== "completed");
}

const PENDING = { kind: "pending" };

function countedChecks(pull, round) {
  const all = (pull.statusCheckRollup ?? []).filter((check) => check.conclusion !== "SKIPPED");
  return round.again === undefined ? all : all.filter((check) => resultOf(check) === undefined || !(Date.parse(check.completedAt) <= Date.parse(round.again)));
}

export function noteFinished(state, id, pull) {
  const round = state.rounds[id];
  if (round === undefined || pull.headRefOid !== round.sha) return;
  const checks = countedChecks(pull, round);
  if (checks.length > 0 && checks.every((check) => PASSED.has(resultOf(check)))) state.endRound(id, "passed");
}

export async function lookAtRound(config, state, id, pull) {
  const round = state.rounds[id];
  if (round.reopen) {
    state.setRound(id, await reopened(config, round, pull));
    return PENDING;
  }
  if (pull.headRefOid !== round.sha) return PENDING;
  const checks = countedChecks(pull, round);
  const ran = checks.some((check) => WORKFLOW_RUN.test(check.detailsUrl ?? ""));
  const silent = !ran && !clashes(pull) && state.now().getTime() - Date.parse(round.since) >= stuckLimit(config);
  const failed = checks.filter((check) => FAILED.has(resultOf(check)));
  const head = round.sha.slice(0, 7);
  if (failed.length > 0) {
    if (ran && (await stillRunning(config, round.sha))) return PENDING;
    const detail = `GitHub ran all tests on ${head} and they failed:\n\n${await failureDetail(config, failed)}`;
    state.endRound(id, `failed (${namesOf(failed)})`);
    return { kind: "failed", names: namesOf(failed), finding: detail };
  }
  if (ran ? checks.some((check) => resultOf(check) === undefined) : !silent) return PENDING;
  const broken = checks.filter((check) => !PASSED.has(resultOf(check)));
  if (broken.length === 0 && !silent) {
    if (await stillRunning(config, round.sha)) return PENDING;
    state.endRound(id, "passed");
    return { kind: "green" };
  }
  const how = silent ? "never started" : await howBroken(config, broken);
  if (round.again === undefined) {
    const reopen = (await rerun(config, broken)) ? undefined : true;
    state.endRound(id, how);
    const at = state.now().toISOString();
    state.setRound(id, { sha: round.sha, before: round.before, pull: round.pull, why: `starting it again after it ${how}`, since: at, again: at, reopen });
    return PENDING;
  }
  state.endRound(id, how);
  if (how !== "ran out of time") return { kind: "stuck", reason: `The tests at GitHub on ${head} ${how} twice, so nothing proves the change.` };
  const detail = `GitHub ran out of time twice on ${head}. Make the tests faster. ${await slowest(config, broken)}`;
  return { kind: "failed", names: "out of time", finding: detail };
}
