import { isUtf8 } from "node:buffer";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { withoutComputerPaths } from "../page/paths.mjs";
import { removeAll } from "./files.mjs";
import { githubAccount } from "./github.mjs";
import { run, tail } from "./run.mjs";
import { hideAddresses } from "./security/keys.mjs";

const SAFE = ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", "-c", "safe.bareRepository=all"];
const LIMIT_MS = 120_000;
const RETRY_MS = 10 * 60_000;
const OFFLINE = /could not resolve (?:host|proxy|hostname)|failed to connect|connection (?:refused|(?:was )?reset|timed out|closed by)|network is unreachable|no route to host|empty reply from server|(?:operation|request) timed out|remote end hung up unexpectedly|(?:returned error:|HTTP(?:\/\d(?:\.\d)?)?\s+)\s*5\d\d\b|\bcurl (?:5|6|7|18|28|52|55|56)\b/i;
const REFUSED = /\[(?:remote )?rejected\]|permission denied|access denied|authentication failed|authorization failed|(?:returned error:|HTTP\s+)\s*40[13]\b/i;

async function gitRun(cwd, args, { timeoutMs = LIMIT_MS, signal, input, env } = {}) {
  signal?.throwIfAborted();
  const outcome = await run("git", [...SAFE, ...args], { cwd, timeoutMs, signal, input, env: { ...process.env, ...env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" } });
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

export const gitIdentity = ({ name, email }) => ({ GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email });
export const gitAs = (cwd, account, ...args) => gitRun(cwd, args, { env: gitIdentity(account) });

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
  return { clone, account: undefined };
}

export async function cloneOf(home, project, readAccount = githubAccount) {
  const key = folderOf(home, project);
  if (!cloning.has(key)) cloning.set(key, makeClone(home, project).catch((error) => {
    cloning.delete(key);
    throw error;
  }));
  const state = await cloning.get(key);
  const { clone } = state;
  const account = await readAccount();
  if (account) await inTurn(clone, async () => {
    if (state.account?.email === account.email && state.account.name === account.name) return;
    try {
      await git(clone, "config", "--local", "--replace-all", "user.name", account.name);
      await git(clone, "config", "--local", "--replace-all", "user.email", account.email);
      state.account = account;
    } catch {
      throw new Error("The clone could not be set to use the private GitHub address.");
    }
  });
  return clone;
}

const turns = new Map();

function inTurn(clone, action) {
  const next = (turns.get(clone) ?? Promise.resolve()).catch(() => {}).then(action);
  turns.set(clone, next);
  return next;
}

export function fetched(clone, signal) {
  const args = ["fetch", "-q", "--prune", "--tags", "--force", "origin", "+refs/heads/*:refs/remotes/origin/*", "+refs/tags/*:refs/remotes/origin-tags/*"];
  return inTurn(clone, () => signal ? gitRemote(clone, args, signal) : git(clone, ...args));
}

function commitData(cwd, args, input) {
  return execFileSync("git", [...SAFE, ...args], { cwd, input, env: { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" }, timeout: LIMIT_MS, maxBuffer: 64 * 1024 * 1024, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
}

export function remoteHistory(tree) {
  const refs = commitData(tree, ["for-each-ref", "--format=%(symref)%00%(objectname)", "refs/remotes/origin/", "refs/remotes/origin-tags/"]);
  return refs.toString().split(/\r?\n/).filter((ref) => ref.startsWith("\0")).map((ref) => `^${ref.slice(1)}\n`).join("");
}

export function outgoingCommits(tree, head, remote) {
  const fields = commitData(tree, ["log", "-z", "--reverse", "--topo-order", "--no-show-signature", "--no-notes", "--no-patch", "--format=%H%x00%P%x00%ae%x00%ce%x00%B", head, "--stdin"], remote).toString().split("\0");
  const commits = [];
  for (let at = 0; at < fields.length - 1; at += 5) commits.push(fields.slice(at, at + 5));
  return commits;
}

export async function privateHead(tree, tip, account, { commits, published, remote, addresses }) {
  const changed = new Map();
  const onGitHub = new Set();
  const safeMessage = (message) => withoutComputerPaths(hideAddresses(message, addresses));
  const privateCommit = ([, , author, committer, message]) => author === account.email && committer === account.email && safeMessage(message) === message;
  let head;
  try {
    for (const commit of commits) {
      const [sha, parents] = commit;
      const changedParent = parents.split(" ").some((parent) => changed.has(parent));
      if (privateCommit(commit) && !changedParent) continue;
      if (await published(sha)) {
        if (changedParent) throw new Error();
        onGitHub.add(sha);
        continue;
      }
      const original = commitData(tree, ["cat-file", "commit", sha]);
      const end = original.indexOf("\n\n");
      if (end === -1) throw new Error();
      const headers = original.subarray(0, end).toString("latin1").split(/\n(?=[^ ])/)
        .filter((header) => !/^gpgsig(?:-sha256)? /.test(header) && !changed.has(/^mergetag object (\w+)/.exec(header)?.[1]))
        .map((header) => header
          .replace(/^parent (\w+)$/, (line, parent) => changed.has(parent) ? `parent ${changed.get(parent)}` : line)
          .replace(/^((?:author|committer) [^\n]*<)[^<>\n]*(> [^\n]*)$/, (_, before, after) => before + account.email + after))
        .join("\n");
      const body = original.subarray(end + 2);
      const encoding = isUtf8(body) ? "utf8" : "latin1";
      const message = safeMessage(body.toString(encoding)) || "Save the current ticket work\n";
      const corrected = Buffer.concat([Buffer.from(headers + "\n\n", "latin1"), Buffer.from(message, encoding)]);
      changed.set(sha, commitData(tree, ["hash-object", "-t", "commit", "-w", "--stdin"], corrected).toString().trim());
    }
    head = changed.get(tip) ?? tip;
    if (head !== tip && outgoingCommits(tree, head, remote).some((commit) => !onGitHub.has(commit[0]) && !privateCommit(commit))) throw new Error();
    if (head !== tip) await gitAs(tree, account, "update-ref", "HEAD", head, tip);
  } catch {
    throw new Error("Nothing was sent to GitHub because the private commit addresses could not be set.");
  }
  return head;
}

export const commitAt = (clone, ref) => quiet(clone, "rev-parse", "--verify", "-q", `${ref}^{commit}`);

export async function dropTree(clone, tree) {
  await quiet(clone, "worktree", "remove", "--force", tree);
  removeAll(tree);
  await quiet(clone, "worktree", "prune");
}
