#!/usr/bin/env node
import { noteNo, readLimit, readingLines } from "./lib/ticketlog.mjs";
import { existsSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { beat } from "./lib/heartbeat.mjs";
import { billedOn, effortProblem, outputFile, roleEfforts } from "./lib/models.mjs";
import { stopWatching } from "./lib/memory.mjs";
import { held, inboxAdditions, inboxIdeas, parked, queue, recover, runAll, runOnce, tidyUp } from "./lib/pipeline.mjs";
import { applyDecisions, request, resume, sendBack } from "./lib/decisions.mjs";
import { acceptList, boardLines, draftList, featureBoard } from "./lib/features.mjs";
import { freeOf, lowSpace, minFreeGb, shortage, warnFreeGb } from "./lib/disk.mjs";
import { ALLOW_LOG, rejectsLog } from "./lib/docs.mjs";
import { GONE_MS, endRest, halt, mirror, noteDescendants, watchCheckout } from "./lib/proc.mjs";
import { publish, syncBase } from "./lib/publish.mjs";
import { RELEASE_USAGE, release as releaseVersion, releaseArgs } from "./lib/release.mjs";
import { review } from "./lib/review.mjs";
import { checkProject } from "./lib/security.mjs";
import { logLeftover, whoseTurn } from "./lib/ship.mjs";
import { inLine, lineWords } from "./lib/turn.mjs";
import { sizeWords, tidy, tidyReport } from "./lib/tidy.mjs";
import { openState } from "./lib/state.mjs";
import { movePages, moveRecords } from "./lib/move.mjs";
import { ask, notesRoot } from "../sensors/lib/notes.mjs";
import { hasMoved } from "../sensors/lib/log.mjs";
import { reservePort, setLimit, workerBoard } from "./lib/workers.mjs";
import { listApps } from "../mission-control/lib/data.mjs";
import { askLive, listed, releaseStatus } from "./lib/versions.mjs";
import { reportWaits, waitLines, waitsOf } from "./lib/waits.mjs";
import { filedRecord, isJudged } from "../sensors/lib/tickets.mjs";
import { levelFiled } from "./lib/filed.mjs";
import { moveUp, pause, readOrder, resume as unpause } from "./lib/order.mjs";
import { answerQuestion } from "./lib/question.mjs";

const MINUTE = 60_000;
const OWN_CHECKOUT = realpathSync(join(dirname(fileURLToPath(import.meta.url)), ".."));
const USAGE = `usage: orchestrator.mjs <run [--all]|status|waits|security|decide|review|tidy [--dry-run]|features [--draft|--accept]|move-records [--yes]|move-pages [--yes]|retry <ticket-id> [--keep] [--note <text>]|cancel <ticket-id>|answer <subject>|${RELEASE_USAGE}> --repo <path>
       orchestrator.mjs limits [total <n>|<project> <n>]
       orchestrator.mjs <pause|resume> <all|project|project/ticket|project/epic>...
       orchestrator.mjs move-up <project>/<ticket> [--both]`;
const ROOT = () => process.env.ACHENTIC_HOME ?? join(homedir(), ".achentic");

function number(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function read(file) {
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function configFor(repo) {
  const env = process.env;
  const home = join(ROOT(), basename(repo));
  const last = parsed(read(join(home, "orchestrator.json")));
  const publishRaw = env.ACHENTIC_PUBLISH ?? last.publish;
  return {
    repo,
    home,
    tryRoot: env.CLAUDE_CODE_TMPDIR || "/tmp",
    minFreeGb: minFreeGb(),
    warnFreeGb: warnFreeGb(),
    claudeHome: env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"),
    keepOutputsDays: number("ACHENTIC_KEEP_OUTPUTS_DAYS", 7),
    tidyDocker: env.ACHENTIC_TIDY_DOCKER !== "off",
    dockerBin: env.ACHENTIC_DOCKER_BIN ?? "docker",
    previewRoot: tmpdir(),
    base: env.ACHENTIC_BASE ?? last.base ?? "main",
    gates: env.ACHENTIC_GATES ?? last.gates ?? "sh scripts/gates.sh",
    round: env.ACHENTIC_ROUND,
    quick: env.ACHENTIC_QUICK,
    publishRaw,
    publish: publishRaw === undefined || publishRaw === "off" ? undefined : publishRaw,
    merge: (env.ACHENTIC_MERGE ?? last.merge) === "pr" ? "pr" : "local",
    checkRaw: env.ACHENTIC_CHECK ?? last.check,
    claudeBin: env.ACHENTIC_CLAUDE_BIN ?? "claude",
    builderModel: env.ACHENTIC_BUILDER_MODEL,
    verifierModel: env.ACHENTIC_VERIFIER_MODEL,
    docsModel: env.ACHENTIC_DOCS_MODEL,
    docsMaxUsd: number("ACHENTIC_DOCS_MAX_USD", 5),
    docsTimeoutMs: number("ACHENTIC_DOCS_MINUTES", 20) * MINUTE,
    arenaModel: env.ACHENTIC_ARENA_MODEL,
    judgeModel: env.ACHENTIC_JUDGE_MODEL,
    arenaLenses: env.ACHENTIC_ARENA_LENSES?.split(",").map((name) => name.trim()).filter(Boolean),
    routerModel: env.ACHENTIC_ROUTER_MODEL,
    effort: roleEfforts(env),
    arenaAuto: env.ACHENTIC_ARENA_AUTO === "1",
    lessons: join(ROOT(), "lessons.md"),
    arenaCritique: env.ACHENTIC_ARENA_CRITIQUE !== "0",
    arenaMaxUsd: number("ACHENTIC_ARENA_MAX_USD"),
    arenaTimeoutMs: number("ACHENTIC_ARENA_MINUTES", 0) * MINUTE || undefined,
    sandbox: env.ACHENTIC_SANDBOX === "1",
    autoMerge: env.ACHENTIC_AUTO_MERGE === "notes" ? "notes" : env.ACHENTIC_AUTO_MERGE === "1",
    pauseMs: number("ACHENTIC_PAUSE_MINUTES", 30) * MINUTE,
    maxPauses: number("ACHENTIC_MAX_PAUSES", 12),
    prWaitMs: number("ACHENTIC_PR_WAIT_MINUTES", 60) * MINUTE,
    prStuckMs: number("ACHENTIC_PR_STUCK_MINUTES", 10) * MINUTE,
    prReview: env.ACHENTIC_PR_REVIEW === "1",
    ghBin: env.ACHENTIC_GH_BIN ?? "gh",
    parallel: Math.floor(number("ACHENTIC_PARALLEL", 1)),
    portBase: Math.floor(number("ACHENTIC_PORT_BASE", 4510)),
    portBlock: 10,
    livePollMs: number("ACHENTIC_LIVE_POLL_MS", 5000),
    treeSetup: env.ACHENTIC_TREE_SETUP,
    dailyCap: number("ACHENTIC_DAILY_CAP", 3),
    buildMaxUsd: number("ACHENTIC_BUILD_MAX_USD", 25),
    verdictMaxUsd: number("ACHENTIC_VERDICT_MAX_USD", 8),
    maxAttempts: number("ACHENTIC_MAX_ATTEMPTS", 3),
    notesPollMs: number("ACHENTIC_NOTES_POLL_MS", 30_000),
    buildTimeoutMs: number("ACHENTIC_BUILD_MINUTES", 60) * MINUTE,
    verdictTimeoutMs: number("ACHENTIC_VERDICT_MINUTES", 30) * MINUTE,
    gatesTimeoutMs: number("ACHENTIC_GATES_MINUTES", 10) * MINUTE,
    commandMemoryGb: number("ACHENTIC_COMMAND_MEMORY_GB", 4),
  };
}

function lastRuns(dir) {
  const runs = read(join(dir, "runs.jsonl")).split("\n").map(parsed);
  return [["builder", /^builder/], ["reviewer", /^verifier$/]].flatMap(([who, role]) => {
    const run = runs.findLast((one) => role.test(one.role));
    return run === undefined ? [] : [`last ${who} run: ${billedOn(run, parsed(read(outputFile(dir, run))))} (${run.ticket})`];
  });
}

function reserveOwnPort(config) {
  const wanted = Number(process.env.ACHENTIC_MC_PORT);
  if (wanted) process.env.ACHENTIC_MC_PORT = String(reservePort(dirname(config.home), { app: basename(config.home), pid: process.pid, wanted }));
}

function limitLines(root, apps) {
  const { total, projects, notice } = workerBoard(root, apps);
  const workers = total.set ? `${total.busy} of ${total.value} workers in use` : `not set, ${total.busy} workers in use`;
  const paused = (held) => (held ? ", paused" : "");
  const stopped = total.set && total.value === 0;
  return [
    `total: ${workers}${paused(stopped)}`,
    ...projects.map((one) => `${one.name}: ${one.cap} ${total.set ? "agents" : "tickets at once"}, ${one.working} at work${one.set ? "" : " (not set)"}${paused(one.paused || stopped)}`),
    ...(notice === undefined ? [] : [notice]),
  ];
}

function limits([name, value, ...more]) {
  const root = ROOT();
  const apps = listApps(root);
  if (name !== undefined) {
    if (value === undefined || more.length > 0) throw new Error(USAGE);
    if (name !== "total" && !apps.some((app) => app.name === name)) throw new Error(`There is no project called ${name}. The projects are: ${apps.map((app) => app.name).join(", ") || "none yet"}.`);
    setLimit(root, name, value.trim() === "" ? NaN : Number(value), { apps });
  }
  for (const line of limitLines(root, apps)) console.log(line);
}

function steer(action, args) {
  const root = ROOT();
  if (action === "move-up") {
    const [name, ...more] = args.filter((arg) => arg !== "--both");
    const [app, id] = String(name).split("/");
    if (id === undefined || more.length > 0) throw new Error(USAGE);
    return console.log(`moved up: ${moveUp(root, app, id, { both: args.includes("--both") }).join(", ")}`);
  }
  (action === "pause" ? pause : unpause)(root, args);
  console.log(`paused: ${readOrder(root).paused.join(", ") || "nothing"}`);
}

function versionLine({ unknown, version, deploys }) {
  if (unknown) return `not known what is live: ${unknown}`;
  if (!version) return "none yet";
  return `${version} ${deploys ? "is live" : "released"}`;
}

async function status(config, state) {
  console.log(`repo: ${config.repo}`);
  console.log(`started today: ${state.startedToday()} of ${config.dailyCap}`);
  console.log(`ready: ${queue(config, state).join(", ") || "none"}`);
  for (const { id, why } of parked(config, state)) console.log(`${id}: ${why}`);
  for (const line of limitLines(dirname(config.home), [{ name: basename(config.home), dir: config.home }])) console.log(line);
  const released = releaseStatus(config.repo, config.home, config.base, await askLive(config.repo, config.home));
  const [takenBack, waiting] = [true, false].map((back) => released.waiting.filter((one) => one.takenBack === back)).map(listed);
  console.log(`version: ${versionLine(released)}`);
  console.log(`waiting for the next release: ${waiting || "nothing"}`);
  if (takenBack) console.log(`taken back: ${takenBack}`);
  if (!hasMoved(config.repo) && rejectsLog(config.repo)) console.log(`needs you: ${ALLOW_LOG}`);
  const { away } = hasMoved(config.repo) && notesRoot() !== undefined ? await ask(config.home, { op: "look" }) : {};
  if (away) console.log(`notes folder: ${away}; new tickets and releases wait`);
  for (const line of lastRuns(state.dir)) console.log(line);
  console.log(`free on the disk: ${freeOf(state.dir, config)} GB`);
  const low = shortage(state.dir, config) ?? lowSpace(state.dir, config);
  if (low) console.log(`warning: ${low}`);
  for (const line of readingLines(state.dir, readLimit(process.env))) console.log(line);
  for (const line of tidyReport(config, state)) console.log(line);
  for (const idea of inboxIdeas(config, state)) console.log(`${idea.id}: idea — ${idea.title}`);
  for (const addition of inboxAdditions(config, state)) console.log(`${addition.id}: addition: ${addition.title}`);
  const views = waitsOf(config.repo, { home: state.dir, states: state.tickets });
  for (const { id, on } of held(config, state)) {
    console.log(`${id}: waiting for ${on.join(", ")} to be merged`);
    for (const line of waitLines(id, views.get(id))) console.log(line);
  }
  for (const [id, entry] of Object.entries(state.tickets)) {
    if (inLine(entry)) {
      console.log(`${id}: ${lineWords(id, whoseTurn(config, state))}`);
      continue;
    }
    if (entry.status === "merging") {
      const stuck = entry.stuck ? `. ${entry.stuck.text}, since ${new Date(entry.stuck.since).toLocaleString("sv-SE").slice(0, 16)}` : "";
      console.log(`${id}: merging in pull request #${entry.pr?.number}${stuck}`);
      continue;
    }
    const detail = entry.reason ? entry.reason.split("\n")[0] : (entry.verdict ?? "");
    const merged = entry.status === "review" && isJudged(config.repo, id);
    console.log(`${id}: ${merged ? "merged" : entry.status} on ${entry.branch} — ${detail}`);
  }
}

function retry(config, state, id, rest) {
  if (rest.includes("--keep")) {
    const at = rest.indexOf("--note");
    resume(config, state, id, at === -1 ? undefined : rest[at + 1]);
    return console.log(`${id} is back in the queue and continues on its branch`);
  }
  noteNo(state.dir, id, "you", "Start over");
  const stale = sendBack(config, state, id);
  if (stale) console.log(`kept the old attempt as ${stale}`);
  console.log(`${id} is back in the queue`);
}

async function stop(config, state, signal) {
  state.log(`stop: ${signal} received, ending this run's agents and commands`);
  await stopWatching();
  await halt((line) => state.log(line));
  if (!state.holds()) return;
  await recover(config, state);
  rmSync(state.changing, { force: true });
}

function release(state, action) {
  try {
    if (action === "run") state.clearWaiting();
    if (state.holds()) state.unlock();
  } catch (error) {
    state.log(`stop: the lock was not given up: ${error.message}`);
  }
}

function stopWhenTold(config, state) {
  parentPort.once("message", async (signal) => {
    let code = 0;
    try {
      await stop(config, state, signal);
    } catch (error) {
      state.log(`stop: ${error.message}`);
      code = 1;
    }
    process.exit(code);
  });
  parentPort.unref();
}

function watchOver(state, action) {
  const worker = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) });
  let working = true;
  const gone = new Promise((resolve) => worker.once("exit", resolve));
  let stopping = false;
  let ending;
  const finish = async (code) => {
    await endRest((line) => state.log(line));
    await Promise.race([gone, new Promise((resolve) => setTimeout(resolve, GONE_MS).unref())]);
    if (stopping) release(state, action);
    if (working) process.kill(process.pid, "SIGKILL");
    process.exitCode = code;
  };
  const end = (code) => (ending ??= finish(code));
  const cutShort = () => {
    worker.terminate();
    end(1);
  };
  gone.then((code) => {
    working = false;
    end(code);
  });
  worker.on("error", (error) => state.log(`run: ${error.stack}`));
  worker.on("message", mirror);
  for (const stream of [process.stdout, process.stderr]) stream.on("error", () => {});
  const onSignal = (signal) => {
    if (stopping) return cutShort();
    stopping = true;
    setTimeout(cutShort, number("ACHENTIC_STOP_LIMIT_MS", 8_000)).unref();
    noteDescendants();
    worker.postMessage(signal);
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
}

async function decide(config, state, busy = "the orchestrator is busy; decisions wait for its next run") {
  if (!state.lock()) return console.log(busy);
  try {
    await recover(config, state);
    console.log(`decisions applied: ${await applyDecisions(config, state)}`);
    await tidyUp(config, state);
  } finally {
    state.unlock();
  }
}

function cancel(config, state, id) {
  if (state.tickets[id] === undefined && !existsSync(join(config.repo, "tickets/ready", `${id}.md`))) throw new Error(`no ticket ${id}`);
  request(state.dir, id, "reject");
  return decide(config, state, `a run is at work; it cancels ${id}, and stops its agents first`);
}

async function tidyByHand(config, state, dryRun) {
  if (!dryRun && !state.lock()) return console.log("the orchestrator is busy; it tidies by itself");
  try {
    const items = await tidy(config, state, { dryRun });
    for (const item of items) console.log(`${item.kind}\t${item.bytes === undefined ? "-" : sizeWords(item.bytes)}\t${item.name}`);
    const bytes = items.reduce((total, item) => total + (item.bytes ?? 0), 0);
    console.log(`${dryRun ? "would remove" : "removed"}: ${items.length}, ${sizeWords(bytes)} of files`);
  } finally {
    if (!dryRun) state.unlock();
  }
}

async function moveByHand(config, state, move, yes, writes = yes) {
  if (writes && !state.lock()) return console.log("the orchestrator is busy; run this again when its run has ended");
  try {
    console.log((await move(config, state, { yes })).join("\n"));
  } finally {
    if (writes) state.unlock();
  }
}

async function features(config, args) {
  const others = args.toSpliced(args.indexOf("--repo"), 2);
  if (others.some((arg) => arg !== "--draft" && arg !== "--accept") || (others.includes("--draft") && others.includes("--accept"))) throw new Error(USAGE);
  if (args.includes("--accept")) return console.log(`accepted: ${acceptList(config.home)}`);
  if (args.includes("--draft")) {
    const draft = await draftList(config);
    return console.log(`${readFileSync(draft, "utf8")}\ndraft: ${draft}`);
  }
  console.log(boardLines(await featureBoard(config.repo, config.home)).join("\n"));
}

async function checkWaits(config, state) {
  const { lines, ok } = await reportWaits(config, state);
  console.log(lines.join("\n"));
  if (!ok) process.exitCode = 1;
}

async function checkSecurity(config) {
  const { lines, complete } = await checkProject(config);
  console.log(lines.join("\n"));
  if (!complete) process.exitCode = 2;
}

async function main() {
  const [action, ...rest] = process.argv.slice(2);
  if (action === "limits") return limits(rest);
  if (["pause", "resume", "move-up"].includes(action)) return steer(action, rest);
  const flag = rest.indexOf("--repo");
  if (action === undefined || flag === -1 || rest[flag + 1] === undefined) throw new Error(USAGE);
  const repo = resolve(rest[flag + 1]);
  if (action === "security") return checkSecurity(configFor(repo));
  if (action !== "waits" && existsSync(repo) && realpathSync(repo) === OWN_CHECKOUT) {
    throw new Error(`${repo} is the checkout this orchestrator runs from, and it must not change under a run. Work on Achentic's own tickets in a second clone: see setup/SETUP.md, "Achentic as a project".`);
  }
  const problem = action === "run" || action === "waits" ? effortProblem(process.env) : undefined;
  if (problem) throw new Error(problem);
  const config = configFor(repo);
  const state = openState(config.home);
  config.log = (line) => state.log(line);
  if (action === "waits") return checkWaits(config, state);
  writeFileSync(join(config.home, "repo"), config.repo);
  if (action === "run" || action === "decide") {
    if (isMainThread) return watchOver(state, action);
    stopWhenTold(config, state);
    watchCheckout(config.repo, state.changing);
    reserveOwnPort(config);
  }
  if (action === "run") {
    config.ownCheckouts = rest.includes("--all");
    const remembered = join(config.home, "orchestrator.json");
    writeFileSync(`${remembered}.tmp`, `${JSON.stringify({ base: config.base, gates: config.gates, publish: config.publishRaw, merge: config.merge, check: config.checkRaw, parallel: config.parallel, dailyCap: config.dailyCap }, null, 2)}\n`);
    renameSync(`${remembered}.tmp`, remembered);
    await syncBase(config, state);
    if (filedRecord(config.repo).tickets.length > 0) await levelFiled(config);
    const result = rest.includes("--all") ? (await runAll(config, state)).join("; ") : await runOnce(config, state);
    state.log(`run: ${result}`);
    if (config.prReview) await review(config, state);
    await publish(config, state);
    if (config.merge === "pr" && queue(config, state).length === 0) await logLeftover(config, state);
    await beat(process.env.ACHENTIC_HEARTBEAT_URL, result);
    return;
  }
  if (action === "status") return status(config, state);
  if (action === "decide") return decide(config, state);
  if (action === "features") return features(config, rest);
  if (action === "release") return console.log((await releaseVersion(config, releaseArgs(rest.toSpliced(flag, 2)))).join("\n"));
  if (action === "tidy") return tidyByHand(config, state, rest.includes("--dry-run"));
  if (action === "move-records") return moveByHand(config, state, moveRecords, rest.includes("--yes"));
  if (action === "move-pages") return moveByHand(config, state, movePages, rest.includes("--yes"), true);
  if (action === "review") return review(config, state);
  if (action === "retry" && rest[0] !== "--repo") return retry(config, state, rest[0], rest);
  if (action === "cancel" && rest[0] !== "--repo") return cancel(config, state, rest[0]);
  if (action === "answer" && rest[0] !== "--repo") return answerQuestion(config, state, rest[0]);
  throw new Error(USAGE);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
