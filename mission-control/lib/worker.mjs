import { readLimit, readingWarning } from "../../orchestrator/lib/ticketlog.mjs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parentPort, workerData } from "node:worker_threads";
import { request } from "../../orchestrator/lib/decisions.mjs";
import { featureBoard } from "../../orchestrator/lib/features.mjs";
import { ALLOW_LOG, rejectsLog } from "../../orchestrator/lib/docs.mjs";
import { keepReads, kept, newTurn } from "../../orchestrator/lib/kept.mjs";
import { stopPreview } from "../../orchestrator/lib/previews.mjs";
import { readJson, readText } from "../../orchestrator/lib/proc.mjs";
import { runHolds, writeLog } from "../../orchestrator/lib/state.mjs";
import { planNow } from "../../orchestrator/lib/plan.mjs";
import { noticeSeen, setLimit, workerBoard } from "../../orchestrator/lib/workers.mjs";
import { moveUp, pause, resume } from "../../orchestrator/lib/order.mjs";
import { filedRecord } from "../../sensors/lib/tickets.mjs";
import { agentFiles } from "./agents.mjs";
import { refreshNotes } from "../../sensors/lib/notes.mjs";
import { hasMoved } from "../../sensors/lib/log.mjs";
import { listApps, overviewNow, previewRef, ticket, ticketLog, ticketStory, tickets } from "./data.mjs";
import { applySoon } from "./decide.mjs";
import { monitoring, settings } from "./monitoring.mjs";
import { startPreview } from "./preview.mjs";
import { queueBoard } from "./queue.mjs";
import { ANSWERS, press } from "./yes.mjs";
import { finished } from "./recent.mjs";
import { createHistory, headcount, sensorKinds } from "./workforce.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const RUN_COMMAND_DEFAULT = "node orchestrator/orchestrator.mjs run --all --repo {repo}";

const reply = (status, body) => ({ status, payload: JSON.stringify(body) });

function decide(config, app, id, input, from) {
  const found = tickets(app).find((item) => item.id === id);
  if (found === undefined) return reply(404, { error: "No such ticket." });
  const mayReject = found.status === "merging" && input.action === "reject";
  if (found.status !== "review" && found.status !== "blocked" && !mayReject) return reply(409, { error: "Only a ticket that is ready to merge or blocked waits for your decision." });
  const decision = request(app.dir, id, input.action, typeof input.note === "string" ? input.note : "", from);
  writeLog(app.dir, `${id}: ${decision.action} asked, ${decision.note ? "with a note" : "no note"}, from ${from}`);
  const now = config.applyDecisions === false ? false : applySoon(config, app);
  return reply(202, { decision, message: now ? "The orchestrator is carrying it out now." : "The orchestrator is busy. It carries this out at the start of its next run." });
}

function preview(app, id) {
  const found = tickets(app).find((item) => item.id === id);
  if (found === undefined) return reply(404, { error: "No such ticket." });
  const ref = previewRef(app, id);
  if (ref === undefined) return reply(400, { error: "This ticket cannot be previewed." });
  return reply(202, startPreview(app, id, ref));
}

function post(config, app, parts, input, from) {
  if (parts.length === 3 && parts[0] === "tickets" && parts[2] === "decision") return decide(config, app, parts[1], input, from);
  if (parts.length === 3 && parts[0] === "tickets" && parts[2] === "preview") return preview(app, parts[1]);
  if (parts.length === 2 && parts[0] === "preview" && parts[1] === "stop") return reply(200, { stopped: stopPreview(app.dir) });
  return reply(404, { error: "No such action." });
}

function board(config) {
  const apps = listApps(config.home);
  const { projects, ...rest } = workerBoard(config.home, apps);
  return { ...rest, projects: projects.map((one, index) => ({ ...one, title: apps[index].title })) };
}

function machineState({ level = null, used, total, cpu = null, disk, age }) {
  return age === null ? null : { level, used, total, cpu, disk, age };
}

function limits(config, method, input, machine) {
  const full = () => ({ ...board(config), machine: machineState(machine), plan: planNow(config.home) });
  if (method === "GET") return reply(200, full());
  if (input?.seen === true) {
    noticeSeen(config.home);
    return reply(200, full());
  }
  if (typeof input?.name !== "string") return reply(400, { error: "Say which number to set: the total, or a project's cap." });
  const { name, value, from } = input;
  const apps = listApps(config.home);
  const known = (wanted) => apps.some((app) => app.name === wanted);
  if ((name !== "total" && !known(name)) || (from !== undefined && !known(from))) return reply(404, { error: "No such project." });
  setLimit(config.home, name, value, { apps, from });
  return reply(200, full());
}

const STEERING = {
  pause: (home, input) => pause(home, input?.names),
  resume: (home, input) => resume(home, input?.names),
  up: (home, input) => moveUp(home, input?.project, input?.ticket, { both: input?.both === true }),
};

const UNSURE = "A yes from this machine needs the access word, so that nothing running here can press it for you. Set ACHENTIC_MC_TOKEN in ~/.achentic/env, or use the public address with its sign-in.";

function steerQueue(config, action, input, { from, sure }) {
  if (ANSWERS.includes(action)) return sure ? reply(...press(config, action, input, from)) : reply(403, { error: UNSURE });
  if (!Object.hasOwn(STEERING, action)) return reply(404, { error: "No such action." });
  STEERING[action](config.home, input);
  return reply(200, queueBoard(config.home, config.claudeHome));
}

