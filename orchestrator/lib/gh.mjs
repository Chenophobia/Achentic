import { mergeKeepingLog } from "./closing.mjs";
import { git, quietGit, quietGitRemote, run, tail } from "./proc.mjs";
import { shareable } from "./shareable.mjs";

const GH_TIMEOUT_MS = 60_000;

export const TICKETS_START = "<!-- achentic:tickets -->";
export const TICKETS_END = "<!-- /achentic:tickets -->";

export async function gh(config, args) {
  const outcome = await run(config.ghBin ?? "gh", args.map((arg) => shareable(config, arg)), { cwd: config.repo, timeoutMs: GH_TIMEOUT_MS });
  if (outcome.code === 0 && !outcome.timedOut) return outcome.stdout;
  throw new Error(`gh ${args.join(" ")} ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}: ${tail(outcome.stderr || outcome.stdout, 3)}`);
}

export async function ghFileAt(config, path, ref) {
  return gh(config, ["api", `repos/{owner}/{repo}/contents/${path}?ref=${ref}`, "-H", "Accept: application/vnd.github.raw"]);
}

export async function defaultBranchOf(config) {
  const out = await quietGitRemote(config.repo, "ls-remote", "--symref", "origin", "HEAD");
  return out?.match(/^ref:\s*refs\/heads\/(\S+)/m)?.[1];
}

export function levelBase(config, defaultBranch, since) {
  const target = `origin/${defaultBranch}`;
  const targetTree = quietGit(config.repo, "rev-parse", `${target}^{tree}`);
  const mergedTree = quietGit(config.repo, "merge-tree", "--write-tree", config.base, target);
  if (mergedTree !== undefined && mergedTree.split("\n")[0] === targetTree) {
    git(config.repo, "reset", "--hard", target);
    return { sha: git(config.repo, "rev-parse", config.base) };
  }
  if (since !== undefined) {
    try {
      git(config.repo, "rebase", "--rebase-merges", "--onto", target, since, config.base);
      return { sha: git(config.repo, "rev-parse", config.base) };
    } catch {
      quietGit(config.repo, "rebase", "--abort");
    }
  }
  try {
    mergeKeepingLog(config.repo, ["-q", "--no-edit", target]);
    return { sha: git(config.repo, "rev-parse", config.base) };
  } catch {
    const conflicts = (quietGit(config.repo, "diff", "--name-only", "--diff-filter=U") ?? "").split("\n").filter(Boolean).slice(0, 10);
    quietGit(config.repo, "merge", "--abort");
    return { conflicts };
  }
}
