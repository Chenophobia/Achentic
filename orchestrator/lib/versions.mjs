import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { gh } from "./gh.mjs";

const RANK = { fix: 0, minor: 1, major: 2 };

export function parseSemver(tag) {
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
  if (level === "major") return { major: v.major + 1, minor: 0, patch: 0 };
  if (level === "minor") return { major: v.major, minor: v.minor + 1, patch: 0 };
  return { major: v.major, minor: v.minor, patch: v.patch + 1 };
}

export function versionLevelOf(text) {
  for (const raw of String(text ?? "").split("\n")) {
    const line = raw.trim();
    if (line.startsWith("Version:")) {
      const value = line.slice("Version:".length).trim().toLowerCase();
      return value === "major" || value === "minor" ? value : "fix";
    }
  }
  return "fix";
}

export function biggestLevel(levels) {
  let best = "fix";
  for (const level of levels) if (RANK[level] > RANK[best]) best = level;
  return best;
}

export function typeLabel(level) {
  if (level === "major") return "Big change";
  if (level === "minor") return "New feature";
  return "Bug fix";
}

export function loadLiveConfig(dir, log) {
  const file = join(dir, "live.json");
  if (!existsSync(file)) return undefined;
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    log(`versions: ${basename(dir)} has an unreadable live.json`);
    return undefined;
  }
  const { name, commit, url, liveWithinMinutes } = parsed ?? {};
  if (!name || !Array.isArray(commit) || commit.length === 0 || !url) {
    log(`versions: ${basename(dir)} live.json is missing name, commit or url`);
    return undefined;
  }
  return { name, commit, url, liveWithinMinutes };
}

export async function runningCommit(live, run) {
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

export async function listReleases(config, repo) {
  const out = await gh({ ghBin: config.ghBin, repo }, ["release", "list", "--json", "tagName,targetCommitish", "-L", "100"]);
  const releases = [];
  for (const entry of JSON.parse(out)) {
    const version = parseSemver(entry.tagName);
    if (version) releases.push({ tag: entry.tagName, version, commit: entry.targetCommitish });
  }
  return releases;
}

export function highestSemver(releases) {
  let best;
  for (const release of releases) if (best === undefined || compareSemver(release.version, best.version) > 0) best = release;
  return best;
}

export async function createRelease(config, repo, tag, commit, title, notes) {
  const out = await gh({ ghBin: config.ghBin, repo }, ["release", "create", tag, "--target", commit, "--title", title, "--notes", notes]);
  return out.trim();
}

export async function compareCommits(config, repo, base, head) {
  const out = await gh({ ghBin: config.ghBin, repo }, ["api", `repos/{owner}/{repo}/compare/${base}...${head}`]);
  return JSON.parse(out).status;
}
