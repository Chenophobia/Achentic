import { run, tail } from "./run.mjs";
import { hideAddresses } from "./security/keys.mjs";

const BAD = new Set(["failure", "timed_out", "cancelled", "startup_failure", "action_required", "stale"]);
const KEPT_MS = 10 * 60_000;
const ASK_MS = 60_000;
const LOG_LINES = 60;

async function gh(path, { method = "GET", fields, raw = false } = {}) {
  const input = fields && JSON.stringify(fields);
  const outcome = await run("gh", ["api", "-X", method, path, ...(fields ? ["--input", "-"] : [])], { input, timeoutMs: ASK_MS });
  if (outcome.code === 0) return raw ? outcome.stdout : outcome.stdout.trim() && JSON.parse(outcome.stdout);
  const status = Number(/HTTP (\d{3})/.exec(outcome.stderr)?.[1]) || undefined;
  throw Object.assign(new Error(`GitHub: ${method} ${path}: ${tail(outcome.stderr, 3) || "no answer"}`), { status });
}

export async function githubAccount() {
  const { id, login, name } = (await gh("user").catch(() => undefined)) ?? {};
  if (!Number.isSafeInteger(id) || id < 1 || typeof login !== "string" || !/^[a-z\d_-]+$/i.test(login)) return;
  return { name: typeof name === "string" && name.trim() && !/[<>\r\n\0]/.test(name) ? name.trim() : login, email: `${id}+${login}@users.noreply.github.com` };
}

export async function githubHasCommit({ repo }, sha) {
  try {
    const commit = await gh(`repos/${repo}/git/commits/${sha}`);
    if (commit?.sha !== sha) throw new Error("GitHub did not confirm the commit.");
    return true;
  } catch (error) {
    if (error.status === 404) return false;
    throw error;
  }
}

export function wrongLines(log) {
  const lines = log.split("\n").map((line) => line.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /, "").replace(/\x1b\[[0-9;]*m/g, ""));
  const at = lines.findIndex((line) => line.startsWith("##[error]"));
  return (at === -1 ? lines.slice(-LOG_LINES) : lines.slice(Math.max(0, at - LOG_LINES), at + 1)).filter((line) => line.trim() && !line.startsWith("##[group]")).join("\n");
}

export function createGithub(api = gh) {
  const required = new Map();

  async function needed({ repo, base }) {
    const known = required.get(repo);
    if (known && Date.now() - known.at < KEPT_MS) return known.names;
    let rules;
    try {
      rules = await api(`repos/${repo}/rules/branches/${base}?per_page=100`);
    } catch (error) {
      if (error?.status !== 403 || !/(?:^|: )Upgrade to GitHub Pro or make this repository public to enable this feature\.?(?: \(HTTP 403\))?$/.test(error.message)) throw error;
      rules = [];
    }
    const names = rules.filter((rule) => rule.type === "required_status_checks").flatMap((rule) => rule.parameters.required_status_checks.map((one) => one.context));
    required.set(repo, { at: Date.now(), names });
    return names;
  }

  async function open({ repo, base }, { branch, title, body }) {
    const owner = repo.split("/")[0];
    const [there] = await api(`repos/${repo}/pulls?state=open&head=${owner}:${encodeURIComponent(branch)}`);
    return (there ?? (await api(`repos/${repo}/pulls`, { method: "POST", fields: { title, body, head: branch, base } }))).number;
  }

  async function state({ repo }, pull) {
    const one = await api(`repos/${repo}/pulls/${pull}`);
    return { merged: one.merged === true, closed: one.state === "closed" && !one.merged, head: one.head.sha, commit: one.merge_commit_sha, clash: ["dirty", "behind"].includes(one.mergeable_state), mergeable: ["clean", "unstable", "has_hooks"].includes(one.mergeable_state) };
  }

  async function tests(project, sha, { logs = true } = {}) {
    const { repo } = project;
    const names = await needed(project);
    const { check_runs: runs } = await api(`repos/${repo}/commits/${sha}/check-runs?per_page=100`);
    const ended = runs.filter((one) => one.status === "completed");
    const bad = ended.filter((one) => BAD.has(one.conclusion));
    const count = { done: ended.length, total: runs.length };
    if (bad.length > 0) {
      if (!logs) return { state: "red", ...count };
      const failed = await Promise.all(bad.slice(0, 3).map(async (one) => {
        const log = one.app?.slug === "github-actions"
          ? wrongLines(await api(`repos/${repo}/actions/jobs/${one.id}/logs`, { raw: true }).catch((error) => error.message))
          : (one.output?.summary ?? one.conclusion);
        return { name: hideAddresses(one.name), log: hideAddresses(log) };
      }));
      return { state: "red", failed, ...count };
    }
    const wanted = names.length > 0 ? names : runs.map((one) => one.name);
    const green = wanted.length > 0 && ended.length === runs.length && wanted.every((name) => ended.some((one) => one.name === name));
    return { state: green ? "green" : "waiting", none: runs.length === 0, ...count };
  }

  async function progress(project, sha) {
    const { state, done, total } = await tests(project, sha, { logs: false });
    return { state, done, total };
  }

  async function merge({ repo }, pull, sha, title) {
    try {
      return (await api(`repos/${repo}/pulls/${pull}/merge`, { method: "PUT", fields: { sha, merge_method: "squash", commit_title: title } })).sha;
    } catch (error) {
      if ([405, 409].includes(error.status)) return undefined;
      throw error;
    }
  }

  async function dropBranch({ repo }, branch) {
    await api(`repos/${repo}/git/refs/heads/${branch}`, { method: "DELETE" }).catch((error) => {
      if (error.status !== 422 && error.status !== 404) throw error;
    });
  }

  async function asked({ repo }) {
    const refs = await api(`repos/${repo}/git/matching-refs/heads/request/`);
    return Promise.all(refs.map(async ({ ref, object }) => ({ branch: ref.replace("refs/heads/", ""), sha: object.sha, text: (await api(`repos/${repo}/git/commits/${object.sha}`)).message })));
  }

  const close = ({ repo }, pull) => api(`repos/${repo}/pulls/${pull}`, { method: "PATCH", fields: { state: "closed" } });
  const publish = ({ repo }, { tag, commit, name, notes }) => api(`repos/${repo}/releases`, { method: "POST", fields: { tag_name: tag, target_commitish: commit, name, body: notes, prerelease: true } });
  const settle = async ({ repo }, tag, fields) => {
    const { id } = await api(`repos/${repo}/releases/tags/${tag}`);
    await api(`repos/${repo}/releases/${id}`, { method: "PATCH", fields });
  };

  return { open, state, tests, progress, merge, dropBranch, asked, close, publish, settle };
}
