// Starts and stops the one mission-control server and the one headless Chrome a
// (flow, width) run needs. Everything here is started by the caller and stopped
// by the caller — never kill by process name, only by the handle returned below.
// Adapted from examples/tiny-notes with two differences this tool requires: the
// server is mission control (driven by ACHENTIC_* env, a GET / readiness probe)
// and Chrome is launched with its sound muted.

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { waitForHttp, sleep } from "./cdp.mjs";

const CHROME_BIN =
  process.env.CHROME_BIN ??
  (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : "/usr/bin/google-chrome");
const CI_FLAGS = process.env.CI ? ["--no-sandbox", "--disable-dev-shm-usage"] : [];

const started = [];
process.on("exit", () => started.forEach((proc) => proc.kill("SIGKILL")));

function start(command, args, options) {
  const proc = spawn(command, args, options);
  started.push(proc);
  return proc;
}

export async function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

export async function startServer({ port, home, claudeHome, repoRoot, buildFile, glitchtipToken, minFreeGb, viewOnly, memoryFile, github }) {
  const env = { ...process.env, ACHENTIC_HOME: home, CLAUDE_CONFIG_DIR: claudeHome, ACHENTIC_MC_PORT: String(port), ACHENTIC_MC_HOST: "127.0.0.1", ACHENTIC_MIN_FREE_GB: String(minFreeGb) };
  env.ACHENTIC_MC_TOKEN = "";
  env.ACHENTIC_MC_HOLD_TOTAL = "1";
  env.ACHENTIC_GH_BIN = join(repoRoot, "orchestrator/test/fake-gh.mjs");
  env.FAKE_GH = github;
  env.ACHENTIC_MC_VIEW_ONLY = viewOnly ? "1" : "";
  if (glitchtipToken) env.ACHENTIC_GLITCHTIP_TOKEN = glitchtipToken;
  else delete env.ACHENTIC_GLITCHTIP_TOKEN;
  if (buildFile) env.ACHENTIC_MC_BUILD_FILE = buildFile;
  else delete env.ACHENTIC_MC_BUILD_FILE;
  if (memoryFile) env.ACHENTIC_MC_MEMORY_FILE = memoryFile;
  else delete env.ACHENTIC_MC_MEMORY_FILE;
  const proc = start(process.execPath, ["mission-control/server.mjs"], {
    cwd: repoRoot,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  proc.stdout.on("data", (d) => (out += d));
  proc.stderr.on("data", (d) => (out += d));
  proc.on("error", (err) => {
    out += `\n[spawn error] ${err.message}\n`;
  });
  try {
    await waitForHttp(`http://127.0.0.1:${port}/`, 15000);
  } catch (err) {
    proc.kill();
    throw new Error(`mission control on port ${port} never answered: ${err.message}\n--- server output ---\n${out}`);
  }
  return { proc, getOutput: () => out };
}

export function stopServer(handle) {
  if (!handle) return;
  handle.proc.kill();
}

// Chrome's cold start on a busy machine sometimes misses the devtools deadline.
// That is the machine, not the app, so try once more before failing.
export async function startChrome(cdpPort) {
  try {
    return await launchChrome(cdpPort);
  } catch (err) {
    console.error(`chrome did not start, retrying once: ${err.message}`);
    return launchChrome(cdpPort);
  }
}

async function launchChrome(cdpPort) {
  const userDataDir = await mkdtemp(join(tmpdir(), "mc-verify-chrome-"));
  const proc = start(
    CHROME_BIN,
    [
      "--headless=new",
      ...CI_FLAGS,
      "--mute-audio",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-component-update",
      "--disable-features=MacAppCodeSignClone",
      "--hide-scrollbars",
      `--remote-debugging-port=${cdpPort}`,
      "--remote-debugging-address=127.0.0.1",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let spawnError = "";
  proc.on("error", (err) => {
    spawnError = ` (${err.message})`;
  });
  try {
    await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`, 15000);
  } catch (err) {
    // Wait for the slow Chrome to be gone before giving up on it. Left alive, it
    // can still take the port, answer the retry's readiness check and then exit,
    // which fails the flow on its first request.
    const exited = new Promise((resolve) => proc.once("exit", resolve));
    proc.kill("SIGKILL");
    await Promise.race([exited, sleep(5000)]);
    await rm(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    throw new Error(`chrome devtools on port ${cdpPort} never answered: ${err.message}${spawnError}`);
  }
  return { proc, userDataDir };
}

export async function stopChrome(handle) {
  if (!handle) return;
  const exited = new Promise((resolve) => handle.proc.once("exit", resolve));
  handle.proc.kill();
  await Promise.race([exited, sleep(2000)]);
  // Chrome's helper processes can outlive the main one and keep writing to the
  // profile dir, so removal is retried. A leftover temp dir says nothing about
  // the app: warn and move on rather than fail the flow.
  try {
    await rm(handle.userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (err) {
    console.error(`warning: could not remove chrome profile ${handle.userDataDir}: ${err.message}`);
  }
}

export async function openTab(cdpPort, url) {
  const res = await fetch(`http://127.0.0.1:${cdpPort}/json/new?${encodeURIComponent(url)}`, { method: "PUT" });
  if (!res.ok) throw new Error(`failed to open tab for ${url}: HTTP ${res.status}`);
  return res.json();
}

export async function closeTab(cdpPort, tabId) {
  try {
    await fetch(`http://127.0.0.1:${cdpPort}/json/close/${tabId}`);
  } catch {
    // best effort; the chrome process is about to be killed anyway
  }
}

// Lists every target Chrome currently holds (one entry per open tab/page), each
// with its id, type, url and webSocketDebuggerUrl. Used to spot a tab a link
// opened in a new target, which a click on an <a target="_blank"> creates rather
// than navigating the page it was clicked from.
export async function listTargets(cdpPort) {
  const res = await fetch(`http://127.0.0.1:${cdpPort}/json`);
  if (!res.ok) throw new Error(`failed to list targets: HTTP ${res.status}`);
  return res.json();
}
