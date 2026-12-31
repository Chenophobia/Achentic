#!/usr/bin/env node
// Drives mission control's page end to end in a real headless browser and
// writes evidence under .verify-evidence/. Run from the repository root:
//
//   node tools/verify/drive.mjs <loading|needs-you|arrival|tabs|done|overview|ticket|all>
//
// Every run is fully isolated: its own made-up home (a fresh mkdtemp'd demo
// home, built with mission-control/test/support/demo-home.mjs), its own free
// server port, its own headless Chrome on its own free devtools port and its
// own profile dir. Teardown happens in a finally even when a flow throws, so
// nothing is left behind. Most flows run once per entry in WIDTHS, each its
// own run at that width and height 900; a flow that names its own `sizes`
// (and optionally `touch: true`) on the exported function instead runs once,
// starting at its first size, and changes size itself as it goes. Two runs are
// under way at a time, because one after another takes longer than the ten
// minutes the orchestrator gives the whole check. Each result
// prints one line as it ends, `[<name>] PASS` or `[<name>] FAIL: <detail>`, flush left,
// which orchestrator/lib/checklist.mjs parses; a summary line follows. Exit is
// 0 only when every result passed.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rename, rm, readFile, writeFile, appendFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyDecisions } from "../../orchestrator/lib/decisions.mjs";
import { openState } from "../../orchestrator/lib/state.mjs";
import { buildDemoHome, startDemoTrackers } from "../../mission-control/test/support/demo-home.mjs";
import { CdpSession, trackViolations } from "./lib/cdp.mjs";
import { FlowFailure } from "./lib/expect.mjs";
import {
  findFreePort,
  startServer,
  stopServer,
  startChrome,
  stopChrome,
  openTab,
  closeTab,
  listTargets,
} from "./lib/harness.mjs";
import { FLOWS, WIDTHS } from "./flows.mjs";

const LANES = 2;
const FINE_MEMORY = { level: "fine", used: 10 * 1024 ** 3, total: 16 * 1024 ** 3, swapped: 1024 ** 3, cpu: 20, processes: [] };
const slugs = Object.keys(FLOWS);
const arg = process.argv[2];

if (!arg || (arg !== "all" && !slugs.includes(arg))) {
  console.error(`usage: node tools/verify/drive.mjs <${slugs.join("|")}|all>`);
  process.exit(1);
}

const runDir = mkdtempSync(join(tmpdir(), "mcv-"));
process.env.TMPDIR = runDir;
process.env.MAC_CHROMIUM_TMPDIR = runDir;
process.on("exit", () => rmSync(runDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));

const repoRoot = process.cwd();
const evidenceDir = join(repoRoot, ".verify-evidence");
await mkdir(evidenceDir, { recursive: true });

function makeLogger(name) {
  const logPath = join(evidenceDir, `${name}.log`);
  return {
    async reset() {
      await writeFile(logPath, "");
    },
    async log(line) {
      await appendFile(logPath, `[${new Date().toISOString()}] ${line}\n`);
    },
  };
}

async function openPulls(github, pulls) {
  const oid = (number) => String(number).padStart(40, "0");
  const path = (id) => `tickets/ready/${id}.md`;
  const list = pulls.map(({ number, id }) => ({ number, state: "OPEN", url: `https://github.com/demo/Learn-Japanese-Anki/pull/${number}`, baseRefName: "main", headRefOid: oid(number), files: [{ path: path(id), additions: 8, deletions: 0 }] }));
  const contents = Object.fromEntries(pulls.map(({ number, id, title }) => [`${oid(number)}:${path(id)}`, `# ${title}\n\n## Goal\n${title}, filed from another machine.\n`]));
  await writeFile(join(github, "prs.json"), JSON.stringify(list));
  await writeFile(join(github, "contents.json"), JSON.stringify(contents));
}

