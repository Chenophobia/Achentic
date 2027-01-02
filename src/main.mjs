import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { join } from "node:path";
import { createAlerts } from "./alerts.mjs";
import { createCopies } from "./copies.mjs";
import { createDiscordBot } from "./discord.mjs";
import { doorFrom } from "./door.mjs";
import { readJson, writeJson } from "./files.mjs";
import { createGithub } from "./github.mjs";
import { cloneOf, fetched } from "./git.mjs";
import { createHub } from "./hub.mjs";
import { localLine, remoteLine } from "./line.mjs";
import { hubNumbers } from "./numbers.mjs";
import { createReleases, SELF, SELF_PROJECT, versionTree } from "./release.mjs";
import { createPage } from "./server.mjs";
import { PORT, switchFile } from "./supervise.mjs";
import { createWatch } from "./watch.mjs";
import { createWorker } from "./worker.mjs";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const LOG_BYTES = 5_000_000;
export { PORT };

export function logTo(home) {
  const file = join(home, "logs", "achentic.log");
  mkdirSync(join(home, "logs"), { recursive: true });
  return (text) => {
    appendFileSync(file, `${new Date().toISOString()} ${text}\n`);
    if (statSync(file).size > LOG_BYTES) renameSync(file, `${file}.old`);
  };
}

function every(ms, work, log) {
  let busy = false;
  const turn = async () => {
    if (busy) return;
    busy = true;
    await work().catch((error) => log(error.message));
    busy = false;
  };
  turn();
  return setInterval(turn, ms);
}

export const computerOf = (home) => ({ ai: { kind: "claude" }, ...readJson(join(home, "computer.json"), {}) });

export async function startHub({ home, env = process.env, log = logTo(home), github = createGithub(), door = doorFrom(env), port = Number(env.ACHENTIC_PORT) || PORT, host = "::", workers = true, self, smoke }) {
  let bot;
  const alerts = createAlerts({ env, page: env.ACHENTIC_PAGE, viaBot: (...args) => bot?.send(...args) });
  const tell = (project, message) => alerts.send(project, message).catch((error) => log(error.message));
  const copies = createCopies({ home, log, tell });
  const ownProject = self && { ...SELF_PROJECT, live: { url: env.ACHENTIC_PAGE ?? `http://127.0.0.1:${port}/` } };
  let state;
  const hub = createHub({ home, github, alerts, log, ownProject, target: () => state?.released ? state.current : undefined, onChange: () => bot?.update(), onMerged: (project) => copies.follow(project).catch((error) => log(error.message)) });
  bot = createDiscordBot({ env, hub, log, active: false });
  const { ai, slots } = computerOf(home);
  const worker = createWorker({ home, hub: localLine(hub, "mac-mini"), ai, slots, log, installed: self?.installed });
  const releases = createReleases({ home, hub, github, copies, alerts, self, log, drain: worker.drain });
  const ownNumbers = hubNumbers(SELF, self?.installed?.version ?? self?.installed?.commit);
  const page = createPage({ home, hub, door, releases, copies, log, ownNumbers, installed: self?.installed, notice: (id) => id === SELF && state?.result?.why ? `The previous version is running again. ${state.result.why}` : undefined });
  const open = await page.listen(port, host);
  if (!smoke) await worker.prepare();
  const watch = createWatch({ home, hub, releases, alerts, env, log, ownNumbers });
  let collecting;
  const numbers = () => (collecting ??= watch.numbers().finally(() => (collecting = undefined)));
  const projects = () => Object.keys(hub.store.projects.value).map(hub.project);

  async function askedByBranch() {
    for (const project of projects().filter((one) => one.repo)) {
      for (const { branch, sha, text } of await github.asked(project)) {
        hub.add({ project: project.id, text, source: `${project.repo}@${sha}` });
        await github.dropBranch(project, branch);
      }
    }
  }

  const timers = [];
  async function activate() {
    if (self) {
      state = readJson(switchFile(home));
      releases.recover(state);
      if (!workers) hub.claim("mac-mini", { ai: ai.kind, slots, installed: self.installed, free: false });
    }
    bot.start();
    worker.start({ take: workers });
    timers.push(
      every(20 * SECOND, hub.look, log),
      every(MINUTE, askedByBranch, log),
      every(MINUTE, watch.live, log),
      every(MINUTE, watch.disk, log),
      every(MINUTE, numbers, log),
      every(5 * MINUTE, watch.errors, log),
      every(MINUTE, () => Promise.all(projects().map((project) => copies.follow(project))), log),
      every(5 * MINUTE, () => Promise.all(projects().map((project) => releases.look(project))), log),
    );
    log(`mission control is open on port ${open}. ${await door.words()}`);
  }

  async function stop() {
    bot?.stop();
    for (const timer of timers) clearInterval(timer);
    await Promise.all([worker.stop(), copies.stop()]);
    page.close();
    await collecting;
    await watch.numbers({ onlyOwn: true });
  }
  if (!self && !smoke) await activate();
  return { hub, releases, copies, worker, port: open, stop, activate };
}

export function lineFrom(home) {
  const { name = hostname(), hub: url } = computerOf(home);
  if (!url) throw new Error("Say where the hub is: node achentic.mjs computer --hub http://<its Tailscale name>:4410");
  const file = join(home, "private", "hub-key.json");
  const held = readJson(file, {});
  const key = held.key ?? randomBytes(32).toString("base64url");
  if (!held.key) writeJson(file, { key });
  return remoteLine({ url, key, name });
}

export async function startHelper({ home, self, log = logTo(home) }) {
  const { ai, slots, hub: url } = computerOf(home);
  const line = lineFrom(home);
  let last;
  async function update(target) {
    if (!/^[0-9a-f]{40}$/.test(target.commit)) return;
    const failed = readJson(switchFile(home))?.result;
    const previous = last?.target.commit === target.commit ? last : failed?.why && failed.target.commit === target.commit ? failed : undefined;
    if (previous && Date.now() - previous.at < MINUTE) return;
    last = { target, at: Date.now() };
    await worker.drain(async () => {
      const clone = await cloneOf(home, { ...SELF_PROJECT, id: SELF }, () => undefined);
      await fetched(clone);
      await versionTree(home, clone, target.commit);
      self.change({ target });
    });
  }
  const worker = createWorker({ home, hub: line, ai, slots, log, installed: self?.installed, update: self && update });
  await worker.prepare();
  function activate() {
    worker.start();
    log(`${line.name} takes requests from ${url}`);
  }
  if (!self) activate();
  return { ...worker, activate };
}
