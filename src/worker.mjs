import { appendFileSync, existsSync, mkdirSync, readdirSync, realpathSync, statfsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { freemem, platform, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { askAgent } from "./agents.mjs";
import { quickChecks, setupLine } from "./checks.mjs";
import { removeAll } from "./files.mjs";
import { cloneOf, commitAt, dropTree, fetched, folderOf, git, gitAs, gitIdentity, hideAddresses, privateHead, quiet, remoteHistory } from "./git.mjs";
import { githubAccount, githubHasCommit } from "./github.mjs";
import { branchOf } from "./hub.mjs";
import { filesOf, pickLane } from "./lane.mjs";
import { HubUnavailable } from "./line.mjs";
import { startLook } from "./look.mjs";
import * as say from "./prompts.mjs";
import { cleanEnv, endLeftovers, shell, sleep, tail } from "./run.mjs";
import { cannotCheck, keysLeaving } from "./security/security.mjs";

const PING_MS = 5_000;
const SAVE_MS = 60_000;
const FIRST_PORT = 4710;
const PORTS = 10;
const LEAST_DISK_GB = 10;
const LEAST_MEMORY_GB = 1.5;
const NO_START_MS = 20_000;

class Leave extends Error {}
class NoAccount extends Error {
  constructor() {
    super("Nothing was sent to GitHub because Achentic could not read the signed-in GitHub account.");
  }
}

function freeMemoryGb() {
  if (platform() !== "darwin") return freemem() / 1e9;
  const level = Number(execFileSync("/usr/sbin/sysctl", ["-n", "kern.memorystatus_level"], { encoding: "utf8" }));
  return (level / 100) * (totalmem() / 1e9);
}

export function readComputer(home) {
  const { bavail, bsize } = statfsSync(existsSync(home) ? home : "/");
  let memory = Infinity;
  try {
    memory = freeMemoryGb();
  } catch {}
  return { disk: Math.floor((bavail * bsize) / 1e9), memory: Math.round(memory * 10) / 10 };
}

export function createWorker({ home, hub, ai, slots = 2, log = () => {}, computer = readComputer, everyMs = PING_MS, installed, update, readAccount = githubAccount, hasCommit = githubHasCommit }) {
  const running = join(home, "running");
  const jobs = new Map();
  const failing = new Map();
  const rehearsed = new Set();
  let fresh = true;
  let ending = false;
  let started;

  const roomFor = ({ disk, memory }) => !ending && jobs.size < slots && disk >= LEAST_DISK_GB && (memory >= LEAST_MEMORY_GB || jobs.size === 0);

  async function accountForPush() {
    const account = await readAccount();
    if (!account) throw new NoAccount();
    return account;
  }

  async function work(job) {
    const { one, project } = job;
    const report = async (kind, more = {}) => {
      const answer = await hub.report({ request: one.id, claim: one.claim, kind, ...more });
      if (answer.order === "leave") throw new Leave(kind);
      return answer;
    };
    const account = one.job ? undefined : await accountForPush().catch(async (error) => {
      if (!(error instanceof NoAccount)) throw error;
      await hub.report({ request: one.id, claim: one.claim, kind: "stuck", reason: error.message });
    });
    if (!one.job && !account) return;
    const clone = await cloneOf(home, project, account && (() => account));
    const safeText = (text) => typeof text === "string" ? hideAddresses(text, account?.email) : text;
    const tree = join(folderOf(home, project), "trees", one.id);
    const scratch = join(folderOf(home, project), "scratch", one.id);
    const branch = branchOf(one);
    const logFile = join(home, "logs", `${one.id}.log`);
    const enter = (phase, note) => Object.assign(job, { phase, note, detail: undefined, heard: Date.now() });
    const hears = (said) => Object.assign(job, { heard: Date.now(), ...(said && { note: safeText(said.what), detail: safeText(said.detail) }) });
    const npmCache = join(folderOf(home, project), "npm");
    const env = { PORT: String(job.port), TMPDIR: scratch, TMP: scratch, TEMP: scratch, ...(platform() === "win32" && { npm_config_cache: npmCache }) };
    const shared = { tree, scratch, signal: job.stop.signal, writable: [realpathSync(clone), scratch, ...(platform() === "win32" ? [npmCache] : [])], env: account ? { ...env, ...gitIdentity(account) } : env, onNote: hears };
    for (const folder of shared.writable) mkdirSync(folder, { recursive: true });
    mkdirSync(join(home, "logs"), { recursive: true });
    const write = (text) => appendFileSync(logFile, `${new Date().toISOString()} ${safeText(text)}\n`);
    const watch = (name) => join(running, `${one.id}-${name}.json`);
    const head = () => git(tree, "rev-parse", "HEAD");

    async function saveWork() {
      if (one.job || !existsSync(tree)) return;
      removeAll(resolve(tree, await git(tree, "rev-parse", "--git-path", "index.lock")));
      const unsettled = await quiet(tree, "diff", "--name-only", "--diff-filter=U");
      if (unsettled === "" && (await git(tree, "status", "--porcelain")) !== "") {
        await git(tree, "add", "-A");
        await gitAs(tree, account, "commit", "-q", "--no-verify", "-m", `${one.id}: saved on the way`);
      }
    }

    let sending = Promise.resolve();
    function push() {
      sending = sending.catch(() => {}).then(async () => {
        const signedIn = await accountForPush();
        await cloneOf(home, project, () => signedIn);
        const ref = `refs/heads/${branch}`;
        const expected = await commitAt(clone, `refs/remotes/origin/${branch}`);
        await fetched(clone);
        const remote = remoteHistory(tree);
        const at = await privateHead(tree, await head(), signedIn, (sha) => hasCommit(project, sha), remote);
        const leaving = keysLeaving(tree, `origin/${project.base}`, at, remote);
        if (leaving.length === 0) {
          await git(tree, "push", "-q", "--no-follow-tags", "--recurse-submodules=no", `--force-with-lease=${ref}:${expected ?? ""}`, "origin", `${at}:${ref}`);
        }
        return { at, leaving };
      });
      return sending;
    }

    async function savePush() {
      try {
        return await push();
      } catch (error) {
        if (!(error instanceof NoAccount)) throw error;
        await report("noted", { step: { who: "Achentic", what: error.message, bad: true } });
      }
    }

    async function failsAnyway(line) {
      const at = await git(tree, "merge-base", `refs/remotes/origin/${project.base}`, "HEAD");
      const key = `${project.id} ${at} ${line}`;
      if (!failing.has(key)) {
        enter("Quick checks", "Tries the checks without this change");
        const plain = `${tree}-plain`;
        const settings = { cwd: plain, env: cleanEnv(env), timeoutMs: 15 * 60_000, signal: job.stop.signal, watch: watch("plain") };
        await dropTree(clone, plain);
        await git(clone, "worktree", "add", "-q", "--detach", "--force", plain, at);
        try {
          const setup = setupLine(plain, project);
          const ready = setup ? await shell(setup, settings) : { code: 0 };
          const outcome = ready.code === 0 ? await shell(line, settings) : ready;
          if (outcome.stopped) throw new Leave("stopped");
          failing.set(key, ready.code === 0 && !outcome.timedOut && outcome.code !== 0);
        } finally {
          await dropTree(clone, plain);
        }
      }
      return failing.get(key);
    }

    async function rehearse() {
      if (rehearsed.has(project.id)) return;
      enter("Preparing", "Tries every later step once");
      const sent = await git(tree, "push", "-q", "--dry-run", "origin", `HEAD:refs/heads/agent/rehearsal`).then(() => undefined, (error) => `it cannot send work to GitHub (${error.message})`);
      const checked = await cannotCheck({ repo: tree });
      const problem = [sent, checked && `its search for unsafe code does not start (${checked})`].filter(Boolean).join(", and ");
      if (!problem) return void rehearsed.add(project.id);
      const reason = `This computer cannot finish a request for ${project.name}: ${problem}. Nothing was built, and the request waits.`;
      await report("hold", { until: Date.now() + 60 * 60_000, reason, broken: true });
      throw new Leave("broken");
    }

    async function prepare() {
      if (existsSync(join(tree, ".git"))) await saveWork();
      await fetched(clone);
      const there = await commitAt(clone, `refs/remotes/origin/${branch}`);
      if (one.job) {
        await dropTree(clone, tree);
        await git(clone, "worktree", "add", "-q", "--detach", "--force", tree, one.commit);
      } else if (!existsSync(join(tree, ".git"))) {
        await dropTree(clone, tree);
        await quiet(clone, "branch", "-D", branch);
        await git(clone, "worktree", "add", "-q", "--force", "-b", branch, tree, there ?? `refs/remotes/origin/${project.base}`);
      } else if (there && (await quiet(tree, "merge-base", "--is-ancestor", "HEAD", there)) !== undefined) await quiet(tree, "merge", "-q", "--ff-only", there);
      const line = setupLine(tree, project);
      if (!line) return;
      enter("Preparing", "Gets the packages");
      const outcome = await shell(line, { cwd: tree, env: cleanEnv(env), timeoutMs: 10 * 60_000, signal: job.stop.signal, watch: watch("setup") });
      if (outcome.stopped) throw new Leave("stopped");
      if (outcome.code !== 0) throw new Error(`The project could not be set up (${line}):\n${tail(outcome.stderr || outcome.stdout, 15)}`);
    }

    const sessions = (look, id) => ({ sessionAt: hub.name, [look ? "checkSession" : "session"]: id });

    async function ask(role, prompt, session, fresh = prompt) {
      const look = role === "checker";
      let answer;
      for (let again = false; ; again = true) {
        enter(look ? "Checking" : "Building", look ? "Reads the change" : "Reads the request");
        write(`${role} starts`);
        const lost = again && session !== undefined && answer.ms < NO_START_MS;
        const words = lost ? fresh : again ? "You were cut off. Go on from where you were and finish." : prompt;
        const resumed = lost ? undefined : again ? answer.session : session;
        const onSession = (id) => report("noted", { patch: sessions(look, id) }).catch(() => {});
        answer = await askAgent(ai, { ...shared, onSession, look, prompt: safeText(words), session: resumed, deep: one.deep, hard: one.hard, watch: watch(role) });
        answer.text = safeText(answer.text);
        write(`${role} ended after ${Math.round(answer.ms / 1000)} s\n${answer.text}`);
        if (answer.ok) return answer;
        if (!look) await saveWork();
        const { kind, until } = answer.trouble;
        const patch = sessions(look, answer.session);
        if (kind === "stopped") throw Object.assign(new Leave(kind), { patch });
        if (kind === "limit" || kind === "signin") {
          const words = kind === "limit" ? `The plan of ${ai.kind} is used up. It goes on at ${new Date(until).toISOString().slice(11, 16)} UTC.` : `The sign-in of ${ai.kind} on this computer has run out. Sign in there again.`;
          if (!look) await savePush().catch(() => {});
          await report("hold", { until, reason: words, signIn: kind === "signin", patch });
          throw new Leave(kind);
        }
        if (again) throw Object.assign(new Error(kind === "hang" ? `The ${role} gave no sign of life twice.` : `The ${role} ended with an error twice: ${answer.error}`), { patch });
      }
    }

    async function build(feedback) {
      const known = one.session && one.sessionAt === hub.name;
      const fresh = [say.builderFirst(one, job), feedback && say.builderAgain(feedback)].filter(Boolean).join("\n\n");
      const more = feedback ? say.builderAgain(feedback) : "Go on from where you were and finish.";
      const before = await head();
      let answer = await ask("builder", known ? more : fresh, known ? one.session : undefined, fresh);
      await saveWork();
      if ((await head()) === before) {
        answer = await ask("builder", say.builderNudge, answer.session, `${fresh}\n\n${say.builderNudge}`);
        await saveWork();
      }
      const said = say.builderSaid(answer.text);
      one.session = answer.session;
      one.sessionAt = hub.name;
      one.summary = said.summary;
      await report("built", { patch: { session: answer.session, sessionAt: hub.name, summary: said.summary, feedback: null, ...(said.title && { title: said.title }), ...(said.kind && { kind: said.kind }) }, step: { who: "Builder", what: said.title ?? "Built it", detail: said.summary, ms: answer.ms, tokens: answer.tokens, cost: answer.cost, model: answer.model, effort: answer.effort } });
      return (await head()) !== before;
    }

    async function freshen() {
      await fetched(clone);
      const base = `refs/remotes/origin/${project.base}`;
      if ((await quiet(tree, "merge-base", "--is-ancestor", base, "HEAD")) !== undefined) return false;
      if ((await gitAs(tree, account, "merge", "-q", "--no-edit", base).catch(() => undefined)) !== undefined) return false;
      const files = (await git(tree, "diff", "--name-only", "--diff-filter=U")).split("\n").filter(Boolean);
      if (files.length === 0) throw new Error("The newest main branch could not be merged into it");
      const marks = ["grep", "-l", "-E", "^(<<<<<<<|>>>>>>>) ", "--"];
      const readable = ((await quiet(tree, ...marks, ...files)) ?? "").split("\n");
      const clash = say.builderClash(files);
      const fresh = `${say.builderFirst(one, job)}\n\n${clash}`;
      const known = one.session && one.sessionAt === hub.name;
      await ask("builder", known ? clash : fresh, known ? one.session : undefined, fresh);
      const marked = await quiet(tree, ...marks, ...files);
      const unsettled = async () => (await git(tree, "diff", "--name-only", "--diff-filter=U")).split("\n").filter(Boolean);
      if (!marked) for (const file of await unsettled()) if (readable.includes(file)) await git(tree, "add", "--", file);
      const left = await unsettled();
      if (left.length > 0 || marked) {
        await quiet(tree, "merge", "--abort");
        throw new Error(`The builder left a clash in ${left.join(", ") || marked}`);
      }
      await saveWork();
      return true;
    }

    async function check(first, { session, again } = {}) {
      const at = await head();
      try {
        const fresh = first(job);
        const answer = await ask("checker", again ?? fresh, session, fresh);
        let said = say.checkerSaid(answer.text);
        if (!said.verdict) said = say.checkerSaid((await ask("checker", "End with the form, and with the line VERDICT: PASS or VERDICT: FAIL.", answer.session)).text);
        if (!said.verdict) throw new Error("The checker gave no answer that says PASS or FAIL");
        return { ...said, answer };
      } finally {
        await git(tree, "reset", "-q", "--hard", at);
      }
    }

    async function rounds() {
      let feedback = one.feedback;
      const firstHead = await commitAt(clone, `refs/remotes/origin/${project.base}`);
      for (;;) {
        const again = feedback || (await head()) === firstHead || !one.summary;
        const made = again ? await build(feedback) : true;
        if (!made && !one.head && (await quiet(tree, "diff", "--quiet", `refs/remotes/origin/${project.base}...HEAD`)) !== undefined) {
          await report("stuck", { reason: `The builder changed nothing. It says: ${one.summary}` });
          return;
        }
        const solved = await freshen();
        enter("Quick checks", "Runs the project's code checks");
        const base = `origin/${project.base}`;
        const quick = await quickChecks(tree, base, project, { signal: job.stop.signal, watch: watch("checks"), env, failsAnyway });
        if (quick.stopped) throw new Leave("stopped");
        if (quick.problem) {
          feedback = safeText(quick.problem);
          await report("failed", { reason: feedback, quick: true, patch: { feedback }, step: { who: "Quick checks", what: "Found something to repair", detail: feedback, bad: true } });
          continue;
        }
        if (quick.anyway) await report("noted", { step: { who: "Quick checks", what: "They fail on this computer without the change too, so GitHub decides" } });
        if (quick.broken) throw new Error(quick.broken);
        const changes = await git(tree, "diff", "--no-color", "--no-ext-diff", `${base}...HEAD`);
        const { lane, why, deep, screen } = pickLane(filesOf(changes), { careful: project.careful, always: one.always });
        const { at: now, leaving } = await push();
        if (leaving.length > 0) throw new Error(`Nothing was sent to GitHub, because a key would have left this computer: ${leaving.join(", ")}`);
        one.deep = deep;
        const sameLane = one.lane === lane;
        one.lane = lane;
        const holds = !again && !solved && one.verdict === "PASS";
        await report("pushed", { patch: { head: now, lane, why, deep, verdict: holds ? "PASS" : null }, step: sameLane ? undefined : { who: "Achentic", what: lane === "fast" ? `Fast lane: ${why}` : `Full lane: ${why}` } });
        if (lane === "fast" || holds) {
          await report("ready", { patch: {} });
          return;
        }
        const second = one.checkedAt && one.checkSession && one.sessionAt === hub.name;
        const result = await check(({ port, look }) => say.checkerFirst(one, { port, look: screen && look, base, summary: one.summary }), second ? { session: one.checkSession, again: say.checkerAgain(one.checkedAt) } : {});
        const { answer } = result;
        one.checkedAt = now;
        one.checkSession = answer.session;
        const step = { who: "Checker", what: result.verdict === "PASS" ? "It works" : "Sent it back", detail: [result.checked, result.verdict === "FAIL" && result.problem, result.remarks && `Remarks: ${result.remarks}`].filter(Boolean).join("\n\n"), bad: result.verdict === "FAIL", ms: answer.ms, tokens: answer.tokens, cost: answer.cost, model: answer.model, effort: answer.effort };
        const said = { verdict: result.verdict, remarks: result.remarks ?? null, checkSession: answer.session, checkedAt: now };
        if (result.verdict === "PASS") {
          await report("ready", { patch: said, step });
          return;
        }
        feedback = `The checker found this problem:\n${result.problem}`;
        await report("failed", { reason: result.problem, patch: { ...said, feedback }, step });
      }
    }

    job.save = async () => {
      if (one.job || one.pull || !existsSync(tree)) return;
      const now = await quiet(tree, "rev-parse", "HEAD");
      if (!now || now === job.savedAt || (await quiet(tree, "merge-base", "--is-ancestor", now, `refs/remotes/origin/${project.base}`)) !== undefined) return;
      const result = await savePush();
      if (result?.leaving.length === 0) job.savedAt = result.at;
    };

    const service = await startLook({ port: job.port + PORTS - 1, folder: scratch, watch: watch("browser") }).catch((error) => write(`no browser: ${error.message}`));
    job.look = service && job.port + PORTS - 1;
    try {
      await prepare();
      if (one.job) {
        const result = await check((place) => say.checkerRelease(one, place));
        await report("checked", { outcome: { ok: result.verdict === "PASS", problem: result.problem, checked: result.checked }, step: { who: "Checker", what: result.verdict === "PASS" ? "The small changes work together" : "Found a problem", ms: result.answer.ms, tokens: result.answer.tokens } });
        await dropTree(clone, tree);
      } else {
        await rehearse();
        await rounds();
      }
    } catch (error) {
      await saveWork().catch(() => {});
      if (error instanceof HubUnavailable) {
        write(`The hub is out of reach. Work is saved here: ${error.message}`);
      } else if (!(error instanceof Leave)) {
        write(error.stack);
        await hub.report({ request: one.id, claim: one.claim, kind: "stuck", reason: safeText(error.message), patch: error.patch });
      } else if (job.stop.signal.aborted) {
        if (!one.pull) await savePush().catch(() => {});
        await hub.report({ request: one.id, claim: one.claim, kind: "paused", patch: error.patch });
      }
    } finally {
      await sending.catch(() => {});
      await service?.close();
      removeAll(scratch);
    }
  }

  function freePort() {
    const taken = new Set([...jobs.values()].map((job) => job.port));
    for (let port = FIRST_PORT; ; port += PORTS) if (!taken.has(port)) return port;
  }

  function begin({ request, project }) {
    const job = { one: request, project, port: freePort(), stop: new AbortController(), note: "Starts", phase: "Preparing", savedAt: request.head, saved: Date.now() };
    jobs.set(request.id, job);
    job.done = work(job)
      .catch((error) => log(`${request.id}: ${error.stack}`))
      .finally(() => jobs.delete(request.id));
  }

  async function clean() {
    const wanted = await hub.keep();
    const root = join(home, "work");
    if (!wanted || !existsSync(root)) return;
    for (const project of readdirSync(root)) {
      const trees = join(root, project, "trees");
      if (!existsSync(trees)) continue;
      for (const id of readdirSync(trees).filter((name) => !wanted.includes(name) && !jobs.has(name))) {
        const clone = join(root, project, "clone");
        await dropTree(clone, join(trees, id));
        await quiet(clone, "branch", "-D", `agent/${id}`);
      }
    }
  }

  async function turn() {
    const facts = { ...computer(home), installed };
    const orders = await hub.ping({ ...facts, slots, ai: ai.kind, free: roomFor(facts), jobs: [...jobs.values()].map(({ one, note, detail, phase, heard }) => ({ request: one.id, claim: one.claim, note, detail, phase, quiet: heard && Date.now() - heard })) });
    for (const { request, order } of orders) if (order !== "go on") jobs.get(request)?.stop.abort();
    for (const job of jobs.values()) {
      if (Date.now() - job.saved < SAVE_MS || job.saving || !job.save) continue;
      job.saved = Date.now();
      job.saving = job.save().catch((error) => log(`${job.one.id}: ${error.message}`)).finally(() => (job.saving = undefined));
    }
    if (ending) return false;
    const next = await hub.claim({ ...facts, slots, ai: ai.kind, active: [...jobs.keys()], free: roomFor(facts), fresh });
    fresh = false;
    if (ending) return false;
    if (next?.update) {
      if (jobs.size === 0) await update?.(next.update);
      return false;
    }
    if (next) begin(next);
    return Boolean(next);
  }

  let prepared;
  const prepare = () => (prepared ??= (async () => {
    mkdirSync(running, { recursive: true });
    await endLeftovers(running);
  })());

  async function start({ take = true } = {}) {
    await prepare();
    if (!take || ending) return;
    started = (async () => {
      let round = 0;
      while (!ending) {
        try {
          const took = await turn();
          if (round % 60 === 0) await clean();
          round += 1;
          if (took) continue;
        } catch (error) {
          log(`the list does not answer: ${error.message}`);
        }
        await sleep(everyMs);
      }
    })();
  }

  async function stop() {
    ending = true;
    for (const job of jobs.values()) job.stop.abort();
    await Promise.all([started, ...[...jobs.values()].map((job) => job.done)]);
  }

  return { prepare, start, stop, turn, jobs };
}