async function runOne(slug, name, width, height, touch) {
  const { log, reset } = makeLogger(name);
  await reset();
  await log(`flow ${slug} at ${width}x${height}${touch ? ", touch on" : ""}`);

  const root = await mkdtemp(join(tmpdir(), "mc-verify-home-"));
  const { home, claudeHome, lockDir, monitoringFile } = buildDemoHome(root);
  // Started before the server so a flow needing a real "new error" Needs-you
  // item sees it on the page's very first monitoring fetch, rather than
  // racing monitoring()'s own 30s cache of an earlier, tracker-less answer.
  let trackers = FLOWS[slug].needsTrackers ? await startDemoTrackers(monitoringFile) : undefined;
  await writeFile(join(lockDir, "pid"), "0");
  if (FLOWS[slug].errorMemory) await writeFile(join(home, "learn-japanese", "sensor-errors.json"), JSON.stringify(FLOWS[slug].errorMemory));

  const github = join(root, "github");
  await mkdir(github);
  if (FLOWS[slug].pulls) await openPulls(github, FLOWS[slug].pulls);
  const appPort = await findFreePort();
  const cdpPort = await findFreePort();
  const appUrl = `http://127.0.0.1:${appPort}`;
  const buildFile = join(root, "build-override.txt");
  const memoryFile = FLOWS[slug].realMemory ? undefined : join(root, "memory.json");
  if (memoryFile) await writeFile(memoryFile, JSON.stringify(FINE_MEMORY));
  await log(`app port ${appPort}, devtools port ${cdpPort}, home ${root}`);

  let server;
  let chrome;
  let tab;
  let cdp;
  try {
    server = await startServer({ port: appPort, home, claudeHome, repoRoot, buildFile, glitchtipToken: FLOWS[slug].needsTrackers ? "verify-token" : undefined, minFreeGb: FLOWS[slug].minFreeGb ?? 0.001, viewOnly: FLOWS[slug].viewOnly, memoryFile, github });
    await log("server ready");

    chrome = await startChrome(cdpPort);
    await log("chrome ready");

    tab = await openTab(cdpPort, "about:blank");
    cdp = new CdpSession(tab.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    const tracker = await trackViolations(cdp, { origin: appUrl });
    await cdp.setViewport(width, height, { touch });
    await cdp.navigate(`${appUrl}/`);
    await log("page loaded");

    const ctx = {
      cdp,
      width,
      height,
      sizes: FLOWS[slug].sizes,
      appUrl,
      log,
      screenshot: (label) => cdp.screenshot(join(evidenceDir, `${FLOWS[slug].prefix ?? name}-${label}.png`)),
      mutateHome: async (fn, appName = "learn-japanese", fileName = "state.json") => {
        const file = join(home, appName, fileName);
        await mkdir(join(home, appName), { recursive: true });
        const state = JSON.parse(await readFile(file, "utf8").catch(() => "{}"));
        await fn(state);
        await writeFile(`${file}.next`, JSON.stringify(state));
        await rename(`${file}.next`, file);
      },
      setDecision: async (appName, id, action, note = "") => {
        const dir = join(home, appName, "decisions");
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, `${id}.json`), JSON.stringify({ id, action, note, at: new Date().toISOString() }));
      },
      decide: () => applyDecisions({ repo: join(root, "work/learn-japanese"), base: "main" }, openState(join(home, "learn-japanese"))),
      headCommit: () => execFileSync("git", ["rev-parse", "HEAD"], { cwd: join(root, "work/learn-japanese"), encoding: "utf8" }).trim(),
      setRemoteName: (name) => {
        execFileSync("git", ["remote", "set-url", "origin", `git@github.com:demo/${name}.git`], {
          cwd: join(root, "work/learn-japanese"),
        });
      },
      setRun: async ({ waiting, appendLog, lock, appName = "learn-japanese" } = {}) => {
        const dir = join(home, appName);
        if (waiting === null) await rm(join(dir, "waiting.json"), { force: true });
        else if (waiting) await writeFile(join(dir, "waiting.json"), JSON.stringify(waiting));
        if (appendLog !== undefined) await appendFile(join(dir, "orchestrator.log"), `${appendLog}\n`);
        if (lock !== undefined) {
          const appLockDir = appName === "learn-japanese" ? lockDir : join(dir, "lock");
          await mkdir(appLockDir, { recursive: true });
          await writeFile(join(appLockDir, "pid"), String(lock));
        }
      },
      appendLiveStep: async (text) => {
        const tree = join(home, "learn-japanese", "worktrees", "LJA-7");
        const slug = tree.replace(/[^a-zA-Z0-9]/g, "-");
        const file = join(claudeHome, "projects", slug, "lja7-live.jsonl");
        const row = JSON.stringify({
          type: "assistant",
          timestamp: new Date().toISOString(),
          message: { role: "assistant", content: [{ type: "tool_use", id: `verify-${Date.now()}`, name: "Bash", input: { command: text } }], model: "claude-sonnet-5" },
        });
        await appendFile(file, `${row}\n`);
      },
      renumberIdea: async (appName, realId) => {
        const inboxDir = join(home, appName, "inbox");
        const [name] = await readdir(inboxDir);
        const body = (await readFile(join(inboxDir, name), "utf8")).trimEnd();
        await rm(join(inboxDir, name));
        const repoDir = join(root, "work", appName);
        await mkdir(join(repoDir, "tickets/ready"), { recursive: true });
        await writeFile(
          join(repoDir, "tickets/ready", `${realId}.md`),
          `${body}\n\n## Constraints\n- Do not edit gate or CI configuration.\n- Commit locally on the branch \`agent/${realId}\`. Do not push.\n`,
        );
      },
      mergeTicket: async (id) => {
        const cwd = join(root, "work/learn-japanese");
        const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
        const reportDir = join(cwd, "docs/work", id, "4-test");
        git("switch", "-q", `agent/${id}`);
        await mkdir(reportDir, { recursive: true });
        await writeFile(join(reportDir, "verdict.md"), "VERDICT: PASS\n");
        git("add", "-A");
        git("commit", "-q", "-m", `${id} verdict`);
        git("switch", "-q", "main");
        git("merge", "-q", "--no-ff", "-m", `Merge agent/${id}`, `agent/${id}`);
        return git("rev-parse", "--short", "HEAD");
      },
      setupPreview: async ({ local = false } = {}) => {
        const previewPort = await findFreePort();
        const serveScript = join(root, "preview-serve.mjs");
        await writeFile(
          serveScript,
          `import { execFileSync } from "node:child_process";\nimport { createServer } from "node:http";\nconst commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();\ncreateServer((_, res) => res.end(\`\${process.env.PREVIEW_TICKET} \${commit} ok\`)).listen(Number(process.env.PORT), process.env.HOST);\n`,
        );
        await writeFile(
          join(home, "learn-japanese", "preview.json"),
          JSON.stringify({ command: `node ${serveScript}`, port: previewPort, url: local ? undefined : "https://preview.example" }),
        );
        return { port: previewPort };
      },
      listTargets: () => listTargets(cdpPort),
      closeTarget: (targetId) => closeTab(cdpPort, targetId),
      setBuild: (value) => writeFile(buildFile, value),
      home,
      setMemory: (changes) => writeFile(memoryFile, changes === null ? "not a reading" : JSON.stringify({ ...FINE_MEMORY, ...changes })),
      evidence: (file, text) => writeFile(join(evidenceDir, file), text),
    };

    await FLOWS[slug](ctx);

    const violations = tracker.violations();
    if (violations.length > 0) throw new FlowFailure(`the page broke the host/console rule: ${violations.join("; ")}`);

    await log("PASS");
    return { name, ok: true };
  } catch (err) {
    const reason = err instanceof FlowFailure ? err.message : err?.message ?? String(err);
    await log(`FAIL: ${err?.stack ?? reason}`);
    return { name, ok: false, reason };
  } finally {
    if (tab) await closeTab(cdpPort, tab.id);
    cdp?.close();
    await stopChrome(chrome);
    // The preview flow's second tab asks the server to start a preview, which
    // spawns a detached child that outlives the server. Kill its process group
    // by the pid the server recorded, so no stray server is left listening.
    try {
      const { pid } = JSON.parse(await readFile(join(home, "learn-japanese", "preview-running.json"), "utf8"));
      if (pid) {
        try {
          process.kill(-pid, "SIGTERM");
        } catch {
          process.kill(pid, "SIGTERM");
        }
      }
    } catch {
      // no preview was started, or it left no record; nothing to stop
    }
    trackers?.close();
    stopServer(server);
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    await log("torn down");
  }
}

const waiting = (arg === "all" ? slugs : [arg]).flatMap((slug) => {
  const ownSizes = FLOWS[slug].sizes;
  return ownSizes
    ? [{ slug, name: slug, width: ownSizes[0][0], height: ownSizes[0][1], touch: Boolean(FLOWS[slug].touch) }]
    : WIDTHS.map((width) => ({ slug, name: `${slug}-${width}`, width, height: 900, touch: false }));
});
const results = [];

async function lane() {
  for (let run = waiting.shift(); run; run = waiting.shift()) {
    const result = await runOne(run.slug, run.name, run.width, run.height, run.touch);
    results.push(result);
    if (result.ok) console.log(`[${result.name}] PASS`);
    else console.log(`[${result.name}] FAIL: ${result.reason}`);
  }
}

await Promise.all(Array.from({ length: LANES }, lane));

const failed = results.filter((result) => !result.ok).length;
if (failed === 0) console.log(`drive: ${results.length} flow(s) passed`);
else console.log(`drive: ${failed} of ${results.length} flow(s) failed`);

process.exit(failed === 0 ? 0 : 1);
