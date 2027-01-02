import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createGithub } from "../src/github.mjs";
import { createHub } from "../src/hub.mjs";
import { localLine } from "../src/line.mjs";
import { createWorker } from "../src/worker.mjs";

const AGENT = fileURLToPath(new URL("./fake-agent.mjs", import.meta.url));
const IDENTITY = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" };
const account = async () => ({ name: "Builder", email: "123+builder@users.noreply.github.com" });

export async function until(work, what = "it", ms = process.platform === "win32" ? 90_000 : 30_000) {
  const deadline = Date.now() + ms;
  for (;;) {
    const found = await work();
    if (found) return found;
    if (Date.now() > deadline) throw new Error(`${what} did not happen in time`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

function fakeApi(git) {
  const pulls = [];
  const red = new Map();
  const releases = [];
  const on = (ref) => git("rev-parse", ref).trim();
  const clashes = (head) => {
    try {
      git("merge-tree", "--write-tree", "main", head);
      return false;
    } catch {
      return true;
    }
  };
  const routes = [
    [/^rules\/branches\/main/, () => [{ type: "required_status_checks", parameters: { required_status_checks: [{ context: "tests" }] } }]],
    [/^pulls\?state=open&head=t:(.+)$/, (_, branch) => pulls.filter((one) => !one.merged && one.branch === decodeURIComponent(branch))],
    [/^pulls$/, ({ title, body, head }) => {
      const pull = { number: pulls.length + 1, title, body, branch: head, state: "open", merged: false };
      pulls.push(pull);
      return pull;
    }],
    [/^pulls\/(\d+)$/, (fields, number) => {
      const pull = Object.assign(pulls[number - 1], fields);
      const head = pull.merged ? pull.head.sha : on(pull.branch);
      return Object.assign(pull, { head: { sha: head }, mergeable_state: !pull.merged && clashes(head) ? "dirty" : "clean" });
    }],
    [/^commits\/(\w+)\/check-runs/, (_, sha) => {
      const result = red.get(sha) ?? red.get("always") ?? "success";
      return { check_runs: [{ id: 1, name: "tests", status: result === "waiting" ? "in_progress" : "completed", conclusion: result, app: { slug: "other" }, output: { summary: "one test is red" } }] };
    }],
    [/^pulls\/(\d+)\/merge$/, ({ sha, commit_title: title }, number) => {
      const pull = pulls[number - 1];
      if (on(pull.branch) !== sha) throw Object.assign(new Error("changed"), { status: 409 });
      const tree = git("merge-tree", "--write-tree", "main", sha).trim().split("\n")[0];
      const commit = git("commit-tree", tree, "-p", "main", "-m", title).trim();
      git("update-ref", "refs/heads/main", commit);
      Object.assign(pull, { merged: true, state: "closed", merge_commit_sha: commit });
      return { sha: commit };
    }],
    [/^git\/refs\/heads\/(.+)$/, (_, branch) => void git("branch", "-D", branch)],
    [/^releases$/, (fields) => {
      releases.push({ id: releases.length, ...fields });
      git("tag", fields.tag_name, fields.target_commitish);
    }],
    [/^releases\/tags\/(.+)$/, (_, tag) => releases.find((one) => one.tag_name === tag)],
    [/^releases\/(\d+)$/, (fields, id) => Object.assign(releases[id], fields)],
  ];
  const api = async (path, { fields } = {}) => {
    const rest = path.replace("repos/t/app/", "");
    for (const [pattern, work] of routes) {
      const found = pattern.exec(rest);
      if (found) return structuredClone(work(fields, ...found.slice(1)));
    }
    throw new Error(`the fake GitHub does not know ${path}`);
  };
  return { api, pulls, red, releases };
}

export function workshop(t, { project = {}, files = {} } = {}) {
  const temporary = realpathSync(tmpdir());
  const fromProject = relative(realpathSync(fileURLToPath(new URL("../", import.meta.url))), temporary);
  if (!isAbsolute(fromProject) && fromProject !== ".." && !fromProject.startsWith(`..${sep}`)) {
    throw new Error("The test temporary folder must be outside the project.");
  }
  const root = realpathSync(mkdtempSync(join(temporary, "achentic-test-")));
  const origin = join(root, "origin.git");
  const seed = join(root, "seed");
  const agents = join(root, "agents");
  const home = join(root, "hub");
  const env = { ...process.env, ...IDENTITY };
  const at = (cwd) => (...args) => execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  for (const folder of [origin, seed, agents, home]) mkdirSync(folder, { recursive: true });
  at(origin)("init", "-q", "--bare", "-b", "main");
  const inSeed = at(seed);
  inSeed("init", "-q", "-b", "main");
  for (const [name, text] of Object.entries({ "readme.txt": "hello\n", ...files })) writeFileSync(join(seed, name), text);
  inSeed("add", "-A");
  inSeed("commit", "-qm", "start");
  inSeed("push", "-q", origin, "main");
  process.env.FAKE_AGENTS = agents;
  const github = fakeApi(at(origin));
  const sent = [];
  const alerts = { send: async (where, message) => void sent.push(message) };
  writeFileSync(join(home, "projects.json"), JSON.stringify({ app: { name: "App", key: "AP", repo: "t/app", url: origin, gates: "true", ...project } }));
  const logs = [];
  const log = (text) => logs.push(text);
  const open = (more = {}) => createHub({ home, github: createGithub(github.api), alerts, log, account, commitAtGithub: hasCommit, ...more });
  const workers = [];
  const ends = [];
  const hasCommit = (_, sha) => {
    try {
      at(origin)("cat-file", "-e", sha);
      return true;
    } catch {
      return false;
    }
  };
  function worker(hub, { name = "mac-mini", folder = home, ...more } = {}) {
    const made = createWorker({ home: folder, hub: localLine(hub, name), ai: { kind: "claude", command: [process.execPath, AGENT], unboxed: true }, slots: 4, log, computer: () => ({ disk: 100, memory: 100 }), look: async () => {}, everyMs: 20, ...more });
    workers.push(made);
    return made;
  }
  t.after(async () => {
    try {
      await Promise.all([...workers.map((one) => one.stop()), ...ends.map((end) => end())]);
      if (t.passed === false) console.log(logs.join("\n"));
    } finally {
      rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  });
  const plan = (id, steps) => writeFileSync(join(agents, `${id}.json`), JSON.stringify(steps));
  const calls = () => (existsSync(join(agents, "calls.jsonl")) ? readFileSync(join(agents, "calls.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
  const reaches = (hub, id, ...statuses) => until(async () => {
    await hub.look();
    const one = hub.request(id);
    if (one.status === "stopped" && !statuses.includes("stopped")) throw new Error(`${id} stopped: ${one.stopReason}\n${logs.join("\n")}`);
    return statuses.includes(one.status) && one;
  }, `${id} is ${statuses.join(" or ")}`);
  const commit = (name, text) => {
    inSeed("pull", "-q", origin, "main");
    writeFileSync(join(seed, name), text);
    inSeed("commit", "-qam", "change");
    inSeed("push", "-q", origin, "HEAD:main");
  };
  const main = (path) => at(origin)("show", `main:${path}`);
  return { ends, root, origin, home, agents, github, sent, logs, open, worker, plan, calls, reaches, commit, main, git: at(origin) };
}
