import { existsSync } from "node:fs";
import { join } from "node:path";
import { workerData } from "node:worker_threads";
import { ASK_EVERY_MS, askFiled, levelFiled } from "../../orchestrator/lib/filed.mjs";
import { endIdlePreview } from "../../orchestrator/lib/previews.mjs";
import { lookAtNotes, refreshNotes, waitingRecords } from "../../sensors/lib/notes.mjs";
import { filedRecord } from "../../sensors/lib/tickets.mjs";
import { json, listApps } from "./data.mjs";
import { applySoon } from "./decide.mjs";

const IDLE_LOOK_MS = 4000;

async function lookForFiled(config, app, everyMs, levelled) {
  const { base = "main", publish } = json(join(app.dir, "orchestrator.json"), {});
  const project = { repo: app.repo, home: app.dir, ghBin: config.ghBin, base, publish: publish === "off" ? undefined : publish };
  await askFiled(project, { everyMs });
  if (config.viewOnly || Date.now() - (levelled.get(app.name) ?? 0) < everyMs || !filedRecord(app.repo).tickets.some((one) => one.merged)) return;
  levelled.set(app.name, Date.now());
  await levelFiled(project);
}

async function writeWaiting(config, app) {
  if (config.viewOnly || config.applyDecisions === false || existsSync(join(app.dir, "lock"))) return;
  if (existsSync(join(config.home, "alerts", `${app.name}-notes-unsaved.txt`)) || waitingRecords(app.dir).length === 0) return;
  if (!(await lookAtNotes(app.dir, { dir: app.dir, log: () => {} }))) applySoon(config, app);
}

async function lookAtRecords(config, app) {
  await refreshNotes(app, 60_000);
  await writeWaiting(config, app);
}

export function watchFiled(config, everyMs = ASK_EVERY_MS) {
  const busy = new Set();
  const levelled = new Map();
  const written = new Map();
  const look = () => {
    for (const app of listApps(config.home).filter((one) => Date.now() - (written.get(one.name) ?? 0) >= (config.notesEveryMs ?? 60_000))) {
      written.set(app.name, Date.now());
      lookAtRecords(config, app).catch((error) => console.error(`mission control: ${app.name}: ${error.message}`));
    }
    for (const app of listApps(config.home).filter((one) => !busy.has(one.name))) {
      busy.add(app.name);
      lookForFiled(config, app, everyMs, levelled)
        .catch((error) => console.error(`mission control: ${app.name}: ${error.message}`))
        .finally(() => busy.delete(app.name));
    }
  };
  look();
  const timer = setInterval(look, Math.min(1000, everyMs));
  return () => clearInterval(timer);
}

export function watchPreviews(config, everyMs = IDLE_LOOK_MS) {
  const busy = new Set();
  const look = () => {
    for (const app of listApps(config.home).filter((one) => !busy.has(one.name))) {
      busy.add(app.name);
      endIdlePreview(app.dir)
        .catch((error) => console.error(`mission control: ${app.name}: ${error.message}`))
        .finally(() => busy.delete(app.name));
    }
  };
  look();
  const timer = setInterval(look, everyMs);
  return () => clearInterval(timer);
}

if (workerData?.watch) {
  watchFiled(workerData.watch);
  if (!workerData.watch.viewOnly) watchPreviews(workerData.watch);
}
