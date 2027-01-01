import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { answers } from "./development.mjs";
import { COMMIT, commitKept, kept, keptFor } from "./kept.mjs";
import { onlyRecords } from "./closing.mjs";
import { changedFiles, lines, quietGit, run } from "./proc.mjs";
import { VERDICT_FILE, logAt, ticketTextAt } from "../../sensors/lib/log.mjs";
import { changeOf, lineValue, oneSentence, ticketChange, ticketNumber, titleOf } from "../../sensors/lib/tickets.mjs";

const DIRECT = /^(?!\S+-\d+: )(.+) \(#(\d+)\)$/;
const OLD_VERDICT = /^docs\/verdicts\/verdict-(.+)\.md$/;
const RECORDS_FILE = "releases.json";
const ASKED_WITHIN_MS = 2_000;
const ASKED_KEPT_MS = 5_000;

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
    parsed = kept(file, JSON.parse) ?? {};
  } catch {
    return { problem: `${basename(dir)} has an unreadable live.json` };
  }
  const { name, commit, url, deploy, backup } = parsed;
  const wrong = [["deploy", deploy], ["backup", backup]].filter(([, value]) => value !== undefined && !isCommand(value)).map(([key]) => key);
  if (wrong.length > 0) return { ...parsed, problem: `${basename(dir)} live.json: ${wrong.join(" and ")} must be a list of words` };
  if (deploy !== undefined && (!name || !isCommand(commit) || !url)) return { ...parsed, problem: `${basename(dir)} live.json is missing name, commit or url` };
  return parsed;
}

