import { setTimeout as delay } from "node:timers/promises";
import { withoutComputerPaths } from "../page/paths.mjs";
import { run, tail } from "./run.mjs";

const BAD = new Set(["failure", "timed_out", "cancelled", "startup_failure", "action_required", "stale"]);
const PASS = new Set(["success", "neutral", "skipped"]);
const KEPT_MS = 10 * 60_000;
const ASK_MS = 60_000;
const LOG_LINES = 60;
const TEXT_FIELDS = new Set(["title", "body", "commit_title", "commit_message", "name"]);
export const GITHUB_RETRY_MS = 10 * 60_000;

const publicFields = (fields) => Object.fromEntries(Object.entries(fields)
  .map(([key, value]) => [key, TEXT_FIELDS.has(key) ? withoutComputerPaths(value) : value]));

function limitDelay(status, headers) {
  if (status !== 429 && status !== 403) return undefined;
  const after = /^retry-after:[ \t]*(.+)$/im.exec(headers)?.[1].trim();
  if (after) return /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now();
  if (!/^x-ratelimit-remaining:[ \t]*0\s*$/im.test(headers)) return undefined;
  const reset = /^x-ratelimit-reset:[ \t]*(\d+)\s*$/im.exec(headers)?.[1];
  return Number(reset) * 1000 - Date.now();
}

async function gh(path, { method = "GET", fields, raw = false, emptyStatus, timeoutMs }, command) {
  const input = fields && JSON.stringify(fields);
  const outcome = await command("gh", ["api", "-X", method, path, "--include", ...(fields ? ["--input", "-"] : [])], { input, timeoutMs });
  const response = /^HTTP\/\S+ (\d{3})[^\n]*\n((?:[^\r\n]+\r?\n)*)\r?\n/.exec(outcome.stdout);
  const status = Number(response?.[1] ?? /HTTP (\d{3})\b/.exec(outcome.stderr)?.[1]) || undefined;
  const body = outcome.stdout.slice(response?.[0].length ?? 0);
  const httpError = status >= 300;
  let detail = tail(outcome.stderr, 3);
  if (!httpError && !outcome.timedOut && outcome.code === 0) {
    if ((method === "DELETE" && status === 204) || (status === emptyStatus && emptyStatus && !body.trim())) return;
    if (raw && body.trim()) return body;
    if (!raw && body.trim()) {
      try {
        const json = JSON.parse(body);
        if (json && typeof json === "object") return json;
      } catch (error) {
        detail = error.message;
      }
    }
    detail ||= body.trim() ? "invalid answer" : "empty answer";
  }
  const retryAfter = limitDelay(status, response?.[2] ?? "");
  const noStatus = status === undefined && outcome.code !== 4 && outcome.spawnError !== "ENOENT";
  const transient = noStatus || (status >= 500 && status < 600) || Number.isFinite(retryAfter) || (!httpError && outcome.code === 0 && !outcome.timedOut);
  throw Object.assign(new Error(`GitHub: ${method} ${path}: ${detail || (status ? `HTTP ${status}` : "no answer")}`), { status, transient, retryAfter });
}

const logLines = (log) => log.split(/\r?\n/).map((line) => line.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /, "").replace(/\x1b\[[0-9;]*m/g, ""));
const tapFailure = /^(\s*)not ok \d+ - (.+?)\s*$/;

export function wrongLines(log) {
  const lines = logLines(log);
  const at = lines.findIndex((line) => line.startsWith("##[error]"));
  const end = at === -1 ? lines.length : at + 1;
  const failures = new Map();
  for (let i = 0, blocks = 0; i < lines.length && blocks < 3; i++) {
    const failed = tapFailure.exec(lines[i]);
    if (!failed) continue;
    blocks++;
    failures.set(i, lines[i].slice(0, 300));
    const indent = failed[1].length;
    for (let j = i + 1; j < Math.min(lines.length, i + 24); j++) {
      const line = lines[j];
      if (line.trim() && line.search(/\S/) <= indent) break;
      failures.set(j, line.slice(0, 300));
      if (line.trim() === "...") break;
    }
  }
  const start = Math.max(0, end - LOG_LINES - Number(at !== -1));
  const ending = lines.slice(start, end).filter((line, i) => line.trim() && !line.startsWith("##[group]") && !failures.has(start + i));
  return [...failures.values(), ...ending].join("\n");
}

