import { appendFileSync, closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpus, freemem, platform, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { askAgent } from "./agents.mjs";
import { quickChecks, setupLine } from "./checks.mjs";
import { readFeatures } from "./features.mjs";
import { diskSpace, removeAll } from "./files.mjs";
import { cloneOf, commitAt, dropTree, fetched, folderOf, git, gitAs, gitIdentity, gitInput, gitRemote, outgoingCommits, privateHead, quiet, remoteHistory } from "./git.mjs";
import { branchOf, lowRoom } from "./hub.mjs";
import { filesOf, pickLane } from "./lane.mjs";
import { HubUnavailable } from "./line.mjs";
import { startLook } from "./look.mjs";
import * as say from "./prompts.mjs";
import { cleanEnv, endLeftovers, shell, sleep, tail } from "./run.mjs";
import { hideAddresses, personalAddresses, redact } from "./security/keys.mjs";
import { cannotCheck, privateLeaving } from "./security/security.mjs";

const PING_MS = 5_000;
const SAVE_MS = 60_000;
const FIRST_PORT = 4710;
const PORTS = 10;
const NO_START_MS = 20_000;

class Leave extends Error {}
class NoAccount extends Error {
  constructor() {
    super("Nothing was sent to GitHub because Achentic could not read the signed-in GitHub account.");
  }
}

function leaveOut(path) {
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (!info?.isFile()) return false;
  if (info.size > 5_000_000 || /\.(?:exe|com|dll|msi|appimage|dylib|so(?:\.\d+)*)$/i.test(path)) return true;
  const header = Buffer.alloc(8);
  const file = openSync(path, "r");
  try {
    if (readSync(file, header, 0, header.length, 0) < 4) return false;
  } finally {
    closeSync(file);
  }
  const magic = header.readUInt32BE();
  return header.toString("ascii", 0, 2) === "MZ" || [0x7f454c46, 0xfeedface, 0xcefaedfe, 0xfeedfacf, 0xcffaedfe].includes(magic) ||
    ([0xcafebabe, 0xcafebabf].includes(magic) && header.readUInt32BE(4) > 0 && header.readUInt32BE(4) < 256) ||
    ([0xbebafeca, 0xbfbafeca].includes(magic) && header.readUInt32LE(4) > 0 && header.readUInt32LE(4) < 256);
}

function freeMemoryGb() {
  if (platform() !== "darwin") return freemem() / 1e9;
  const level = Number(execFileSync("/usr/sbin/sysctl", ["-n", "kern.memorystatus_level"], { encoding: "utf8" }));
  return (level / 100) * (totalmem() / 1e9);
}

export function readComputer(home) {
  let memory = Infinity;
  try {
    memory = freeMemoryGb();
  } catch {}
  return { ...diskSpace(home), memory: Math.round(memory * 10) / 10, totalMemory: totalmem() / 1e9 };
}

export function createWorker({ home, hub, ai, slots, log = () => {}, computer = readComputer, everyMs = PING_MS, checkerMinuteMs = 60_000, installed, update, look = startLook, readAccount = () => hub.account(), hasCommit = ({ id }, sha) => hub.hasCommit({ project: id, sha }) }) {
  const running = join(home, "running");
  const jobs = new Map();
  const failing = new Map();
  const rehearsed = new Set();
  let fresh = true;
  let ending = false;
  let started;
  let draining;
  let claiming;
  let previousCpu;

  function cpuUsed() {
    const cores = cpus();
    const current = { idle: 0, total: 0, cores: cores.length };
    for (const { times } of cores) {
      current.idle += times.idle;
      current.total += times.user + times.nice + times.sys + times.idle + times.irq;
    }
    const previous = previousCpu;
    previousCpu = current;
    if (!previous || previous.cores !== current.cores) return;
    const total = current.total - previous.total;
    const idle = current.idle - previous.idle;
    if (total > 0 && idle >= 0 && idle <= total) return Math.round(100 * (1 - idle / total));
  }

  async function accountForPush() {
    const account = await readAccount();
    if (!account) throw new NoAccount();
    return account;
  }

  async function work(job) {
    const { one, project } = job;
    const active = job.stop.signal;
    async function step(work) {
      active.throwIfAborted();
      job.finishing = true;
      try {
        return await work();
      } finally {
        job.finishing = false;
        if (draining) job.stop.abort();
      }
    }
    job.activity = one.activity ?? { serial: 0, steps: [], commands: [] };
    const report = async (kind, more = {}) => {
      const retry = job.finishing && ["built", "ready", "failed", "checked", "hold"].includes(kind);
      const input = { request: one.id, claim: one.claim, kind, activity: job.activity, wordsEdited: one.wordsEdited, ...more };
      if (retry && (kind === "built" || kind === "failed")) input.stepReport = randomUUID();
      for (;;) {
        try {
          const answer = await hub.report(input);
          if (answer.order === "leave") throw new Leave(kind);
          return answer;
        } catch (error) {
          if (!retry || !(error instanceof HubUnavailable)) throw error;
          await sleep(everyMs);
          active.throwIfAborted();
        }
      }
    };
    if (one.job === "features") {
      await step(async () => {
        let outcome;
        try {
          outcome = await readFeatures({ home, project, ai, live: one.live, reported: one.reported, signal: active,
            start: () => report("finding", { ai: ai.kind }) });
        } catch (error) {
          if (active.aborted || error instanceof Leave || error instanceof HubUnavailable) {
            await report("paused").catch(() => {});
            return;
          }
          log(`${one.id}: ${redact(error.message)}`);
          outcome = { failure: error.failure ?? "answer", tokens: error.tokens, until: error.until };
        }
        await report("checked", { outcome });
      });
      return;
    }
    const account = one.job ? undefined : await accountForPush().catch(async (error) => {
      if (!(error instanceof NoAccount)) throw error;
      await hub.report({ request: one.id, claim: one.claim, kind: "stuck", reason: error.message });
    });
    if (!one.job && !account) return;
    const clone = await cloneOf(home, project, account && (() => account));
    const computerEmails = (await quiet(clone, "config", "--global", "--includes", "--get-all", "user.email") ?? "").split(/\r?\n/);
    const feedbackAddresses = personalAddresses(job.addresses ?? [], account?.email);
    const safeText = (text) => typeof text === "string" ? hideAddresses(text, feedbackAddresses) : text;
    const tree = join(folderOf(home, project), "trees", one.id);
    const scratch = join(folderOf(home, project), "scratch", one.id);
    const branch = branchOf(one);
    const logFile = join(home, "logs", `${one.id}.log`);
    const remember = (kind, text) => {
      const { activity } = job;
      activity.serial += 1;
      activity[kind] = [...activity[kind].slice(-39), { text: safeText(text), at: Date.now() }];
    };
    const enter = (phase, note) => {
      Object.assign(job, { phase, note: safeText(note), detail: undefined, heard: Date.now() });
      remember("steps", note);
    };
    const hears = (said) => {
      Object.assign(job, { heard: Date.now(), ...(said && { note: safeText(said.what), detail: safeText(said.detail) }) });
      if (said?.command) remember("commands", said.command);
    };
    const npmCache = join(folderOf(home, project), "npm");
    const env = { PORT: String(job.port), TMPDIR: scratch, TMP: scratch, TEMP: scratch, ...(platform() === "win32" && { npm_config_cache: npmCache }) };
    const shared = { tree, scratch, signal: job.stop.signal, writable: [realpathSync(clone), scratch, ...(platform() === "win32" ? [npmCache] : [])], env: account ? { ...env, ...gitIdentity(account) } : env, onNote: hears };
    for (const folder of shared.writable) mkdirSync(folder, { recursive: true });
    mkdirSync(join(home, "logs"), { recursive: true });
    const write = (text) => appendFileSync(logFile, `${new Date().toISOString()} ${safeText(text)}\n`);
    const watch = (name) => join(running, `${one.id}-${name}.json`);
    const head = () => git(tree, "rev-parse", "HEAD");
    const merging = () => commitAt(tree, "MERGE_HEAD");
    const skipped = new Set();

    async function stageWork() {
      const stagedChanges = (await git(tree, "diff", "--cached", "--no-renames", "--diff-filter=AMT", "--name-status", "-z")).split("\0");
      const staged = stagedChanges.filter((_, index) => index % 2 === 1);
      const added = staged.filter((_, index) => stagedChanges[2 * index] === "A");
      const modified = (await git(tree, "diff", "--no-renames", "--diff-filter=AMT", "--name-only", "-z")).split("\0").filter(Boolean);
      const untracked = (await git(tree, "ls-files", "--others", "--exclude-standard", "-z")).split("\0").filter(Boolean);
      const list = join(scratch, "save-files.txt");
      const wanted = new Set(lstatSync(list, { throwIfNoEntry: false })?.isFile()
        ? readFileSync(list, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/) : []);
      const blocked = new Set();
      const otherParent = added.length && await merging();
      const newToBoth = otherParent && new Set((await git(tree, "diff", "--cached", "--no-renames", "--diff-filter=A", "--name-only", "-z", otherParent)).split("\0"));
      const newFiles = new Set([...untracked, ...added.filter((path) => !newToBoth || newToBoth.has(path))]);
      for (const path of new Set([...staged, ...modified, ...untracked])) {
        if (!newFiles.has(path) || wanted.has(path)) {
          if (!leaveOut(join(tree, path))) continue;
          const published = await Promise.all([`origin/${project.base}`, `origin/${branch}`].map(async (ref) => {
            const at = await commitAt(tree, ref);
            return at && await git(tree, "--literal-pathspecs", "ls-tree", "-z", at, "--", path);
          }));
          if (published.some(Boolean)) continue;
        }
        blocked.add(path);
        if (skipped.has(path)) continue;
        skipped.add(path);
        const notice = `Achentic left ${JSON.stringify(safeText(redact(path)))} out of the save.`;
        appendFileSync(join(scratch, "save-notices.txt"), `${notice}\n`);
        remember("steps", notice);
      }
      const unstage = staged.filter((path) => blocked.has(path));
      if (unstage.length) await gitInput(tree, `${unstage.join("\0")}\0`, "--literal-pathspecs", "restore", "--staged", "--pathspec-from-file=-", "--pathspec-file-nul");
      const excluded = [...blocked].filter((path) => !newFiles.has(path));
      if (excluded.length) {
        const paths = [".", ...excluded.map((path) => `:(exclude,literal)${path}`)];
        await gitInput(tree, `${paths.join("\0")}\0`, "add", "-u", "--pathspec-from-file=-", "--pathspec-file-nul");
      } else await git(tree, "add", "-u");
      const chosen = untracked.filter((path) => wanted.has(path) && !blocked.has(path));
      if (chosen.length) await gitInput(tree, `${chosen.join("\0")}\0`, "--literal-pathspecs", "add", "--pathspec-from-file=-", "--pathspec-file-nul");
    }

    async function inspect(tip, signedIn) {
      const remote = remoteHistory(tree);
      const commits = outgoingCommits(tree, tip, remote);
      const checked = new Map();
      const published = (sha) => {
        if (!checked.has(sha)) checked.set(sha, hasCommit(project, sha));
        return checked.get(sha);
      };
      const addresses = personalAddresses(computerEmails, signedIn.email);
      for (const [sha, , author, committer] of commits) {
        const found = personalAddresses([author, committer], signedIn.email);
        if (found.size && !(await published(sha))) for (const address of found) addresses.add(address);
      }
      const added = [...addresses].filter((address) => !feedbackAddresses.has(address));
      if (added.length) await report("noted", { addresses: added });
      for (const address of added) feedbackAddresses.add(address);
      return { commits, published, remote, addresses };
    }

    async function saveWork() {
      if (one.job || !existsSync(tree)) return;
      removeAll(resolve(tree, await git(tree, "rev-parse", "--git-path", "index.lock")));
      const unsettled = await quiet(tree, "diff", "--name-only", "--diff-filter=U");
      if (unsettled === "" && (await git(tree, "status", "--porcelain")) !== "" && !(await merging())) {
        await stageWork();
        if ((await git(tree, "diff", "--cached", "--name-only", "-z")) !== "") {
          await gitAs(tree, account, "commit", "-q", "--no-verify", "-m", `${one.id}: saved on the way`);
        }
      }
    }

    let sending = Promise.resolve();
    function push(retry = true) {
      sending = sending.catch(() => {}).then(async () => {
        const signedIn = await accountForPush();
        await cloneOf(home, project, () => signedIn);
        const ref = `refs/heads/${branch}`;
        const expected = await commitAt(clone, `refs/remotes/origin/${branch}`);
        const signal = retry ? job.stop.signal : undefined;
        await fetched(clone, signal);
        const tip = await head();
        const plan = await inspect(tip, signedIn);
        const at = await privateHead(tree, tip, signedIn, plan);
        const leaving = privateLeaving(tree, `origin/${project.base}`, at, plan.remote, home);
        if (leaving.length === 0) {
          const args = ["push", "-q", "--no-follow-tags", "--recurse-submodules=no", `--force-with-lease=${ref}:${expected ?? ""}`, "origin", `${at}:${ref}`];
          if (retry) await gitRemote(tree, args, signal);
          else await git(tree, ...args);
        }
        return { at, leaving };
      });
      return sending;
    }

    async function savePush(retry = true) {
      try {
        return await push(retry);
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
      const sent = await gitRemote(tree, ["push", "-q", "--dry-run", "origin", "HEAD:refs/heads/agent/rehearsal"], job.stop.signal).then(() => undefined, (error) => `it cannot send work to GitHub (${error.message})`);
      job.stop.signal.throwIfAborted();
      const checked = await cannotCheck({ repo: tree });
      const problem = [sent, checked && `its search for unsafe code does not start (${checked})`].filter(Boolean).join(", and ");
      if (!problem) return void rehearsed.add(project.id);
      const reason = `This computer cannot finish a request for ${project.name}: ${problem}. Nothing was built, and the request waits.`;
      await report("hold", { until: Date.now() + 60 * 60_000, reason, broken: true });
      throw new Leave("broken");
    }

    async function prepare() {
      if (existsSync(join(tree, ".git"))) await saveWork();
      await fetched(clone, job.stop.signal);
      const there = await commitAt(clone, `refs/remotes/origin/${branch}`);
      if (!existsSync(join(tree, ".git"))) {
        await dropTree(clone, tree);
        await quiet(clone, "branch", "-D", branch);
        await git(clone, "worktree", "add", "-q", "--force", "--no-track", "-b", branch, tree, there ?? `refs/remotes/origin/${project.base}`);
      } else if (there && !(await merging()) && (await quiet(tree, "merge-base", "--is-ancestor", "HEAD", there)) !== undefined) await quiet(tree, "merge", "-q", "--ff-only", there);
      await setup(tree);
    }

    async function setup(cwd) {
      const line = setupLine(cwd, project);
      if (!line) return;
      enter("Preparing", "Gets the packages");
      const outcome = await shell(line, { cwd, env: cleanEnv(env), timeoutMs: 10 * 60_000, signal: job.stop.signal, watch: watch("setup") });
      if (outcome.stopped) throw new Leave("stopped");
      if (outcome.code !== 0) throw new Error(`The project could not be set up (${line}):\n${tail(outcome.stderr || outcome.stdout, 15)}`);
    }

    const sessions = (look, id) => ({ sessionAt: hub.name, [look ? "checkSession" : "session"]: id });
    const usage = ({ ms, tokens, model, effort, session, resumed, cumulative }) => ({ ai: ai.kind, ms, tokens, model, effort,
      ...((ai.kind === "codex" || cumulative) && { usageSession: session, resumed }) });
    const extraUsage = (who, what, answer) => report("noted", { step: { who, what, ...usage(answer) } });

    async function talk(role, prompt, session, { deadline, reading, cwd = tree } = {}) {
      const look = role === "checker";
      enter(look ? "Checking" : "Building", reading ? "Decides from what it has seen" : look ? "Reads the change" : "Reads the request");
      write(`${role} starts`);
      const onSession = (id) => report("noted", { patch: sessions(look, id) }).catch(() => {});
      const answer = await askAgent(ai, { ...shared, tree: cwd, onSession, onCleanup: write, look, prompt: safeText(prompt), session, deep: one.deep, hard: one.hard, deadline, reading, watch: watch(role) });
      answer.text = safeText(answer.text);
      write(`${role} ended after ${Math.round(answer.ms / 1000)} s\n${answer.text}`);
      return answer;
    }

    async function interrupted(answer, look, clock) {
      const { kind, until } = answer.trouble;
      const patch = { ...sessions(look, answer.session), ...(clock && { checkClock: clock }) };
      if (kind === "stopped") throw Object.assign(new Leave(kind), { patch });
      if (kind === "limit" || kind === "signin") {
        const words = kind === "limit" ? `The plan of ${ai.kind} is used up. It goes on at ${new Date(until).toISOString().slice(11, 16)} UTC.` : `The sign-in of ${ai.kind} on this computer has run out. Sign in there again.`;
        if (!look) await savePush().catch(() => {});
        await report("hold", { until, reason: words, plan: kind === "limit", signIn: kind === "signin", patch });
        throw new Leave(kind);
      }
      return patch;
    }

    async function ask(prompt, session, fresh = prompt) {
      let answer;
      for (let again = false; ; again = true) {
        const lost = again && session !== undefined && answer.ms < NO_START_MS;
        const words = lost ? fresh : again ? "You were cut off. Go on from where you were and finish." : prompt;
        const resumed = lost ? undefined : again ? answer.session : session;
        answer = await talk("builder", `${words}\n\n${say.builderFiles}`, resumed);
        if (answer.ok) return answer;
        await extraUsage("Builder", "The AI stopped before finishing", answer);
        await saveWork();
        const patch = await interrupted(answer, false);
        if (again) throw Object.assign(new Error(answer.trouble.kind === "hang" ? "The builder gave no sign of life twice." : `The builder ended with an error twice: ${answer.error}`), { patch });
      }
    }

    async function build(feedback) {
      const known = one.session && one.sessionAt === hub.name;
      const fresh = [say.builderFirst(one, job), feedback && say.builderAgain(feedback, one)].filter(Boolean).join("\n\n");
      const more = feedback ? say.builderAgain(feedback, one) : "Go on from where you were and finish.";
      const before = await head();
      let answer = await ask(known ? more : fresh, known ? one.session : undefined, fresh);
      await saveWork();
      if ((await head()) === before) {
        await extraUsage("Builder", "Asked to finish and commit", answer);
        answer = await ask(say.builderNudge, answer.session, `${fresh}\n\n${say.builderNudge}`);
        await saveWork();
      }
      const said = say.builderSaid(answer.text);
      one.session = answer.session;
      one.sessionAt = hub.name;
      const words = one.summary === undefined || said.changed ? { ...(said.title && (!one.titleEdited || said.changed) && { title: said.title }), ...(said.kind && { kind: said.kind }), ...(said.tldr && { builtTldr: said.tldr }) } : {};
      if (said.removed || (said.changed && one.removed)) words.removed = said.removed ?? null;
      Object.assign(one, words, { summary: said.summary, builderPlain: said.plain ?? said.plainDraft });
      await report("built", { patch: { session: answer.session, sessionAt: hub.name, summary: said.summary, feature: said.feature, screen: said.screen, feedback: null, changed: said.changed, ...words }, step: { who: "Builder", what: said.title ?? "Built it", detail: said.summary, plain: said.plain, plainDraft: said.plainDraft, ...usage(answer) } });
      return (await head()) !== before;
    }

    async function freshen(resuming = false) {
      if (!resuming) {
        await fetched(clone, job.stop.signal);
        const base = `refs/remotes/origin/${project.base}`;
        if ((await quiet(tree, "merge-base", "--is-ancestor", base, "HEAD")) !== undefined) return false;
        if ((await gitAs(tree, account, "merge", "-q", "--no-edit", base).catch(() => undefined)) !== undefined) return false;
        if (!(await merging())) throw new Error("The newest main branch could not be merged into it");
      }
      const unsettled = async () => (await git(tree, "diff", "--name-only", "--diff-filter=U", "-z")).split("\0").filter(Boolean);
      const marker = "^(<<<<<<<|>>>>>>>) ";
      const markedFiles = async (files, ...where) => files.length
        ? ((await quiet(tree, "--literal-pathspecs", "grep", "-I", "-l", "-z", "-E", "-e", marker, ...where, "--", ...files)) ?? "").split("\0").filter(Boolean)
        : [];
      const rejectClashes = (files) => {
        if (files.length) throw new Error(`The builder left a clash in ${[...new Set(files)].join(", ")}`);
      };
      const before = await head();
      return step(async () => {
        try {
          const files = await unsettled();
          if (files.length) {
            const readable = (await markedFiles(files, ...(resuming ? ["AUTO_MERGE"] : []))).map((file) => resuming ? file.slice("AUTO_MERGE:".length) : file);
            const stages = (await git(tree, "ls-files", "-u", "-z")).split("\0");
            const onSide = (side) => new Set(stages.filter((entry) => entry.split("\t", 1)[0].endsWith(` ${side}`)).map((entry) => entry.slice(entry.indexOf("\t") + 1)));
            const ours = onSide(2);
            const theirs = onSide(3);
            const clash = say.builderClash(files);
            const fresh = `${say.builderFirst(one, job)}\n\n${clash}`;
            const known = one.session && one.sessionAt === hub.name;
            await extraUsage("Builder", "Worked on a clash with another change", await ask(known ? clash : fresh, known ? one.session : undefined, fresh));
            const marked = await markedFiles(files);
            const left = (await unsettled()).filter((file) => !readable.includes(file) || !ours.has(file) || !theirs.has(file));
            rejectClashes([...left, ...marked]);
          }
          if (await merging()) {
            await stageWork();
            const changedMarkers = (await git(tree, "diff", "--cached", "--no-ext-diff", "--no-textconv", "--name-only", "-z", "-G", marker)).split("\0").filter(Boolean);
            rejectClashes(await markedFiles(changedMarkers, "--cached"));
            await gitAs(tree, account, "commit", "-q", "--no-verify", "-m", `${one.id}: saved on the way`);
          }
        } catch (error) {
          if (!(error instanceof Leave || error instanceof HubUnavailable)) {
            await git(tree, "reset", "-q", "--hard", before);
            await git(tree, "clean", "-fd");
          }
          throw error;
        }
      });
    }

    async function check(first, at) {
      const checkout = join(scratch, "check", one.id);
      try {
        await dropTree(clone, checkout);
        await git(clone, "worktree", "add", "-q", "--detach", checkout, at);
        await setup(checkout);
        const saved = one.checkClock?.at === at ? one.checkClock : undefined;
        const repair = one.checkedAt && say.checkerAgain(one);
        const budget = one.deep ? 20 : repair ? 5 : 10;
        const fresh = [first(job), repair, say.checkerTime(budget, one.deep)].filter(Boolean).join("\n\n");
        let session = (saved || repair) && one.sessionAt === hub.name ? one.checkSession : undefined;
        let words = session ? [saved ? "Continue the same check from where you left off, using only the time remaining." : repair, say.checkerTime(budget, one.deep)].join("\n\n") : fresh;
        let deciding = saved?.deciding ?? false;
        let deadline = performance.now() + (saved?.left ?? budget * checkerMinuteMs);
        let retried = false;
        let nudged = false;
        const noVerdict = () => new Error("The checker gave no answer that says PASS or FAIL");
        for (;;) {
          if (!deciding && performance.now() >= deadline) {
            deciding = true;
            deadline += 2 * checkerMinuteMs;
          }
          const checkpoint = () => ({ at, deciding, left: Math.max(0, deadline - performance.now()) });
          if (active.aborted) await interrupted({ session, trouble: { kind: "stopped" } }, true, checkpoint());
          if (deciding && (!session || performance.now() >= deadline)) throw noVerdict();
          const resumed = session;
          const answer = await talk("checker", deciding ? say.checkerDecide(one.deep) : words, session, { deadline, reading: deciding, cwd: checkout });
          session = answer.session;
          if (answer.ok) {
            const said = say.checkerSaid(answer.text);
            if (said.verdict) {
              one.checkClock = undefined;
              return { ...said, answer };
            }
            await extraUsage("Checker", deciding || nudged ? "Gave no decision" : "Asked for a decision", answer);
            if (deciding || nudged) throw noVerdict();
            nudged = true;
            words = "End with the form, and with the line VERDICT: PASS or VERDICT: FAIL.";
            continue;
          }
          await extraUsage("Checker", "The AI stopped before finishing", answer);
          const patch = await interrupted(answer, true, checkpoint());
          if (deciding) throw noVerdict();
          if (answer.trouble.kind === "expired" || performance.now() >= deadline) continue;
          if (retried) throw Object.assign(new Error(answer.trouble.kind === "hang" ? "The checker gave no sign of life twice." : `The checker ended with an error twice: ${answer.error}`), { patch });
          retried = true;
          if (resumed && answer.ms < NO_START_MS) session = undefined;
          words = session ? "You were cut off. Go on from where you were and finish within the time remaining." : fresh;
        }
      } finally {
        await dropTree(clone, checkout);
      }
    }

    async function rounds() {
      let feedback = one.feedback;
      if (await merging()) await freshen(true);
      const firstHead = await commitAt(clone, `refs/remotes/origin/${project.base}`);
      for (;;) {
        active.throwIfAborted();
        const again = feedback || (await head()) === firstHead || !one.summary;
        if (again && !await step(async () => {
          if (await build(feedback) || one.head || (await quiet(tree, "diff", "--quiet", `refs/remotes/origin/${project.base}...HEAD`)) === undefined) return true;
          await report("stuck", { phase: "No change", reason: `The builder changed nothing. It says: ${one.summary}` });
          return false;
        })) return;
        active.throwIfAborted();
        await freshen();
        active.throwIfAborted();
        enter("Quick checks", "Runs the project's code checks");
        const base = `origin/${project.base}`;
        const history = { account, published: (sha) => hasCommit(project, sha) };
        const quick = await quickChecks(tree, base, project, { signal: job.stop.signal, watch: watch("checks"), env, history, home, failsAnyway });
        active.throwIfAborted();
        if (quick.stopped) throw new Leave("stopped");
        if (quick.problem) {
          await inspect(await head(), account);
          feedback = safeText(quick.problem);
          await report("failed", { reason: feedback, quick: true, patch: { feedback }, step: { who: "Quick checks", what: "Found something to repair", detail: feedback, bad: true } });
          continue;
        }
        if (quick.anyway) await report("noted", { step: { who: "Quick checks", what: "They fail on this computer without the change too, so GitHub decides" } });
        if (quick.broken) throw new Error(quick.broken);
        const changes = await git(tree, "diff", "--no-color", "--no-ext-diff", `${base}...HEAD`);
        const files = filesOf(changes);
        const { lane, why, deep, screen } = pickLane(files, { careful: project.careful, checks: project.checks, always: one.always });
        const { at: now, leaving } = await push();
        if (leaving.length > 0) throw new Error(`Nothing was sent to GitHub, because a key or a computer path would have left this computer: ${leaving.join(", ")}`);
        one.deep = deep;
        const sameLane = one.lane === lane;
        one.lane = lane;
        const holds = !again && one.checkedAt === now && one.verdict === "PASS";
        await report("pushed", { patch: { head: now, lane, why, deep, files: files.map(({ path }) => path).filter(Boolean), verdict: holds ? "PASS" : null }, step: sameLane ? undefined : { who: "Achentic", what: lane === "fast" ? `Fast lane: ${why}` : `Full lane: ${why}` } });
        if (lane === "fast" || holds) {
          await report("ready", { patch: {} });
          return;
        }
        if (await step(() => checkChange(screen, base, now))) return;
      }

      async function checkChange(screen, base, now) {
        const result = await check(({ port, look }) => say.checkerFirst(one, { port, look: screen && look, base, summary: one.summary }), now);
        const { answer } = result;
        one.checkedAt = now;
        one.checkSession = answer.session;
        const step = { who: "Checker", what: result.verdict === "PASS" ? "It works" : "Sent it back", detail: [result.checked, result.verdict === "FAIL" && result.problem, result.remarks && `Remarks: ${result.remarks}`].filter(Boolean).join("\n\n"), plain: result.plain, plainDraft: result.plainDraft, bad: result.verdict === "FAIL", ...usage(answer) };
        if (result.tldr) one.builtTldr = result.tldr;
        if (result.removed) one.removed = result.removed;
        const said = { verdict: result.verdict, remarks: result.remarks ?? null, checkSession: answer.session, checkClock: null, checkedAt: now, builderPlain: result.builderPlain, ...(result.tldr && { builtTldr: result.tldr }), ...(result.removed && { removed: result.removed }) };
        if (result.verdict === "PASS") {
          await report("ready", { patch: said, step });
          return true;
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

    const service = await look({ port: job.port + PORTS - 1, folder: scratch, watch: watch("browser") }).catch((error) => write(`no browser: ${error.message}`));
    job.look = service && job.port + PORTS - 1;
    try {
      if (one.job) {
        await fetched(clone, job.stop.signal);
        await step(async () => {
          const result = await check((place) => say.checkerRelease(one, place), one.commit);
          await report("checked", { outcome: { ok: result.verdict === "PASS", problem: result.problem, checked: result.checked, removals: say.releaseRemovals(result.answer.text) }, step: { who: "Checker", what: result.verdict === "PASS" ? "The small changes work together" : "Found a problem", ...usage(result.answer) } });
        });
      } else {
        await prepare();
        await rehearse();
        await rounds();
      }
    } catch (error) {
      await saveWork().catch(() => {});
      if (job.stop.signal.aborted && error.name === "AbortError") error = new Leave("stopped");
      if (error instanceof HubUnavailable) {
        write(`The hub is out of reach. Work is saved here: ${error.message}`);
      } else if (!(error instanceof Leave)) {
        write(error.stack);
        await hub.report({ request: one.id, claim: one.claim, kind: "stuck", phase: job.phase, reason: safeText(error.message), patch: error.patch, activity: job.activity });
      } else if (job.stop.signal.aborted) {
        if ((!draining || ending) && !one.pull) await savePush(false).catch(() => {});
        await hub.report({ request: one.id, claim: one.claim, kind: "paused", patch: error.patch, activity: job.activity });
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

  function begin({ request, project, addresses }) {
    const job = { one: request, project, addresses, port: freePort(), stop: new AbortController(), note: "Starts", phase: "Preparing", savedAt: request.head, saved: Date.now() };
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
    const reading = computer(home);
    const facts = { ...reading, installed, slots, ai: ai.kind, features: true, free: !lowRoom(reading) };
    const orders = await hub.ping({ ...facts, cpu: cpuUsed() ?? null, jobs: [...jobs.values()].map(({ one, note, detail, phase, heard, activity, finishing }) => ({ request: one.id, claim: one.claim, note, detail, phase, quiet: heard && Date.now() - heard, activity, finishing: Boolean(draining && finishing) })) });
    for (const { request, order } of orders) if (order !== "go on") jobs.get(request)?.stop.abort();
    for (const job of jobs.values()) {
      if (draining || Date.now() - job.saved < SAVE_MS || job.saving || !job.save) continue;
      job.saved = Date.now();
      job.saving = job.save().catch((error) => log(`${job.one.id}: ${error.message}`)).finally(() => (job.saving = undefined));
    }
    if (ending || draining) return false;
    claiming = hub.claim({ ...facts, active: [...jobs.keys()], fresh }).then(async (next) => {
      if (draining && next?.request) {
        await hub.report({ request: next.request.id, claim: next.request.claim, kind: "paused" });
        return;
      }
      return next;
    });
    const next = await claiming;
    fresh = false;
    if (ending || draining) return false;
    if (next?.update) {
      update?.(next.update).catch((error) => log(error.message));
      return false;
    }
    if (next) begin(next);
    return Boolean(next);
  }

  let prepared;
  const prepare = () => (prepared ??= (async () => {
    mkdirSync(running, { recursive: true });
    await endLeftovers(running, (file, text) => {
      const ticket = /^([\w-]+)-(?:builder|checker)\.json$/.exec(file)?.[1];
      if (!ticket) return;
      mkdirSync(join(home, "logs"), { recursive: true });
      appendFileSync(join(home, "logs", `${ticket}.log`), `${new Date().toISOString()} ${text}\n`);
    });
  })());

  async function start({ take = true } = {}) {
    await prepare();
    if (!take || ending) return;
    started = (async () => {
      let round = 0;
      while (!ending) {
        try {
          const took = await turn();
          if (!draining && round % 60 === 0) await clean();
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

  function drain(change) {
    draining = Promise.resolve().then(async () => {
      for (const job of jobs.values()) if (!job.finishing) job.stop.abort();
      await Promise.all([claiming?.catch(() => {}), ...[...jobs.values()].map((job) => job.done)]);
      if (!ending) await change();
    }).catch((error) => {
      draining = undefined;
      throw error;
    });
    return draining;
  }

  return { prepare, start, stop, drain, turn, jobs };
}
