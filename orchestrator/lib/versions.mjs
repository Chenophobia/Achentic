import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { quietGit, run } from "./proc.mjs";
import { VERDICT_FILE, logAt, ticketTextAt } from "../../sensors/lib/log.mjs";
import { changeOf, lineValue, oneSentence, ticketChange, ticketNumber, titleOf } from "../../sensors/lib/tickets.mjs";

const OLD_VERDICT = /^docs\/verdicts\/verdict-(.+)\.md$/;
const RECORDS_FILE = "releases.json";

function parseSemver(tag) {
  const match = String(tag ?? "").match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return undefined;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

export function formatSemver(v) {
  return `${v.major}.${v.minor}.${v.patch}`;
}

export function compareSemver(a, b) {
  return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

export function bumpSemver(v, level) {
  if (level === "big") return { major: v.major + 1, minor: 0, patch: 0 };
  if (level === "fix") return { major: v.major, minor: v.minor, patch: v.patch + 1 };
  return { major: v.major, minor: v.minor + 1, patch: 0 };
}

const isCommand = (value) => Array.isArray(value) && value.length > 0;

export function loadLiveConfig(dir) {
  const file = join(dir, "live.json");
  if (!existsSync(file)) return {};
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8")) ?? {};
  } catch {
    return { problem: `${basename(dir)} has an unreadable live.json` };
  }
  const { name, commit, url, deploy, backup } = parsed;
  const wrong = [["deploy", deploy], ["backup", backup]].filter(([, value]) => value !== undefined && !isCommand(value)).map(([key]) => key);
  if (wrong.length > 0) return { ...parsed, problem: `${basename(dir)} live.json: ${wrong.join(" and ")} must be a list of words` };
  if (deploy !== undefined && (!name || !isCommand(commit) || !url)) return { ...parsed, problem: `${basename(dir)} live.json is missing name, commit or url` };
  return parsed;
}

export async function runningCommit(live, run) {
  if (!isCommand(live.commit)) return undefined;
  const outcome = await run(live.commit[0], live.commit.slice(1), { timeoutMs: 10_000 });
  if (outcome.code !== 0 || outcome.timedOut) return undefined;
  const commit = outcome.stdout.trim().toLowerCase();
  return /^[0-9a-f]{7,40}$/.test(commit) ? commit : undefined;
}

export function repoWebUrl(originUrl) {
  const slug = String(originUrl ?? "")
    .replace(/\.git$/, "")
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
    .replace(/^git@/, "")
    .replace(/^[^/:]+[:/]/, "");
  return `https://github.com/${slug}`;
}

export function githubOrigin(repo) {
  const url = quietGit(repo, "config", "--get", "remote.origin.url");
  return url !== undefined && /github\.com[:/]/.test(url) ? url : undefined;
}

export function versionTags(repo, ...only) {
  const out = quietGit(repo, "for-each-ref", ...only, "--format=%(refname:short) %(objectname) %(*objectname)", "refs/tags") ?? "";
  return out
    .split("\n")
    .flatMap((line) => {
      const [tag, object, peeled] = line.split(" ");
      const semver = parseSemver(tag);
      return semver ? [{ tag, semver, version: formatSemver(semver), commit: peeled || object }] : [];
    })
    .sort((a, b) => compareSemver(b.semver, a.semver));
}

export function readReleases(home) {
  const file = join(home, RECORDS_FILE);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { releases: [] };
}

export function writeReleases(home, records) {
  mkdirSync(home, { recursive: true });
  const file = join(home, RECORDS_FILE);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(records, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

export function goodVersions(versions, records) {
  const bad = new Set(records.releases.filter((one) => one.status === "failed" || one.status === "deploying").map((one) => one.version));
  return versions.filter((one) => !bad.has(one.version));
}

function ticketsAt(repo, ref) {
  if (ref === undefined) return new Set();
  const files = (quietGit(repo, "ls-tree", "-r", "--name-only", ref, "--", "docs/work", "docs/verdicts") ?? "").split("\n");
  const judged = files.flatMap((file) => (file.match(VERDICT_FILE) ?? file.match(OLD_VERDICT))?.[1] ?? []);
  return new Set([...logAt(repo, ref).map((entry) => entry.id), ...judged]);
}

export function ticketsBetween(repo, from, to) {
  const before = ticketsAt(repo, from);
  return [...ticketsAt(repo, to)].filter((id) => !before.has(id)).sort((a, b) => (ticketNumber(a) ?? 0) - (ticketNumber(b) ?? 0));
}

export function changesBetween(repo, from, to) {
  const log = new Map(logAt(repo, to).map((entry) => [entry.id, entry]));
  return ticketsBetween(repo, from, to).map((id) => {
    const entry = log.get(id);
    if (entry) return { id, name: entry.shortName ?? entry.title, sentence: entry.sentence, change: changeOf(entry.change, entry.version), pr: entry.pr };
    const text = ticketTextAt(repo, to, id) ?? "";
    const name = lineValue(text, "Short name") || titleOf(text, id);
    return { id, name, sentence: oneSentence(text) || name, change: ticketChange(text), pr: undefined };
  });
}

export function releaseRef(repo, live, base) {
  const remote = `origin/${base}`;
  return live.push !== false && githubOrigin(repo) && quietGit(repo, "rev-parse", "--verify", "-q", remote) ? remote : base;
}

export const sameCommit = (commit, running) => running !== undefined && commit.startsWith(running);

export function versionRunning(versions, records, running) {
  const holding = versions.filter((one) => sameCommit(one.commit, running));
  return holding.find((one) => one.version === records.live) ?? holding[0];
}

export function waitingSince(repo, records, from, to) {
  const left = from === undefined ? [] : goodVersions(versionTags(repo, `--no-merged=${from}`), records);
  const wasLive = new Set(left.flatMap((one) => [...ticketsAt(repo, one.commit)]));
  return changesBetween(repo, from, to).map((change) => ({ ...change, takenBack: wasLive.has(change.id) }));
}

export async function answers(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(10_000) })).status < 500;
  } catch {
    return false;
  }
}

export async function seenRunning(home) {
  if (!readReleases(home).unknown) return undefined;
  const live = loadLiveConfig(home);
  const commit = await runningCommit(live, run);
  return commit && (await answers(live.url)) ? commit : undefined;
}

export function releaseStatus(repo, home, base, running) {
  const records = readReleases(home);
  const config = loadLiveConfig(home);
  const versions = versionTags(repo);
  const found = versionRunning(versions, records, running);
  const shown = found?.version ?? running?.slice(0, 7) ?? (records.live || goodVersions(versions, records)[0]?.version);
  const at = found?.commit ?? versions.find((one) => one.version === shown)?.commit ?? (shown && quietGit(repo, "rev-parse", "--verify", "-q", `${shown}^{commit}`));
  const unknown = running === undefined ? records.unknown : undefined;
  const waiting = waitingSince(repo, records, at, releaseRef(repo, config, base)).map(({ id, name, takenBack }) => ({ id, name, takenBack }));
  return { version: unknown ? undefined : shown, deploys: Boolean(config.deploy), unknown, waiting };
}