export function createGithub(api, command = run) {
  api ??= (path, options) => gh(path, options, command);
  const required = new Map();

  async function request(path, { mayWrite, retry = true, ...options } = {}, check, checkFirst = false) {
    if (options.fields) options.fields = publicFields(options.fields);
    const deadline = performance.now() + GITHUB_RETRY_MS;
    const ask = async (route, { valid, ...settings } = {}) => {
      const timeoutMs = Math.min(ASK_MS, deadline - performance.now());
      if (timeoutMs <= 0) throw new Error(`GitHub: ${route}: ran out of time`);
      const result = await api(route, { ...settings, timeoutMs });
      if (valid && !valid(result)) throw Object.assign(new Error(`GitHub: ${route}: invalid answer`), { transient: true });
      return result;
    };
    for (let pause = 1_000; ; pause = Math.min(pause * 2, ASK_MS)) {
      try {
        if (checkFirst) {
          const found = await check(ask);
          if (found !== undefined) return found;
        }
        if (mayWrite && !mayWrite()) return;
        return await ask(path, options);
      } catch (error) {
        const wait = Math.max(pause, error.retryAfter || 0);
        if (!retry || !error.transient || deadline - performance.now() <= wait) throw error;
        checkFirst = Boolean(check);
        await delay(wait);
      }
    }
  }

  const missing = (error) => {
    if (error.status !== 404) throw error;
  };

  async function account() {
    const { id, login, name } = (await request("user").catch(() => undefined)) ?? {};
    if (!Number.isSafeInteger(id) || id < 1 || typeof login !== "string" || !/^[a-z\d_-]+$/i.test(login)) return;
    return { name: typeof name === "string" && name.trim() && !/[<>\r\n\0]/.test(name) ? name.trim() : login, email: `${id}+${login}@users.noreply.github.com` };
  }

  async function hasCommit({ repo }, sha) {
    try {
      const commit = await request(`repos/${repo}/git/commits/${sha}`);
      if (commit?.sha !== sha) throw new Error("GitHub did not confirm the commit.");
      return true;
    } catch (error) {
      if (error.status === 404) return false;
      throw error;
    }
  }

  async function needed({ repo, base }) {
    const known = required.get(repo);
    if (known && Date.now() - known.at < KEPT_MS) return known.names;
    let rules;
    try {
      rules = await request(`repos/${repo}/rules/branches/${base}?per_page=100`);
    } catch (error) {
      if (error?.status !== 403 || !/(?:^|: )Upgrade to GitHub Pro or make this repository public to enable this feature\.?(?: \(HTTP 403\))?$/.test(error.message)) throw error;
      rules = [];
    }
    const names = rules.filter((rule) => rule.type === "required_status_checks").flatMap((rule) => rule.parameters.required_status_checks.map((one) => one.context));
    required.set(repo, { at: Date.now(), names });
    return names;
  }

  async function open({ repo, base }, { branch, title, body }, mayWrite) {
    const owner = repo.split("/")[0];
    const path = `repos/${repo}/pulls`;
    const valid = (one) => Number.isInteger(one?.number);
    const find = async (ask) => (await ask(`${path}?state=open&head=${owner}:${encodeURIComponent(branch)}`, { valid: (pulls) => Array.isArray(pulls) && (pulls.length === 0 || valid(pulls[0])) }))[0];
    return (await request(path, { method: "POST", fields: { title, body, head: branch, base }, valid, mayWrite }, find, true))?.number;
  }

  async function state({ repo }, pull) {
    const one = await request(`repos/${repo}/pulls/${pull}`);
    return { merged: one.merged === true, closed: one.state === "closed" && !one.merged, head: one.head.sha, commit: one.merge_commit_sha, clash: ["dirty", "behind"].includes(one.mergeable_state), mergeable: ["clean", "unstable", "has_hooks"].includes(one.mergeable_state) };
  }

  async function testFailure(repo, job, listNames = false) {
    const { name } = job;
    if (job.app?.slug !== "github-actions") return { name, log: job.output?.summary ?? job.conclusion };
    const raw = await request(`repos/${repo}/actions/jobs/${job.id}/logs`, { raw: true }).catch((error) => error.message);
    const failure = { name, log: wrongLines(raw) };
    if (!listNames) return failure;
    const lines = logLines(raw);
    const names = lines.flatMap((line) => tapFailure.exec(line)?.[2] ?? []);
    if (!names.length && lines.some((line) => /^\s*✖ .+? \([\d.]+ms\)\s*$/u.test(line)
      || /^\s*FAIL\s+(?:.+\.(?:test|spec)\.[cm]?[jt]sx?|(?:.*[/\\])?__tests__[/\\].+\.[cm]?[jt]sx?)(?:\s+\([\d.]+\s*s\))?\s*$/u.test(line)
      || /^\s*FAILED\s+.+?\.py::.+\s*$/u.test(line))) {
      names.push(`${name}\n${failure.log}`);
    }
    const summary = name === "All checks passed"
      && lines.some((line) => /^(?:##\[group\])?Run test "\$RESULT" = success$/.test(line))
      && lines.some((line) => /^\s*RESULT: failure\s*$/.test(line));
    return { ...failure, names, summary };
  }

  async function failedWorkflows(repo, sha, bad) {
    const suites = [...new Set(bad.map((one) => one.check_suite.id))];
    const matches = await Promise.all(suites.map(async (id) => {
      const answer = await request(`repos/${repo}/actions/runs?check_suite_id=${id}`).catch(() => undefined);
      return answer?.workflow_runs?.find((one) => one.check_suite_id === id && one.head_sha === sha);
    }));
    if (matches.some((one) => !Number.isSafeInteger(one?.id) || !Number.isSafeInteger(one.run_attempt))) return;
    if (matches.some((one) => one.status !== "completed")) return [];
    if (matches.every((one) => one.conclusion === "failure")) {
      return matches.map(({ id, run_attempt, check_suite_id }) => ({
        id, attempt: run_attempt, checks: bad.filter((one) => one.check_suite.id === check_suite_id).map((one) => one.id),
      }));
    }
  }

  async function rerunFailed({ repo }, id, mayWrite) {
    try {
      if (!mayWrite()) return false;
      await request(`repos/${repo}/actions/runs/${id}/rerun-failed-jobs`, { method: "POST", emptyStatus: 201, retry: false, mayWrite });
      return true;
    } catch (error) {
      return error.transient === true && (error.status === undefined || error.status >= 500);
    }
  }

  async function tests(project, sha, { logs = true, mayRerun = false, rerun } = {}) {
    const { repo } = project;
    const names = await needed(project);
    const workflow = `repos/${repo}/actions/runs`;
    const attempts = await Promise.all((rerun?.runs ?? []).map(async ({ id, attempt }) => {
      const path = `${workflow}/${id}`;
      const latest = await request(path);
      if (latest.head_sha !== sha || latest.run_attempt <= attempt) return;
      return latest.run_attempt === attempt + 1 ? latest : request(`${path}/attempts/${attempt + 1}`);
    }));
    const stillStarting = attempts.includes(undefined) && Date.now() < rerun.until;
    if (stillStarting || attempts.some((one) => one && one.status !== "completed")) return { state: "rerunning" };
    const failedRuns = attempts.filter((one) => one && one.conclusion !== "success");
    if (failedRuns.length > 0) {
      const failed = (await Promise.all(failedRuns.map(async (run) => {
        const { jobs = [] } = await request(`${workflow}/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`).catch(() => ({}));
        const bad = jobs.filter((job) => BAD.has(job.conclusion));
        if (!bad.length) return [{ name: run.name, log: run.conclusion }];
        return Promise.all(bad.slice(0, 3).map((job) => testFailure(repo, { ...job, app: { slug: "github-actions" } })));
      }))).flat();
      return { state: "red", failed };
    }
    const { check_runs: runs } = await request(`repos/${repo}/commits/${sha}/check-runs?per_page=100`);
    const ended = runs.filter((one) => one.status === "completed");
    const stale = new Set(attempts.flatMap((run, i) => run?.conclusion === "success" ? rerun.runs[i].checks : []));
    const bad = ended.filter((one) => BAD.has(one.conclusion) && !stale.has(one.id));
    const count = { done: ended.length, total: runs.length };
    const wanted = names.length > 0 ? names : runs.map((one) => one.name);
    if (bad.length > 0) {
      if (!logs) return { state: "red", ...count };
      const eligible = mayRerun && bad.every((one) => one.conclusion === "failure" && one.app?.slug === "github-actions" && Number.isSafeInteger(one.check_suite?.id))
        && wanted.every((name) => runs.some((one) => one.name === name));
      const failures = await Promise.all((eligible ? bad : bad.slice(0, 3)).map((one) => testFailure(repo, one, eligible)));
      const testSuites = new Set(bad.filter((_, i) => failures[i]?.names?.length).map((one) => one.check_suite.id));
      let retryRuns;
      if (eligible && failures.every((failure, i) => (failure.names.length || failure.summary) && testSuites.has(bad[i].check_suite.id))) {
        if (ended.length < runs.length) return { state: "waiting", ...count };
        retryRuns = await failedWorkflows(repo, sha, bad);
        if (retryRuns?.length === 0) return { state: "waiting", ...count };
      }
      const retry = retryRuns?.map((run) => ({
        ...run,
        names: failures.flatMap((failure, i) => run.checks.includes(bad[i].id) ? failure.names : []),
      }));
      return { state: "red", failed: failures.slice(0, 3), retry, ...count };
    }
    const green = wanted.length > 0 && ended.length === runs.length && wanted.every((name) => ended.some((one) => one.name === name && PASS.has(one.conclusion)));
    const refreshing = ended.some((one) => BAD.has(one.conclusion) && stale.has(one.id));
    const flaky = green && rerun?.runs?.flatMap((run, i) => attempts[i]?.conclusion === "success" ? run.names : []);
    return { state: green ? "green" : refreshing ? "rerunning" : "waiting", flaky, none: runs.length === 0, ...count };
  }

  async function progress(project, sha) {
    const { state, done, total } = await tests(project, sha, { logs: false });
    return { state, done, total };
  }

  async function merge({ repo }, pull, sha, title, mayWrite) {
    const path = `repos/${repo}/pulls/${pull}`;
    const merged = async (ask) => {
      const one = await ask(path, { valid: (one) => one?.merged === false || (one?.merged === true && typeof one.merge_commit_sha === "string") });
      if (one.merged) return { sha: one.merge_commit_sha };
    };
    try {
      return (await request(`${path}/merge`, { method: "PUT", fields: { sha, merge_method: "squash", commit_title: title, commit_message: "Built by Achentic." }, valid: (one) => typeof one?.sha === "string", mayWrite }, merged))?.sha;
    } catch (error) {
      if ([405, 409].includes(error.status)) return undefined;
      throw error;
    }
  }

  async function dropBranch({ repo }, branch) {
    const ref = `repos/${repo}/git/ref/heads/${branch}`;
    const gone = async (ask) => (await ask(ref).catch(missing)) === undefined ? true : undefined;
    await request(`repos/${repo}/git/refs/heads/${branch}`, { method: "DELETE" }, gone).catch((error) => {
      if (error.status !== 422 && error.status !== 404) throw error;
    });
  }

  async function asked({ repo }) {
    const refs = await request(`repos/${repo}/git/matching-refs/heads/request/`);
    return Promise.all(refs.map(async ({ ref, object }) => ({ branch: ref.replace("refs/heads/", ""), sha: object.sha, text: (await request(`repos/${repo}/git/commits/${object.sha}`)).message })));
  }

  const close = ({ repo }, pull) => {
    const path = `repos/${repo}/pulls/${pull}`;
    return request(path, { method: "PATCH", fields: { state: "closed" } }, async (ask) => {
      const one = await ask(path);
      if (one.state === "closed") return one;
    });
  };
  const publish = ({ repo }, { tag, commit, name, notes }) => {
    const path = `repos/${repo}/releases`;
    return request(path, { method: "POST", fields: { tag_name: tag, target_commitish: commit, name, body: notes, prerelease: true } }, (ask) => ask(`${path}/tags/${tag}`).catch(missing));
  };
  const settle = async ({ repo }, tag, fields) => {
    const releases = `repos/${repo}/releases`;
    const { id } = await request(`${releases}/tags/${tag}`);
    const path = `${releases}/${id}`;
    const { make_latest, ...values } = publicFields(fields);
    await request(path, { method: "PATCH", fields }, async (ask) => {
      const one = await ask(path);
      if (Object.entries(values).some(([key, value]) => one[key] !== value)) return;
      if (make_latest === "true" && (await ask(`${releases}/latest`).catch(missing))?.id !== id) return;
      return one;
    });
  };

  return { account, hasCommit, open, state, tests, progress, rerunFailed, merge, dropBranch, asked, close, publish, settle };
}

export const { account: githubAccount, hasCommit: githubHasCommit } = createGithub();
