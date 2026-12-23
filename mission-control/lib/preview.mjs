import { execFileSync, spawn } from "node:child_process";
import { existsSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const TAIL_LINES = 30;

function read(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function refExists(repo, ref) {
  try {
    git(repo, "rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

function shortRev(repo, ref) {
  try {
    return git(repo, "rev-parse", "--short", ref);
  } catch {
    return undefined;
  }
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function paths(app) {
  return { settings: join(app.dir, "preview.json"), running: join(app.dir, "preview-running.json"), tree: join(app.dir, "preview-tree"), log: join(app.dir, "preview.log") };
}

export function previewSettings(app) {
  const found = read(paths(app).settings);
  if (!found?.command || !Number.isInteger(found.port)) return undefined;
  return { command: String(found.command), port: found.port, url: found.url ? String(found.url) : `http://127.0.0.1:${found.port}` };
}

async function answering(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) });
    return true;
  } catch {
    return false;
  }
}

function logTail(file) {
  if (!existsSync(file)) return "";
  return readFileSync(file, "utf8").trimEnd().split("\n").slice(-TAIL_LINES).join("\n");
}

export async function previewFor(app, id, ref) {
  const settings = previewSettings(app);
  if (settings === undefined) return { configured: false, file: paths(app).settings };
  const now = read(paths(app).running);
  const running = now !== undefined && alive(now.pid);
  const mine = running && now.ticket === id;
  const expected = ref ? shortRev(app.repo, ref) : undefined;
  return {
    configured: true,
    url: settings.url,
    showing: running ? now.ticket : undefined,
    startedAt: mine ? now.startedAt : undefined,
    commit: mine ? now.commit : undefined,
    current: mine && expected !== undefined && now.commit === expected,
    answering: mine ? await answering(settings.port) : false,
    log: mine || now?.ticket === id ? logTail(paths(app).log) : "",
  };
}

export function stopPreview(app) {
  const now = read(paths(app).running);
  if (now === undefined || !alive(now.pid)) return false;
  try {
    process.kill(-now.pid, "SIGTERM");
  } catch {
    process.kill(now.pid, "SIGTERM");
  }
  return true;
}

export function startPreview(app, id, ref) {
  const settings = previewSettings(app);
  if (settings === undefined) throw new Error("No preview is set up for this project.");
  if (!ref || !refExists(app.repo, ref)) throw new Error(`Branch or commit ${ref} does not exist any more.`);
  stopPreview(app);
  const { tree, log, running } = paths(app);
  if (existsSync(join(tree, ".git"))) git(tree, "checkout", "--force", "--detach", ref);
  else git(app.repo, "worktree", "add", "--force", "--detach", tree, ref);
  const commit = git(tree, "rev-parse", "--short", "HEAD");
  const out = openSync(log, "w");
  const child = spawn("sh", ["-c", settings.command], {
    cwd: tree,
    detached: true,
    stdio: ["ignore", out, out],
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(settings.port), PREVIEW_TICKET: id, PREVIEW_BRANCH: ref },
  });
  child.unref();
  writeFileSync(running, `${JSON.stringify({ ticket: id, ref, commit, pid: child.pid, startedAt: new Date().toISOString() }, null, 2)}\n`);
  return { ticket: id, commit };
}
