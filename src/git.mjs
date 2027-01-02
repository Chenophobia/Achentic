import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { removeAll } from "./files.mjs";
import { run, tail } from "./run.mjs";

const SAFE = ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", "-c", "safe.bareRepository=all"];
const LIMIT_MS = 120_000;
const RETRY_MS = 10 * 60_000;
const OFFLINE = /could not resolve (?:host|proxy|hostname)|failed to connect|connection (?:refused|(?:was )?reset|timed out|closed by)|network is unreachable|no route to host|empty reply from server|(?:operation|request) timed out|remote end hung up unexpectedly|(?:returned error:|HTTP(?:\/\d(?:\.\d)?)?\s+)\s*5\d\d\b|\bcurl (?:5|6|7|18|28|52|55|56)\b/i;
const REFUSED = /\[(?:remote )?rejected\]|permission denied|access denied|authentication failed|authorization failed|(?:returned error:|HTTP\s+)\s*40[13]\b/i;

async function gitRun(cwd, args, { timeoutMs = LIMIT_MS, signal, input } = {}) {
  signal?.throwIfAborted();
  const outcome = await run("git", [...SAFE, ...args], { cwd, timeoutMs, signal, input, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" } });
  signal?.throwIfAborted();
  if (outcome.code === 0 && !outcome.timedOut) return outcome.stdout.trimEnd();
  const detail = `${outcome.stderr}\n${outcome.stdout}`;
  const error = new Error(`git ${args.slice(0, 3).join(" ")} ${outcome.timedOut ? "took too long" : "failed"}: ${tail(outcome.stderr || outcome.stdout, 5)}`);
  error.transient = !REFUSED.test(detail) && (outcome.timedOut || OFFLINE.test(detail));
  throw error;
}

export const git = (cwd, ...args) => gitRun(cwd, args);
export const gitInput = (cwd, input, ...args) => gitRun(cwd, args, { input });

export async function gitRemote(cwd, args, signal) {
  const deadline = performance.now() + RETRY_MS;
  for (let pause = 1_000; ; pause = Math.min(pause * 2, 60_000)) {
    try {
      const timeoutMs = Math.max(1, Math.min(LIMIT_MS, deadline - performance.now()));
      return await gitRun(cwd, args, { timeoutMs, signal });
    } catch (error) {
      const remaining = deadline - performance.now();
      if (!error.transient || remaining <= pause) throw error;
      await delay(pause, undefined, { signal });
    }
  }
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

export function fetched(clone, signal) {
  const args = ["fetch", "-q", "--prune", "--tags", "--force", "origin", "+refs/heads/*:refs/remotes/origin/*", "+refs/tags/*:refs/remotes/origin-tags/*"];
  const next = (turns.get(clone) ?? Promise.resolve()).catch(() => {}).then(() => signal ? gitRemote(clone, args, signal) : git(clone, ...args));
  turns.set(clone, next);
  return next;
}

export const commitAt = (clone, ref) => quiet(clone, "rev-parse", "--verify", "-q", `${ref}^{commit}`);

export async function dropTree(clone, tree) {
  await quiet(clone, "worktree", "remove", "--force", tree);
  removeAll(tree);
  await quiet(clone, "worktree", "prune");
}
