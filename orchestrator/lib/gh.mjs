import { git, run, tail } from "./proc.mjs";

const GH_TIMEOUT_MS = 60_000;

export function quietGit(repo, ...args) {
  try {
    return git(repo, ...args);
  } catch {
    return undefined;
  }
}

export async function gh(config, args) {
  const outcome = await run(config.ghBin ?? "gh", args, { cwd: config.repo, timeoutMs: GH_TIMEOUT_MS });
  if (outcome.code === 0 && !outcome.timedOut) return outcome.stdout;
  throw new Error(`gh ${args.join(" ")} ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}: ${tail(outcome.stderr || outcome.stdout, 3)}`);
}

export function defaultBranchOf(config) {
  const out = quietGit(config.repo, "ls-remote", "--symref", "origin", "HEAD");
  return out?.match(/^ref:\s*refs\/heads\/(\S+)/m)?.[1];
}

export function levelBase(config, defaultBranch, since) {
  try {
    if (since === undefined) git(config.repo, "reset", "--hard", `origin/${defaultBranch}`);
    else git(config.repo, "rebase", "--rebase-merges", "--onto", `origin/${defaultBranch}`, since, config.base);
    return git(config.repo, "rev-parse", config.base);
  } catch {
    quietGit(config.repo, "rebase", "--abort");
    return undefined;
  }
}