function logRoute(config, app, id, query) {
  const steps = ticketLog(app, config.claudeHome, id, query.get("run") || undefined, query.get("after") || undefined);
  return steps === undefined ? reply(404, { error: "No such ticket." }) : reply(200, steps);
}

async function get(config, app, parts, query) {
  if (parts.length === 1 && parts[0] === "tickets") return reply(200, tickets(app, config.claudeHome));
  if (parts.length === 1 && parts[0] === "features") return reply(200, await featureBoard(app.repo, app.dir));
  if (parts.length === 1 && parts[0] === "monitoring") return reply(200, await monitoring(app, { token: config.glitchtipToken, ttlMs: config.monitoringTtlMs }));
  if (parts.length === 3 && parts[0] === "tickets" && parts[2] === "log") return logRoute(config, app, parts[1], query);
  if (parts.length === 3 && parts[0] === "tickets" && parts[2] === "story") {
    const lines = ticketStory(app, parts[1]);
    return lines === undefined ? reply(404, { error: "No such ticket." }) : reply(200, lines);
  }
  if (parts.length === 2 && parts[0] === "tickets") {
    const found = await ticket(app, config.claudeHome, parts[1]);
    return found ? reply(200, found) : reply(404, { error: "No such ticket." });
  }
  return reply(404, { error: "Nothing here." });
}

const UNREACHABLE = "GitHub cannot be reached, so tickets filed by pull request may be missing";

function asks(home) {
  const said = listApps(home).flatMap((app) => {
    const { unreachable, stuck } = filedRecord(app.repo);
    return [readingWarning(app.dir, readLimit(process.env)), !hasMoved(app.repo) && rejectsLog(app.repo) && ALLOW_LOG, unreachable && UNREACHABLE, stuck && `a merged ticket cannot be brought into the ticket copy, because ${stuck}`].filter(Boolean).map((words) => `${app.name}: ${words}`);
  });
  return said.length > 0 ? said.join(" · ") : undefined;
}

function takesTheMost(home) {
  const found = new Map();
  for (const app of listApps(home)) {
    for (const { name, bytes } of readJson(join(app.dir, "tidy.json"))?.usage ?? []) {
      const own = name.startsWith("Docker") ? name : `${app.name}: ${name}`;
      found.set(own, Math.max(bytes, found.get(own) ?? 0));
    }
  }
  return [...found].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes).slice(0, 5);
}

function workforce(config, history, disk) {
  const apps = listApps(config.home).map((app) => ({ name: app.name, tickets: tickets(app, config.claudeHome), running: runHolds(app.dir), sensors: sensorKinds(settings(app)) }));
  const count = headcount(apps);
  history.record(count);
  return { ...count, history: history.list(), build: buildInfo(config), ...disk, usage: takesTheMost(config.home), ask: asks(config.home) };
}

function withRunCommand(config, apps) {
  for (const app of apps) if (app.run.state === "stopped") app.run.command = (config.runCommand ?? RUN_COMMAND_DEFAULT).replace("{repo}", app.repo);
  return apps;
}

const shortHash = (text) => createHash("sha1").update(text).digest("hex").slice(0, 12);

function buildInfo({ buildFile, startedAt }) {
  const said = buildFile ? readText(buildFile) : undefined;
  const page = () => shortHash(["index.html", "page.js", "page.css"].map((file) => kept(join(here, "../public", file), shortHash)).join());
  return { hash: said === undefined ? page() : said.trim(), startedAt };
}

async function api(config, history, { method, path, search, input, from, sure, disk, machine }) {
  const read = method === "GET";
  if (path === "/api/overview") return reply(200, withRunCommand(config, await overviewNow(config.home, config.claudeHome)));
  if (path === "/api/recent" && read) return reply(200, finished(config.home));
  if (path === "/api/workforce" && read) return reply(200, workforce(config, history, disk));
  if (path === "/api/agents" && read) return reply(200, agentFiles());
  if (path === "/api/limits") return limits(config, method, input, machine);
  if (path === "/api/queue" && read) return reply(200, queueBoard(config.home, config.claudeHome));
  if (path.startsWith("/api/queue/") && method === "POST") return steerQueue(config, path.slice("/api/queue/".length), input, { from, sure });
  const [, , kind, name, ...parts] = path.split("/").map(decodeURIComponent);
  const app = kind === "apps" ? listApps(config.home).find((item) => item.name === name) : undefined;
  if (app === undefined) return reply(404, { error: "No such project." });
  if (parts.some((part) => !/^[\w.-]+$/.test(part))) return reply(400, { error: "Bad name." });
  return method === "POST" ? post(config, app, parts, input, from) : get(config, app, parts, new URLSearchParams(search));
}

keepReads();
const history = createHistory({ everyMs: workerData.workforceSampleMs });

parentPort.on("message", async (message) => {
  newTurn();
  let answer;
  try {
    await Promise.all(listApps(workerData.home).map((app) => refreshNotes(app)));
    answer = await api(workerData, history, message);
  } catch (error) {
    answer = reply(400, { error: error.message });
  }
  parentPort.postMessage({ id: message.id, ...answer });
});
