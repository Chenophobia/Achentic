import { defaultBranchOf, gh } from "./gh.mjs";
import { checkedOut, contains, git, gitRemote, lines, quietGit } from "./proc.mjs";
import { githubOrigin } from "./versions.mjs";

const PULLS = ["pr", "list", "--state", "all", "--limit", "200", "--json", "number,headRefName,headRefOid,baseRefName,state,isCrossRepository"];

const holds = (repo, ref, sha) => ref !== undefined && (ref === sha || contains(repo, sha, ref));

export function refuseDeletesFromCopies(repo) {
  if (quietGit(repo, "rev-parse", "--is-bare-repository") !== "false") return;
  for (const name of ["receive.denyDeletes", "receive.denyNonFastForwards"]) {
    if (quietGit(repo, "config", "--local", "--get", name) === undefined) git(repo, "config", "--local", name, "true");
  }
}

export function ownerOf(name) {
  return name.match(/^(?:agent|kept)\/(.+)$/)?.[1] ?? name.match(/^stale\/(.+)-\d+$/)?.[1];
}

export function localBranches(config) {
  return lines(git(config.repo, "for-each-ref", "--format=%(refname:short)%09%(objectname)%09%(committerdate:unix)%09%(worktreepath)", "refs/heads"))
    .map((line) => line.split("\t"))
    .map(([name, sha, at, tree]) => ({ name, sha, at: Number(at) * 1000, tree }))
    .filter((branch) => branch.name !== config.base);
}

async function remoteBranches(config, fail) {
  if (quietGit(config.repo, "config", "--get", "remote.origin.url") === undefined) return [];
  try {
    return lines(await gitRemote(config.repo, "ls-remote", "--heads", "origin"))
      .map((line) => line.split("\t"))
      .map(([sha, ref]) => ({ name: ref.replace("refs/heads/", ""), sha, remote: true }))
      .filter((branch) => branch.name !== config.base);
  } catch (error) {
    fail("branches on GitHub", error);
    return [];
  }
}

async function pullRequests(config, fail) {
  try {
    return JSON.parse(await gh(config, PULLS));
  } catch (error) {
    fail("pull requests on GitHub", error);
    return [];
  }
}

async function fetchHead(config, { number, headRefOid }, fail) {
  if (quietGit(config.repo, "cat-file", "-e", `${headRefOid}^{commit}`) !== undefined) return;
  try {
    await gitRemote(config.repo, "fetch", "-q", "--no-tags", "origin", `refs/pull/${number}/head`);
  } catch (error) {
    fail(`pull request #${number}`, error);
  }
}

async function tookBy(config, pulls, { name, sha }, fail) {
  const merged = pulls.filter((pull) => pull.state === "MERGED" && !pull.isCrossRepository && pull.headRefName === name);
  if (merged.length === 0 || pulls.some((pull) => pull.baseRefName === name || (pull.state === "OPEN" && pull.headRefName === name))) return undefined;
  for (const pull of merged) await fetchHead(config, pull, fail);
  return merged.some((pull) => holds(config.repo, pull.headRefOid, sha));
}

const label = (branch) => `${branch.remote ? "branch on GitHub" : "branch"} ${branch.name}`;

function item(config, { name, sha, remote }) {
  if (remote) return { kind: "branch on GitHub", name, sha, remove: () => gitRemote(config.repo, "push", "-q", `--force-with-lease=refs/heads/${name}:${sha}`, "origin", `:refs/heads/${name}`) };
  return {
    kind: "branch",
    name,
    sha,
    remove() {
      if (checkedOut(config.repo, name)) return false;
      git(config.repo, "update-ref", "-d", `refs/heads/${name}`, sha);
      return true;
    },
  };
}

export async function branchItems(config, state, { merged, cancelled, known, freed }, fail) {
  const local = localBranches(config);
  const open = new Set(local.filter((branch) => branch.tree && !freed(branch.tree)).map((branch) => branch.name));
  const all = [...local.filter((branch) => !open.has(branch.name)), ...(await remoteBranches(config, fail))];
  const going = [];
  const unproven = [];
  const others = [];
  const unmerged = [];
  for (const branch of all) {
    const id = ownerOf(branch.name);
    const own = branch.name === `agent/${id}`;
    const proven = () => [config.base, `origin/${config.base}`, state.tickets[id]?.mergedHead].some((ref) => holds(config.repo, ref, branch.sha));
    if (!known.has(id)) others.push(branch);
    else if (cancelled.has(id)) going.push(branch);
    else if (merged.has(id) && own) (proven() ? going : unproven).push(branch);
    else if (merged.has(id) && !branch.remote) going.push(branch);
    else if (branch.remote) unmerged.push(branch);
  }
  const onGitHub = config.merge === "pr" || githubOrigin(config.repo) !== undefined;
  const main = onGitHub && others.length > 0 ? await defaultBranchOf(config) : undefined;
  const candidates = main === undefined ? [] : others.filter((branch) => branch.name !== main);
  const pulls = onGitHub && candidates.length + unproven.length > 0 ? await pullRequests(config, fail) : [];
  const held = [];
  for (const branch of [...unproven, ...candidates]) {
    const took = await tookBy(config, pulls, branch, fail);
    if (took) {
      if (!open.has(branch.name)) going.push(branch);
    } else if (took === false || unproven.includes(branch)) held.push(branch);
    else if (branch.remote) unmerged.push(branch);
  }
  return { items: going.map((branch) => item(config, branch)), held: held.map(label), unmerged: unmerged.map(label) };
}
