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
import { createHub } from "./hub.mjs";
import { localLine, remoteLine } from "./line.mjs";
import { createReleases } from "./release.mjs";
import { createPage } from "./server.mjs";
import { createWatch } from "./watch.mjs";
import { createWorker } from "./worker.mjs";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const LOG_BYTES = 5_000_000;
export const PORT = 4410;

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

export const computerOf = (home) => ({ ai: { kind: "claude" }, slots: 2, ...readJson(join(home, "computer.json"), {}) });

export async function startHub({ home, env = process.env, log = logTo(home), github = createGithub(), door = doorFrom(env), port = Number(env.ACHENTIC_PORT) || PORT, host = "::", workers = true }) {
  let bot;
  const alerts = createAlerts({ env, page: env.ACHENTIC_PAGE, viaBot: (...args) => bot?.send(...args) });
  const tell = (project, message) => alerts.send(project, message).catch((error) => log(error.message));
  const copies = createCopies({ home, log, tell });
  const hub = createHub({ home, github, alerts, log, onChange: () => bot?.update(), onMerged: (project) => copies.follow(project).catch((error) => log(error.message)) });
  const releases = createReleases({ home, hub, github, copies, alerts, log });
  const page = createPage({ home, hub, door, releases, copies, log });
  const open = await page.listen(port, host);
  const { ai, slots } = computerOf(home);
  const worker = createWorker({ home, hub: localLine(hub, "mac-mini"), ai, slots, log });
  bot = createDiscordBot({ env, hub, log });
  await worker.start({ take: workers });
  const watch = createWatch({ hub, alerts, env, log });
  const projects = () => Object.keys(hub.store.projects.value).map(hub.project);

  async function askedByBranch() {
    for (const project of projects().filter((one) => one.repo)) {
      for (const { branch, sha, text } of await github.asked(project)) {
        hub.add({ project: project.id, text, source: `${project.repo}@${sha}` });
        await github.dropBranch(project, branch);
      }
    }
  }

  const timers = [
    every(20 * SECOND, hub.look, log),
    every(MINUTE, askedByBranch, log),
    every(MINUTE, watch.live, log),
    every(MINUTE, watch.numbers, log),
    every(5 * MINUTE, watch.errors, log),
    every(MINUTE, () => Promise.all(projects().map((project) => copies.follow(project))), log),
    every(5 * MINUTE, () => Promise.all(projects().map((project) => releases.look(project))), log),
  ];
  log(`mission control is open on port ${open}. ${await door.words()}`);

  async function stop() {
    bot?.stop();
    for (const timer of timers) clearInterval(timer);
    page.close();
    await Promise.all([worker.stop(), copies.stop()]);
  }
  return { hub, releases, copies, worker, port: open, stop };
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

export async function startHelper({ home, log = logTo(home) }) {
  const { ai, slots, hub: url } = computerOf(home);
  const line = lineFrom(home);
  const worker = createWorker({ home, hub: line, ai, slots, log });
  await worker.start();
  log(`${line.name} takes requests from ${url}`);
  return worker;
}
