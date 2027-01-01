import { spawn } from "node:child_process";
import { existsSync, openSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { amendPreview, bootTime, runningFile, runningPreview, stopPreview } from "../../orchestrator/lib/previews.mjs";
import { git, quietGit, readJson, readText, tail } from "../../orchestrator/lib/proc.mjs";

const TAIL_LINES = 30;

function commitOf(repo, ref) {
  return quietGit(repo, "rev-parse", "--short", "--verify", "--quiet", `${ref}^{commit}`);
}

function paths(app) {
  return { settings: join(app.dir, "preview.json"), running: runningFile(app.dir), tree: join(app.dir, "preview-tree"), log: join(app.dir, "preview.log") };
}

export function previewSettings(app) {
  const found = readJson(paths(app).settings);
  if (!found?.command || !Number.isInteger(found.port)) return undefined;
  return { command: String(found.command), port: found.port, url: found.url ? String(found.url) : `http://127.0.0.1:${found.port}` };
}

async function answering(dir, running, port) {
  if (running.answered) return true;
  try {
    const response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) });
    await response.body?.cancel();
  } catch {
    return false;
  }
  amendPreview(dir, running.pid, { answered: true });
  return true;
}

export async function previewFor(app, id, ref) {
  const settings = previewSettings(app);
  if (settings === undefined) return { configured: false, file: paths(app).settings };
  const now = readJson(paths(app).running);
  const running = runningPreview(app.dir) !== undefined;
  const mine = running && now.ticket === id;
  return {
    configured: true,
    url: settings.url,
    showing: running ? now.ticket : undefined,
    startedAt: mine ? now.startedAt : undefined,
    commit: mine ? now.commit : undefined,
    current: mine && now.commit === commitOf(app.repo, ref),
    answering: mine ? await answering(app.dir, now, settings.port) : false,
    log: mine || now?.ticket === id ? tail(readText(paths(app).log) ?? "", TAIL_LINES) : "",
  };
}

export function startPreview(app, id, ref) {
  const settings = previewSettings(app);
  if (settings === undefined) throw new Error("No preview is set up for this project.");
  if (!ref || !commitOf(app.repo, ref)) throw new Error(`Branch or commit ${ref} does not exist any more.`);
  stopPreview(app.dir);
  const { tree, log, running } = paths(app);
  writeFileSync(running, `${JSON.stringify({ ticket: id, ref, starting: new Date().toISOString() })}\n`);
  if (existsSync(join(tree, ".git"))) git(tree, "checkout", "--force", "--detach", ref);
  else git(app.repo, "worktree", "add", "--force", "--detach", tree, ref);
  const commit = git(tree, "rev-parse", "--short", "HEAD");
  const out = openSync(log, "w");
  const child = spawn("sh", ["-c", settings.command], {
    cwd: tree,
    detached: true,
    stdio: ["ignore", out, out],
    env: { ...process.env, ACHENTIC_MC_TOKEN: undefined, HOST: "127.0.0.1", PORT: String(settings.port), PREVIEW_TICKET: id, PREVIEW_BRANCH: ref },
  });
  child.unref();
  writeFileSync(running, `${JSON.stringify({ ticket: id, ref, commit, pid: child.pid, boot: bootTime(), startedAt: new Date().toISOString() }, null, 2)}\n`);
  return { ticket: id, commit };
}
