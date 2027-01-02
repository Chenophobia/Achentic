import { fork } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readJson, writeJson } from "./files.mjs";
import { git, quiet } from "./git.mjs";
import { sleep } from "./run.mjs";

export const PROGRAM = fileURLToPath(new URL("../achentic.mjs", import.meta.url));
export const PORT = 4410;
export const switchFile = (home) => join(home, "versions", "switch.json");
export const treeFor = (home, commit) => join(home, "versions", commit);
const MINUTE = 60_000;

export async function runningPage(port, commit) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/state`, { headers: { "x-achentic-refresh": "1" }, signal: AbortSignal.timeout(1_000) });
    return response.ok && (await response.json()).achentic?.commit === commit;
  } catch {
    return false;
  }
}

export function launch(program, what, env, trial = false) {
  const child = fork(program, [what], { env, stdio: ["ignore", "inherit", trial ? "pipe" : "inherit", "ipc"], windowsHide: true });
  let errors = "";
  child.stderr?.setEncoding("utf8").on("data", (chunk) => (errors = (errors + chunk).slice(-8_000)));
  let ready;
  const alive = new Promise((resolve) => {
    child.once("error", (error) => resolve(error.message));
    child.once("close", (code, signal) => {
      const error = errors.split("\n").find((line) => /^\w*Error:/.test(line)) ?? errors.trim().split("\n").at(-1);
      resolve(`it exited (${signal ?? code})${error ? `: ${error.trim()}` : ""}`);
    });
  });
  const started = new Promise((resolve) => (ready = resolve));
  child.on("message", (message) => {
    if (message.ready) ready(message.port ?? true);
  });
  const send = (message) => {
    if (child.connected) child.send(message, () => {});
  };
  return { child, send, alive, started };
}

export async function readyWithin(process, commit, ms, expectedPort) {
  const deadline = Date.now() + ms;
  const timeout = "mission control did not answer in time";
  let done = false;
  const check = (async () => {
    const port = await process.started;
    if (expectedPort !== undefined && port !== expectedPort) return `mission control opened on the wrong port (${port})`;
    if (port === true) return true;
    while (!done && Date.now() < deadline) {
      if (await runningPage(port, commit)) return true;
      await sleep(200);
    }
    return timeout;
  })();
  let timer;
  try {
    return await Promise.race([check, process.alive, new Promise((resolve) => (timer = setTimeout(() => resolve(timeout), ms)))]);
  } finally {
    done = true;
    clearTimeout(timer);
  }
}

export async function supervise({ home, what, program = PROGRAM, within = MINUTE, again = 2_000, signal, port = what === "hub" ? Number(process.env.ACHENTIC_PORT) || PORT : undefined }) {
  const file = switchFile(home);
  const state = readJson(file, undefined) ?? { current: await installed(program) };
  const original = state.original ??= state.current.commit;
  const save = () => writeJson(file, state);
  const finish = (why) => {
    state.result = { ...state.pending, why, at: Date.now() };
    if (!why) {
      state.current = state.pending.target;
      state.released = true;
    }
    delete state.pending;
    save();
  };
  if (state.pending) finish("The supervisor restarted during the switch.");
  save();
  let child;
  let ending = false;
  const stop = () => {
    ending = true;
    child?.send({ stop: true });
  };
  const signals = ["SIGTERM", "SIGINT", "SIGHUP"];
  for (const name of signals) process.on(name, stop);
  if (signal?.aborted) stop();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    while (!ending) {
      const target = state.pending?.target ?? state.current;
      const entry = target.commit === original ? program : join(treeFor(home, target.commit), "achentic.mjs");
      child = launch(entry, what, { ...process.env, ACHENTIC_HUB_HOME: home, ACHENTIC_RUNNING: JSON.stringify(target) }, Boolean(state.pending));
      if (state.pending) {
        const answer = await readyWithin(child, target.commit, within, port);
        if (answer !== true) {
          child.child.kill("SIGKILL");
          await child.alive;
          finish(answer);
          continue;
        }
        finish();
        child.child.stderr?.pipe(process.stderr, { end: false });
      }
      child.child.on("message", ({ change }) => {
        if (!change || ending || state.pending || !/^[0-9a-f]{40}$/.test(change.target?.commit ?? "")) return;
        state.pending = change;
        save();
        child.send({ stop: true });
      });
      child.send(ending ? { stop: true } : { confirmed: true });
      await child.alive;
      if (!state.pending && !ending) await sleep(again);
    }
  } finally {
    for (const name of signals) process.off(name, stop);
    signal?.removeEventListener("abort", stop);
  }
}

async function installed(program) {
  const folder = dirname(program);
  const commit = await git(folder, "rev-parse", "HEAD");
  return { commit, version: (await quiet(folder, "describe", "--exact-match", "--tags", "HEAD"))?.replace(/^v/, "") ?? commit.slice(0, 7) };
}
