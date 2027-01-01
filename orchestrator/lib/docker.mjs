import { contains, quietGit, run, tail } from "./proc.mjs";
import { askLive, compareSemver, goingBack, loadLiveConfig, readReleases, sameCommit, versionTags } from "./versions.mjs";

const TIMEOUT_MS = 10 * 60_000;
const REVISION = "org.opencontainers.image.revision";
const COMMIT_NAME = /^[0-9a-f]{7,40}$/;
const UNITS = { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 };

const lines = (text) => String(text ?? "").split("\n").filter(Boolean);

function bytesIn(words) {
  const [, number, unit] = String(words).match(/^([\d.]+)\s*([kKMGT]?B)/) ?? [];
  return number === undefined ? 0 : Number(number) * UNITS[unit.toUpperCase()];
}

async function docker(config, ...args) {
  const outcome = await run(config.dockerBin ?? "docker", args, { cwd: config.repo, timeoutMs: TIMEOUT_MS });
  if (outcome.code === 127) return undefined;
  if (outcome.code !== 0 || outcome.timedOut) throw new Error(`docker ${args.slice(0, 2).join(" ")}: ${tail(outcome.stderr || outcome.stdout, 3)}`);
  return outcome.stdout;
}

export async function dockerSizes(config) {
  try {
    const said = await docker(config, "system", "df", "--format", "{{.Type}}\t{{.Size}}");
    return new Map(lines(said).map((line) => line.split("\t")));
  } catch {
    return undefined;
  }
}

export function dockerUsage(sizes) {
  return [["Docker images", "Images"], ["Docker build cache", "Build Cache"]].map(([name, type]) => ({ name, bytes: bytesIn(sizes.get(type)) }));
}

export function cacheItems(config, sizes) {
  const size = sizes.get("Build Cache");
  if (size === undefined || size === "0B") return [];
  return [{
    kind: "Docker build cache",
    name: `older than a day (${size} in all)`,
    async remove() {
      const said = await docker(config, "builder", "prune", "--force", "--filter", "until=24h");
      const freed = said?.match(/^Total:\s*(.+)$/m)?.[1]?.trim();
      this.name = `older than a day, ${freed ?? "an unknown amount"} freed`;
      this.bytes = bytesIn(freed);
      return freed !== "0B";
    },
  }];
}

async function usedImages(config) {
  const containers = lines(await docker(config, "ps", "-aq"));
  return new Set(containers.length > 0 ? lines(await docker(config, "inspect", "--format", "{{.Image}}", ...containers)) : []);
}

async function builtFrom(config) {
  const ids = [...new Set(lines(await docker(config, "image", "ls", "-q", "--no-trunc", "--filter", `label=${REVISION}`)))];
  if (ids.length === 0) return [];
  const format = `{{.Id}}\t{{index .Config.Labels "${REVISION}"}}\t{{.Size}}\t{{json .RepoTags}}`;
  return lines(await docker(config, "image", "inspect", "--format", format, ...ids)).map((line) => {
    const [id, revision, size, tags] = line.split("\t");
    const commit = COMMIT_NAME.test(revision) ? quietGit(config.repo, "rev-parse", "--verify", "-q", `${revision}^{commit}`) : undefined;
    return { id, commit, size: Number(size), tags: JSON.parse(tags) ?? [] };
  });
}

export async function imageItems(config, state) {
  const records = readReleases(state.dir);
  if (!loadLiveConfig(state.dir).deploy || !records.releases.some((one) => one.status === "live")) return [];
  const built = await builtFrom(config);
  if (built.length === 0) return [];
  const now = await askLive(config.repo, state.dir);
  if (!now.version || now.unknown || !now.running || !sameCommit(now.commit, now.running)) return [];
  const kept = new Set([now.commit, goingBack(records, now).target?.commit]);
  const lower = new Set(versionTags(config.repo).filter((one) => compareSemver(one.semver, now.version.semver) < 0).map((one) => one.commit));
  const used = await usedImages(config);
  return built
    .filter(({ id, commit }) => commit && !kept.has(commit) && !used.has(id) && (lower.has(commit) || contains(config.repo, commit, now.commit)))
    .map(({ id, size, tags }) => ({ kind: "Docker image", name: tags.join(" ") || id, bytes: size, remove: () => docker(config, "image", "rm", ...(tags.length > 0 ? tags : [id])) }));
}
