import { join } from "node:path";
import { onlyRecords } from "./closing.mjs";
import { gh } from "./gh.mjs";
import { changedFiles, contains, finding, git, quietGit, readText } from "./proc.mjs";

const VIEW = "number,state,url,mergeable,mergeStateStatus,statusCheckRollup,mergedBy,mergedAt,headRefOid,isDraft";
const PASSED = new Set(["SUCCESS", "NEUTRAL"]);
const FAILED = new Set(["FAILURE", "ERROR"]);
const RUNNING = new Set(["PENDING", "EXPECTED"]);
const OUT_OF_TIME = /exceeded the maximum execution time/i;
const TIMED = /(?:✔|✖|ok \d+ -)\s+(.+?)\s+\((\d+(?:\.\d+)?)ms\)/;
const SLOWEST = 10;
const REFUSED = /\[(remote )?rejected\]|permission denied|permission to \S+ denied|repository not found|returned error: 4\d\d|HTTP 4\d\d|GraphQL: /i;
const PASSING = /rate limit|too quickly|something went wrong|timed? ?out|(returned error:|HTTP) (408|429)/i;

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

export function whyOf(config, sha) {
  if (git(config.repo, "rev-list", "--parents", "-n", "1", sha).split(" ").length > 2) return `the join with ${config.base}`;
  return onlyRecords(changedFiles(config.repo, `${sha}^`, sha)) ? "the records" : "a change on the branch";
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
  for (const check of failed) {
    const id = runOf(check);
    const log = id === undefined ? "" : await runText(config, id, "--log-failed");
    lines.push(`- ${check.name ?? check.context}${log.trim() ? `:\n${finding(log)}` : ""}`);
  }
  return lines.join("\n\n");
}

async function slowest(config, checks) {
  const timed = [];
  for (const id of new Set(checks.map(runOf).filter(Boolean))) {
    for (const line of (await runText(config, id, "--log")).split("\n")) {
      const match = TIMED.exec(line);
      if (match) timed.push({ name: match[1], ms: Number(match[2]) });
    }
  }
  return timed.sort((a, b) => b.ms - a.ms).slice(0, SLOWEST).map(({ name, ms }) => `- ${Math.round(ms / 1000)} s: ${name}`).join("\n");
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

function took(since, now) {
  const seconds = Math.max(0, Math.round((now - Date.parse(since)) / 1000));
  return seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

export function roundEnded(state, id, round, how) {
  if (round === undefined || round.ended) return round;
  state.log(`${id}: round at GitHub on ${round.sha.slice(0, 7)}, started by ${round.why}, ${how} after ${took(round.since, state.now().getTime())}`);
  return { ...round, ended: true };
}

export function leaveRound(state, id, round, why) {
  if (round === undefined || round.ended) return round;
  return { ...roundEnded(state, id, round, `was left running, ${why},`), left: true, reopen: undefined };
}

export function newRound(state, id, before, sha, why) {
  if (before?.sha === sha && !before.left) return before;
  roundEnded(state, id, before, "was replaced by a newer push");
  return { sha, why, since: state.now().toISOString() };
}

async function stillRunning(config, sha) {
  return JSON.parse(await gh(config, ["run", "list", "--commit", sha, "--json", "status"])).some((run) => run.status !== "completed");
}

const pending = (round) => ({ round, outcome: { kind: "pending" } });

export async function lookAtRound(config, state, id, round, pull) {
  if (round.reopen) return pending(await reopened(config, round, pull));
  if (pull.headRefOid !== round.sha) return pending(round);
  const all = (pull.statusCheckRollup ?? []).filter((check) => check.conclusion !== "SKIPPED");
  const checks = round.again === undefined ? all : all.filter((check) => !(Date.parse(check.completedAt) <= Date.parse(round.again)));
  const silent = checks.length === 0 && state.now().getTime() - Date.parse(round.since) >= (config.prStuckMs ?? 10 * 60_000);
  if (checks.length === 0 && !silent) return pending(round);
  const failed = checks.filter((check) => FAILED.has(resultOf(check)));
  const head = round.sha.slice(0, 7);
  if (failed.length > 0) {
    const detail = `GitHub ran all tests on ${head} and they failed:\n\n${await failureDetail(config, failed)}`;
    return { round: roundEnded(state, id, round, `failed (${namesOf(failed)})`), outcome: { kind: "failed", names: namesOf(failed), finding: detail } };
  }
  if (checks.some((check) => resultOf(check) === undefined)) return pending(round);
  const broken = checks.filter((check) => !PASSED.has(resultOf(check)));
  if (broken.length === 0 && !silent) {
    if (await stillRunning(config, round.sha)) return pending(round);
    return { round: roundEnded(state, id, round, "passed"), outcome: { kind: "green" } };
  }
  const how = silent ? "never started" : await howBroken(config, broken);
  if (round.again === undefined) {
    const reopen = (await rerun(config, broken)) ? undefined : true;
    roundEnded(state, id, round, how);
    const at = state.now().toISOString();
    return pending({ sha: round.sha, why: `starting it again after it ${how}`, since: at, again: at, reopen });
  }
  const ended = roundEnded(state, id, round, how);
  if (how !== "ran out of time") return { round: ended, outcome: { kind: "stuck", reason: `The tests at GitHub on ${head} ${how} twice, so nothing proves the change.` } };
  const detail = `GitHub ran out of time twice on ${head}. Make the tests faster. The slowest ones:\n${await slowest(config, broken)}`;
  return { round: ended, outcome: { kind: "failed", names: "out of time", finding: detail } };
}
