import { mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { run } from "./proc.mjs";
import { inScratch } from "./scratch.mjs";
import { lineAt } from "./source.mjs";
import { CannotRun } from "./unsafe.mjs";

const AUDIT_LIMIT_MS = 50_000;
const NPM_LOCKS = ["package-lock.json", "npm-shrinkwrap.json"];
const OTHER_LOCKS = ["yarn.lock", "pnpm-lock.yaml", "bun.lock", "bun.lockb"];
const INSTALLED = ["dependencies", "devDependencies", "optionalDependencies"];
const CHOOSES = [...INSTALLED, "peerDependencies", "bundleDependencies", "overrides", "workspaces"];
const STOPS = new Set(["high", "critical"]);
const FROM_LOCK = ["--package-lock-only", "--ignore-scripts", "--offline=false", "--package-lock=true", "--include=dev", "--include=optional", "--include=peer", "--fetch-retries=1", "--fetch-retry-mintimeout=500", "--fetch-timeout=20000"];
const ASK = ["audit", "--json", "--audit=true", ...FROM_LOCK];
const RESOLVE = ["install", "--force", "--audit=false", "--fund=false", ...FROM_LOCK];

const folderOf = (path) => (dirname(path) === "." ? "" : dirname(path));
const isIn = (folder, path) => folder === "" || path === folder || path.startsWith(`${folder}/`);
const isLock = (path) => [...NPM_LOCKS, ...OTHER_LOCKS].includes(basename(path));
const isNpmLock = (path) => NPM_LOCKS.includes(basename(path));

export const isPackageFile = (path) => basename(path) === "package.json" || isLock(path);

function parsed(path, text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new CannotRun(`${path} is not readable JSON`);
  }
}

function packagesIn(path, text) {
  const manifest = text === undefined ? {} : parsed(path, text);
  return JSON.stringify(CHOOSES.map((section) => manifest[section] ?? null));
}

const isChanged = ({ path, head, base }) => (isLock(path) ? head !== base : packagesIn(path, head) !== packagesIn(path, base));

const wanted = (manifest) => Object.assign({}, ...INSTALLED.map((section) => manifest[section] ?? {}));

function lockFor(files, path) {
  const near = files.filter((one) => one.head !== undefined && isLock(one.path) && isIn(folderOf(one.path), path));
  return near.sort((a, b) => folderOf(b.path).length - folderOf(a.path).length || Number(isNpmLock(b.path)) - Number(isNpmLock(a.path)))[0];
}

function locksToAsk(files, changed) {
  const locks = new Set();
  for (const file of changed) {
    if (file.head === undefined) continue;
    if (!isLock(file.path) && Object.keys(wanted(parsed(file.path, file.head))).length === 0) continue;
    const lock = isLock(file.path) ? file : lockFor(files, file.path);
    if (lock === undefined) throw new CannotRun(`${file.path} names packages, but there is no package-lock.json for it. Run npm install there and commit the lockfile`);
    if (!isNpmLock(lock.path)) throw new CannotRun(`${lock.path} belongs to another package manager, and only npm's own lockfile can be checked`);
    locks.add(lock);
  }
  return [...locks];
}

function outOfStep(lock, manifests) {
  const { packages } = parsed(lock.path, lock.head);
  if (packages === undefined) return [];
  return manifests.flatMap((manifest) => {
    const { path, head } = manifest;
    const here = folderOf(path).slice(folderOf(lock.path).length).replace(/^\//, "");
    if (!isChanged(manifest) && !(here in packages)) return [];
    const locked = wanted(packages[here] ?? {});
    return Object.entries(wanted(parsed(path, head)))
      .filter(([name, version]) => locked[name] !== version)
      .map(([name]) => ({ rule: "packages/lockfile", path, line: lineOf(head, `"${name}"`), what: `${name} does not stand in ${lock.path} the way it stands here, so it was not checked; run npm install and commit the lockfile` }));
  });
}

function lineOf(text, words) {
  const at = text.indexOf(words);
  return at === -1 ? 1 : lineAt(text, at);
}

async function holesIn(side, lock, manifests, { scratch, onSpawn }) {
  const pathOn = (file) => (side === "base" ? file.before : file.path);
  const present = [lock, ...manifests].filter((one) => one[side] !== undefined);
  const manifest = present.find((one) => !isLock(one.path) && folderOf(one.path) === folderOf(lock.path));
  const unlocked = lock[side] === undefined;
  const named = () => present.some((one) => !isLock(one.path) && Object.keys(wanted(parsed(one.path, one[side]))).length > 0);
  if (unlocked && (manifest === undefined || !named())) return new Map();
  const top = join(scratch, side);
  for (const file of present) {
    const path = join(top, pathOn(file));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file[side]);
  }
  const env = { ...process.env, npm_config_cache: join(scratch, `cache-${side}`), npm_config_update_notifier: "false" };
  const npm = (args) => run("npm", args, { cwd: join(top, folderOf(pathOn(unlocked ? manifest : lock))), timeoutMs: AUDIT_LIMIT_MS, env, onSpawn });
  if (unlocked) {
    const resolved = await npm(RESOLVE);
    if (resolved.code !== 0 || resolved.timedOut) throw new CannotRun(`npm could not work out what ${manifest.before} installed before this ticket, so old holes cannot be told from new ones. It needs the internet`);
  }
  return read(await npm(ASK), lock.path);
}

function read(outcome, path) {
  let answer;
  try {
    answer = JSON.parse(outcome.stdout);
  } catch {}
  if (outcome.timedOut || answer?.auditReportVersion === undefined || answer.vulnerabilities === undefined) {
    const reason = outcome.timedOut ? "it took too long" : (answer?.message ?? answer?.error?.summary ?? `exit ${outcome.code}`);
    throw new CannotRun(`npm audit gave no answer for ${path} (${String(reason).split("\n")[0].slice(0, 200)}). It needs the internet`);
  }
  const holes = new Map();
  for (const { via = [], nodes = [] } of Object.values(answer.vulnerabilities)) {
    for (const hole of via) {
      if (typeof hole === "string" || !STOPS.has(hole.severity)) continue;
      const id = String(hole.url ?? "").split("/").at(-1) || `npm-${hole.source}`;
      holes.set(`${hole.name} ${id}`, { id, name: hole.name, level: hole.severity, title: hole.title, node: nodes[0] ?? `node_modules/${hole.name}` });
    }
  }
  return holes;
}

export async function packageCheck(files, config = { home: "package-check" }) {
  const changed = files.filter(isChanged);
  const findings = [];
  const notes = [];
  for (const lock of locksToAsk(files, changed)) {
    const manifests = files.filter((one) => !isLock(one.path) && (one.head === undefined ? isIn(folderOf(lock.path), one.path) : lockFor(files, one.path) === lock));
    const [head, base] = await inScratch(config, (scratch, onSpawn) =>
      Promise.all(["head", "base"].map((side) => holesIn(side, lock, manifests, { scratch, onSpawn }))));
    findings.push(...outOfStep(lock, manifests.filter((one) => one.head !== undefined)));
    for (const [key, { id, name, level, title, node }] of head) {
      const one = { rule: `packages/${id}`, path: lock.path, line: lineOf(lock.head, `"${node}"`), what: `${name} has a known hole of level ${level}: ${title}` };
      (base.has(key) ? notes : findings).push(one);
    }
  }
  return { findings, notes };
}