export async function runningCommit(live, run, timeoutMs = 10_000) {
  if (!isCommand(live.commit)) return undefined;
  const outcome = await run(live.commit[0], live.commit.slice(1), { timeoutMs });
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
  return kept(join(home, RECORDS_FILE), JSON.parse) ?? { releases: [] };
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

export function ticketsAt(repo, ref) {
  if (ref === undefined) return [];
  return COMMIT.test(ref) ? commitKept(repo, ref, () => judgedAt(repo, ref)) : judgedAt(repo, ref);
}

function judgedAt(repo, ref) {
  const files = (quietGit(repo, "ls-tree", "-r", "--name-only", ref, "--", "docs/work", "docs/verdicts") ?? "").split("\n");
  const judged = files.flatMap((file) => (file.match(VERDICT_FILE) ?? file.match(OLD_VERDICT))?.[1] ?? []);
  return [...new Set([...logAt(repo, ref).map((entry) => entry.id), ...judged])];
}

export function ticketsBetween(repo, from, to) {
  const before = new Set(ticketsAt(repo, from));
  return ticketsAt(repo, to).filter((id) => !before.has(id)).sort((a, b) => (ticketNumber(a) ?? 0) - (ticketNumber(b) ?? 0));
}

export function directBetween(repo, from, to) {
  if (from === undefined) return [];
  const merged = lines(quietGit(repo, "log", "--first-parent", "--format=%H %s", `${from}..${to}`) ?? "");
  return merged.flatMap((line) => {
    const [sha] = line.split(" ", 1);
    const [, title, number] = line.slice(sha.length + 1).match(DIRECT) ?? [];
    return title && !onlyRecords(changedFiles(repo, `${sha}^`, sha)) ? [{ title, number: Number(number) }] : [];
  });
}

export const described = (entry) => ({ name: entry.shortName ?? entry.title, sentence: entry.sentence, change: changeOf(entry.change, entry.version) });

export function changesBetween(repo, from, to) {
  const log = new Map(logAt(repo, to).map((entry) => [entry.id, entry]));
  return ticketsBetween(repo, from, to).map((id) => {
    const entry = log.get(id);
    if (entry) return { id, ...described(entry), pr: entry.pr };
    const text = ticketTextAt(repo, to, id) ?? "";
    const name = lineValue(text, "Short name") || titleOf(text, id);
    return { id, name, sentence: oneSentence(text) || name, change: ticketChange(text), pr: undefined };
  });
}

export const listed = (changes) => changes.map((one) => `${one.name} (${one.id})`).join(", ");

export function releaseRef(repo, live, base) {
  const remote = `origin/${base}`;
  return live.push !== false && githubOrigin(repo) && quietGit(repo, "rev-parse", "--verify", "-q", remote) ? remote : base;
}

export const sameCommit = (commit, running) => running !== undefined && commit.startsWith(running);

export function goingBack(records, now) {
  const from = now.version ?? now.settled;
  if (!from) return {};
  const unconfirmed = now.running === undefined ? records.unknown !== undefined : !sameCommit(from.commit, now.running);
  const before = records.releases.findLast((one) => one.version === from.version && one.status === "live")?.before;
  const earlier = now.good.find((one) => one.version === before) ?? now.good.find((one) => compareSemver(one.semver, from.semver) < 0);
  return { from, target: !now.version || unconfirmed ? from : earlier };
}

function liveAt(repo, home, said) {
  const records = readReleases(home);
  const versions = versionTags(repo);
  const good = goodVersions(versions, records);
  const settled = good.find((one) => one.version === records.live) ?? good[0];
  const resolved = (ref) => (ref === undefined ? undefined : quietGit(repo, "rev-parse", "--verify", "-q", `${ref}^{commit}`));
  const running = said?.trusted ? said.commit : undefined;
  const seen = resolved(running);
  const commit = seen ?? resolved(records.astray) ?? settled?.commit;
  const on = (list) => list.find((one) => one.commit === commit && one.version === records.live) ?? list.find((one) => one.commit === commit);
  const version = on(good);
  const name = running !== undefined && seen === undefined ? running.slice(0, 7) : ((version ?? on(versions))?.version ?? commit?.slice(0, 7));
  return { good, settled, commit, version, name, running, said: said?.commit, unknown: running === undefined ? records.unknown : undefined };
}

export function askLiveOften(repo, home) {
  return keptFor(ASKED_KEPT_MS, repo, [join(home, "live.json"), join(home, RECORDS_FILE)], () => askLive(repo, home));
}

export async function askLive(repo, home) {
  const live = loadLiveConfig(home);
  const commit = live.deploy ? await runningCommit(live, run, ASKED_WITHIN_MS) : undefined;
  const trusted = commit !== undefined && (!readReleases(home).unknown || (await answers(live.url, ASKED_WITHIN_MS)));
  return liveAt(repo, home, { commit, trusted });
}

export function waitingSince(repo, records, from, to) {
  const held = records.takenBack ?? [];
  const merged = from === undefined ? [] : goodVersions(versionTags(repo, `--merged=${from}`), records);
  const outside = from === undefined ? [] : goodVersions(versionTags(repo, `--no-merged=${from}`), records);
  const wasLive = new Set(outside.flatMap((one) => ticketsAt(repo, one.commit)));
  const live = new Set(ticketsAt(repo, from));
  const base = merged.find((one) => {
    const holds = ticketsAt(repo, one.commit);
    return !held.some((id) => holds.includes(id));
  });
  const start = held.some((id) => live.has(id)) ? base?.commit : from;
  const changes = changesBetween(repo, base?.commit, to).map((change) => ({
    ...change,
    live: live.has(change.id),
    takenBack: held.includes(change.id) || (wasLive.has(change.id) && !live.has(change.id)),
  }));
  return { base, start, changes };
}

export function releaseStatus(repo, home, base, now = liveAt(repo, home)) {
  const config = loadLiveConfig(home);
  const { changes } = waitingSince(repo, readReleases(home), now.settled && now.commit, releaseRef(repo, config, base));
  const waiting = changes.filter((one) => one.takenBack || !one.live).map(({ id, name, takenBack }) => ({ id, name, takenBack }));
  const unknown = config.problem ?? now.unknown;
  return { version: unknown || !now.settled ? undefined : now.name, deploys: Boolean(config.deploy), unknown, waiting };
}
