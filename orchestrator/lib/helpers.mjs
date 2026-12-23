import { createHash } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { json, jsonLines } from "../../mission-control/lib/data.mjs";
import { firstSentence } from "../../sensors/lib/tickets.mjs";
import { compose, findTicket, hideSecrets, settingsIn } from "./helper-message.mjs";
import { run, tail } from "./proc.mjs";
import { openState } from "./state.mjs";

export const SPEAKS = { ask: "when asked", merged: "when tickets are merged", blocked: "when a ticket is stuck", filed: "when a ticket is filed" };

const EVENTS = {
  merged: {
    asker: "The watcher of Achentic wakes you, because tickets were merged. Nobody is waiting; the owner reads your answer later.",
    question: ({ tickets }) => `Just merged: ${tickets.map((ticket) => `"${ticket.title}" (${ticket.id} in ${ticket.project})`).join(", ")}. What can the owner do now that they could not do before?`,
  },
  blocked: {
    asker: "The watcher of Achentic wakes you, because a ticket is stuck. Nobody is waiting; the owner reads your answer later.",
    question: ({ app, id }) => `Why is ${id} in ${app} stuck, and what should be done about it?`,
  },
  filed: {
    asker: "The watcher of Achentic wakes you, because a ticket was filed. Nobody is waiting; the owner reads your answer later.",
    question: ({ app, id }) => `${id} in ${app} is new and not built yet. Does it say what the owner meant?`,
  },
};
const OWNER = "The owner asks you, from a terminal or through mission control.";
const RUN_CENTS = 100;
const LEAST_CENTS = 10;
const CALL_MS = 60_000;
const APPLY_MS = 120_000;
const LOST_POLLS = 3;
const WEB_ON = /\bweb_(?:search|fetch)\b["']?[\s,]+enabled:[ \t]*true/;

function centsPerDay(text) {
  const usd = Number(text || NaN);
  return Number.isFinite(usd) && usd >= 0 ? Math.round(usd * 100) : 300;
}

export function helpersConfig(given = {}) {
  const env = process.env;
  const home = given.home ?? env.ACHENTIC_HOME ?? join(homedir(), ".achentic");
  return {
    home,
    helpersDir: fileURLToPath(new URL("../../helpers", import.meta.url)),
    antBin: env.ACHENTIC_ANT_BIN ?? "ant",
    ghBin: env.ACHENTIC_GH_BIN ?? "gh",
    dailyCents: centsPerDay(env.ACHENTIC_HELPERS_DAILY_USD || settingsIn(join(home, "env")).ACHENTIC_HELPERS_DAILY_USD),
    pollMs: 3000,
    limitMs: 10 * 60_000,
    now: () => new Date(),
    ...given,
  };
}

function field(front, name) {
  const block = front.match(new RegExp(`^${name}:(.*(?:\\n[ \\t]+.*)*)`, "m"))?.[1] ?? "";
  return block.replace(/\s+/g, " ").trim().replace(/^[>|][+-]? /, "").replace(/^(["'])(.*)\1$/, "$2");
}

function readHelper(file) {
  const slug = basename(file, ".md");
  const front = readFileSync(file, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  const [name, description, model] = ["name", "description", "model"].map((key) => field(front, key));
  const unquoted = front.match(/^(\w+):[ \t]+(?:[\x60@%*&!,\]}]|(?![\s"'{[>|])(?=.*:(?:[ \t]|\r?$)))/m)?.[1];
  if (unquoted) return { slug, refused: `its ${unquoted} needs quotes` };
  const wakes = field(front, "metadata").match(/\bwakes:\s*["']?([^\s,}"']*)/)?.[1] ?? "ask";
  const modelId = model.match(/\bid:\s*["']?([\w.-]+)/)?.[1] ?? (/[{:]/.test(model) ? "" : model);
  const missing = Object.entries({ name, description, model: modelId }).find(([, value]) => value === "")?.[0];
  if (missing) return { slug, refused: `it has no ${missing}` };
  if (!Object.hasOwn(SPEAKS, wakes)) return { slug, refused: `it wakes on "${wakes}", which is none of ${Object.keys(SPEAKS).join(", ")}` };
  return { slug, name, description, model: modelId, wakes, environment: WEB_ON.test(front) ? "web" : "closed", file };
}

export function loadHelpers(helpersDir) {
  const dir = join(helpersDir, "agents");
  return readdirSync(dir).filter((name) => name.endsWith(".md")).sort().map((name) => readHelper(join(dir, name)));
}

export function findHelper(config, name) {
  const wanted = String(name).toLowerCase();
  return loadHelpers(config.helpersDir).find((helper) => !helper.refused && [helper.slug, helper.name].some((known) => known.toLowerCase() === wanted));
}

function readKey(config) {
  const file = join(config.home, "helpers.env");
  const shown = file.replace(homedir(), "~");
  if (!existsSync(file)) throw new Error(`The key file ${shown} is missing. It holds one line, ANTHROPIC_API_KEY=...`);
  const key = settingsIn(file).ANTHROPIC_API_KEY;
  if (!key) throw new Error(`The key file ${shown} has no line ANTHROPIC_API_KEY=...`);
  return key;
}

function helpersPath(config, ...parts) {
  return join(config.home, "helpers", ...parts);
}

function today(config) {
  return config.now().toLocaleDateString("sv-SE");
}

function spending(config) {
  const file = helpersPath(config, "spend.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
}

function spend(config, day, cents) {
  const days = spending(config);
  days[day] = (days[day] ?? 0) + cents;
  writeFileSync(helpersPath(config, "spend.json"), `${JSON.stringify(days, null, 2)}\n`);
}

function budgetNow(config) {
  const left = config.dailyCents - (spending(config)[today(config)] ?? 0);
  if (left < LEAST_CENTS) throw new Error(`Today's $${(config.dailyCents / 100).toFixed(2)} for helpers is used up. The next one can start tomorrow.`);
  return Math.min(RUN_CENTS, left);
}

export function whyNotNow(config) {
  try {
    readKey(config);
    budgetNow(config);
    return undefined;
  } catch (error) {
    return error.message;
  }
}

async function ant(config, key, args, { input, timeoutMs = CALL_MS } = {}) {
  const outcome = await run(config.antBin, args, {
    cwd: helpersPath(config, "apply"),
    env: { PATH: process.env.PATH, HOME: homedir(), ANTHROPIC_API_KEY: key },
    timeoutMs,
    input,
  });
  if (outcome.timedOut) throw new Error("ant did not answer in time");
  if (outcome.killed) throw new Error("ant was stopped before it answered");
  if (outcome.code === 0) return outcome.stdout;
  const said = tail(outcome.stderr.trim() || outcome.stdout.trim(), 1);
  throw Object.assign(new Error(`ant said "${said || `exit ${outcome.code}`}"`), { refused: true });
}

async function sync(config, key, helper) {
  const apply = helpersPath(config, "apply");
  const syncedFile = helpersPath(config, "synced.json");
  const synced = json(syncedFile, {});
  const paths = [`agents/${helper.slug}.md`, `environments/${helper.environment}.yaml`];
  const hashes = Object.fromEntries(paths.map((path) => [path, createHash("sha256").update(readFileSync(join(config.helpersDir, path))).digest("hex")]));
  const ids = () => paths.map((path) => json(join(apply, "lock.json"), {}).resources?.[path]?.id);
  if (paths.some((path) => synced[path] !== hashes[path]) || ids().includes(undefined)) {
    for (const path of paths) {
      mkdirSync(dirname(join(apply, path)), { recursive: true });
      copyFileSync(join(config.helpersDir, path), join(apply, path));
    }
    await ant(config, key, ["apply", "--yes", "--lock-file", "lock.json", ...paths], { timeoutMs: APPLY_MS });
    writeFileSync(syncedFile, `${JSON.stringify({ ...synced, ...hashes }, null, 2)}\n`);
  }
  const [agent, environment] = ids();
  if (!agent || !environment) throw new Error("ant named no agent and environment for it");
  return { agent, environment };
}

async function newestEvent(call, id, type) {
  const out = await call(["beta:sessions:events", "list", "--session-id", id, "--type", type, "--order", "desc", "--limit", "1", "--format", "json"]);
  return out.trim() === "" ? undefined : JSON.parse(out);
}

async function ending(call, id, budget) {
  const session = JSON.parse(await call(["beta:sessions", "retrieve", "--session-id", id, "--format", "json"]));
  if (!["idle", "terminated"].includes(session.status)) return undefined;
  const reason = (await newestEvent(call, id, "session.status_idle"))?.stop_reason?.type;
  if (reason === undefined && session.status === "idle") return undefined;
  const cost = Number(session.usage?.list_cost?.amount ?? NaN);
  const cents = Number.isFinite(cost) ? Math.ceil(cost) : budget;
  if (reason === "budget_reached") return { cents, failed: `It stopped at its budget of $${(budget / 100).toFixed(2)} before it was done.` };
  if (reason === "requires_action") return { cents, failed: "It stopped to wait for an approval, which nobody gives here." };
  if (reason !== "end_turn") return { cents, failed: `It ended in an error${reason ? ` (${reason})` : ""}.` };
  const said = await newestEvent(call, id, "agent.message");
  const answer = (said?.content ?? []).filter((block) => block.type === "text").map((block) => block.text).join("\n").trim();
  return answer ? { cents, answer } : { cents, failed: "It finished without writing an answer." };
}

async function follow(config, key, id, budget) {
  const deadline = Date.now() + config.limitMs;
  const call = (args) => ant(config, key, args, { timeoutMs: Math.max(1, Math.min(CALL_MS, deadline - Date.now())) });
  let lost = 0;
  while (Date.now() < deadline) {
    try {
      const end = await ending(call, id, budget);
      if (end) return end;
      lost = 0;
    } catch (error) {
      lost += 1;
      if (lost === LOST_POLLS && Date.now() < deadline) return { cents: budget, failed: `It was started, but its answer could not be read: ${error.message}.` };
    }
    await sleep(Math.max(0, Math.min(config.pollMs, deadline - Date.now())));
  }
  return { cents: budget, failed: `It was not finished after ${Math.round(config.limitMs / 60_000)} minutes.` };
}

async function converse(config, key, ids, title, message, budget) {
  const input = JSON.stringify({
    agent: ids.agent,
    environment_id: ids.environment,
    title,
    budget: { type: "limit", max_list_cost: { amount: String(budget), currency: "USD" } },
    initial_events: [{ type: "user.message", content: [{ type: "text", text: message }] }],
  });
  try {
    const { id } = JSON.parse(await ant(config, key, ["beta:sessions", "create", "--format", "json"], { input }));
    if (!id) throw new Error("ant named no session");
    return await follow(config, key, id, budget);
  } catch (error) {
    return { cents: error.refused ? 0 : budget, failed: `It could not be started: ${error.message}.` };
  }
}

async function attempt(config, key, helper, title, message, budget) {
  let ids;
  try {
    ids = await sync(config, key, helper);
  } catch (error) {
    return { cents: 0, failed: `It could not be brought up to date: ${error.message}.` };
  }
  const day = today(config);
  spend(config, day, budget);
  const outcome = await converse(config, key, ids, title, message, budget);
  spend(config, day, outcome.cents - budget);
  return outcome;
}

async function hold(config) {
  const state = openState(helpersPath(config), { now: config.now });
  mkdirSync(helpersPath(config, "apply"), { recursive: true });
  while (!state.lock({ run: true })) await sleep(Math.min(config.pollMs, 500));
  return state;
}

function splitHeadline(answer) {
  const lines = answer.split("\n");
  const headline = lines.at(-1).match(/^[*_\s]*HEADLINE:[*_\s]*(.+?)[*_\s]*$/)?.[1];
  if (headline === undefined) return { text: answer, headline: firstSentence(answer) };
  return { text: lines.slice(0, -1).join("\n").trimEnd(), headline };
}

export async function runHelper(config, helper, { woke = "ask", asker = OWNER, question, about }) {
  const key = readKey(config);
  const state = await hold(config);
  try {
    const budget = budgetNow(config);
    const message = await compose(config, { asker, question, about });
    const outcome = await attempt(config, key, helper, `${helper.name} (${woke})`, message, budget);
    const said = outcome.failed ? { text: "", headline: outcome.failed, failed: outcome.failed } : splitHeadline(outcome.answer);
    const clean = Object.fromEntries(Object.entries({ question, ...said }).map(([name, text]) => [name, hideSecrets([key], text)]));
    const row = { helper: helper.slug, at: config.now().toISOString(), woke, ...clean, costUsd: outcome.cents / 100 };
    mkdirSync(helpersPath(config, "answers"), { recursive: true });
    appendFileSync(helpersPath(config, "answers", `${helper.slug}.jsonl`), `${JSON.stringify(row)}\n`);
    return row;
  } finally {
    state.unlock();
  }
}

export function answersOf(config, helper) {
  return jsonLines(helpersPath(config, "answers", `${helper.slug}.jsonl`));
}

export async function syncAll(config) {
  const key = readKey(config);
  const state = await hold(config);
  try {
    const helpers = loadHelpers(config.helpersDir).filter((helper) => !helper.refused);
    const failed = [];
    for (const helper of helpers) await sync(config, key, helper).catch((error) => failed.push(`${helper.slug}: ${error.message}`));
    if (failed.length > 0) throw new Error(hideSecrets([key], `${failed.length} of ${helpers.length} helpers could not be brought up to date: ${failed.join("; ")}`));
    return helpers.length;
  } finally {
    state.unlock();
  }
}

async function wakeOne(config, helper, event, log) {
  const about = event.id && findTicket(config.home, `${event.app}:${event.id}`);
  if (event.id && !about) return log(`${helper.slug} not woken: ${event.id} in ${event.app} is gone`);
  const { asker, question } = EVENTS[event.woke];
  const row = await runHelper(config, helper, { woke: event.woke, asker, question: question(event), about });
  return log(`${helper.slug} ${row.failed ? `failed: ${row.failed}` : "answered"} ($${row.costUsd.toFixed(2)})`);
}

export async function wake(config, events) {
  mkdirSync(helpersPath(config), { recursive: true });
  const log = (line) => appendFileSync(helpersPath(config, "helpers.log"), `${config.now().toISOString()} ${line}\n`);
  let key;
  try {
    key = readKey(config);
  } catch (error) {
    return log(`skipped ${events.length} event(s): ${error.message}`);
  }
  const helpers = loadHelpers(config.helpersDir);
  for (const event of events) {
    for (const helper of helpers.filter((item) => item.wakes === event.woke)) {
      try {
        await wakeOne(config, helper, event, log);
      } catch (error) {
        log(`${helper.slug} not woken: ${hideSecrets([key], error.message)}`);
      }
    }
  }
}
