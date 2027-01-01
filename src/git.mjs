import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { removeAll } from "./files.mjs";
import { run, tail } from "./run.mjs";

const SAFE = ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", "-c", "safe.bareRepository=all"];
const LIMIT_MS = 120_000;

export async function git(cwd, ...args) {
  const outcome = await run("git", [...SAFE, ...args], { cwd, timeoutMs: LIMIT_MS, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" } });
  if (outcome.code === 0 && !outcome.timedOut) return outcome.stdout.trimEnd();
  throw new Error(`git ${args.slice(0, 3).join(" ")} ${outcome.timedOut ? "took too long" : "failed"}: ${tail(outcome.stderr || outcome.stdout, 5)}`);
}

export const quiet = (cwd, ...args) => git(cwd, ...args).catch(() => undefined);

export const folderOf = (home, project) => join(home, "work", project.id);

const cloning = new Map();

async function makeClone(home, project) {
  const clone = join(folderOf(home, project), "clone");
  if (!existsSync(join(clone, "HEAD"))) {
    removeAll(clone);
    mkdirSync(dirname(clone), { recursive: true });
    await git(dirname(clone), "clone", "-q", "--bare", project.url ?? `https://github.com/${project.repo}.git`, clone);
  }
  await git(clone, "config", "remote.origin.fetch", "+refs/heads/*:refs/remotes/origin/*");
  await git(clone, "config", "core.autocrlf", "false");
  if ((await quiet(clone, "config", "user.email")) === undefined) {
    await git(clone, "config", "user.name", "Achentic");
    await git(clone, "config", "user.email", "achentic@users.noreply.github.com");
  }
  return clone;
}

export async function cloneOf(home, project) {
  const key = folderOf(home, project);
  if (!cloning.has(key)) cloning.set(key, makeClone(home, project));
  try {
    return await cloning.get(key);
  } catch (error) {
    cloning.delete(key);
    throw error;
  }
}

const turns = new Map();

export function fetched(clone) {
  const next = (turns.get(clone) ?? Promise.resolve()).catch(() => {}).then(() => git(clone, "fetch", "-q", "--prune", "--tags", "--force", "origin"));
  turns.set(clone, next);
  return next;
}

export const commitAt = (clone, ref) => quiet(clone, "rev-parse", "--verify", "-q", `${ref}^{commit}`);

export async function dropTree(clone, tree) {
  await quiet(clone, "worktree", "remove", "--force", tree);
  removeAll(tree);
  await quiet(clone, "worktree", "prune");
}
