import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

export const COMMIT = /^[0-9a-f]{40}$/;

const files = new Map();
const repos = new Map();
const forever = new Map();
let turnValues = new Map();
const recent = new Map();
let keeping = false;

export function keepReads() {
  keeping = true;
}

export function newTurn() {
  turnValues = new Map();
}

function stampOf(path) {
  const stat = statSync(path, { throwIfNoEntry: false });
  return stat && `${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
}

function remember(map, key, compute) {
  if (!map.has(key)) map.set(key, compute());
  return map.get(key);
}

const asIs = (text) => text;

function read(file, parse) {
  try {
    return parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
}

export function kept(file, parse = asIs) {
  const stamp = stampOf(file);
  if (stamp === undefined) return undefined;
  if (!keeping) return read(file, parse);
  const values = remember(files, String(file), () => new Map());
  const before = values.get(parse);
  if (before?.stamp === stamp) return before.value;
  const value = read(file, parse);
  values.set(parse, { stamp, value });
  return value;
}

export function perTurn(key, compute) {
  return keeping ? remember(turnValues, key, compute) : compute();
}

function walk(folder) {
  let entries;
  try {
    entries = readdirSync(folder, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? walk(path) : [`${path}=${stampOf(path)}`];
  });
}

function gitFolders(repo) {
  const dot = join(repo, ".git");
  const stat = statSync(dot, { throwIfNoEntry: false });
  if (stat === undefined) return undefined;
  if (stat.isDirectory()) return { own: dot, common: dot };
  const own = resolve(repo, kept(dot).replace(/^gitdir:/, "").trim());
  return { own, common: resolve(own, kept(join(own, "commondir"))?.trim() ?? ".") };
}

function refsMark(repo) {
  return perTurn(`refs ${repo}`, () => {
    const folders = gitFolders(repo);
    if (folders === undefined) return undefined;
    const { own, common } = folders;
    const single = [join(own, "HEAD"), join(common, "config"), join(common, "packed-refs")].map(stampOf);
    return [...single, ...walk(join(common, "refs")), ...walk(join(common, "reftable"))].join("|");
  });
}

export function refsKept(repo, key, compute) {
  const mark = refsMark(repo);
  if (mark === undefined) return compute();
  if (repos.get(repo)?.mark !== mark) repos.set(repo, { mark, values: new Map() });
  return remember(repos.get(repo).values, key, compute);
}

export function gitKept(repo, key, compute) {
  return keeping ? refsKept(repo, key, compute) : compute();
}

export function commitKept(repo, commit, compute) {
  return keeping ? remember(forever, `${repo}\n${commit}`, compute) : compute();
}

export function keptFor(ms, repo, paths, compute) {
  if (!keeping) return compute();
  const key = [repo, ...paths].join("\n");
  const mark = [refsMark(repo), ...paths.map(stampOf)].join("|");
  const before = recent.get(key);
  if (before?.mark === mark && Date.now() - before.at < ms) return before.value;
  const value = compute();
  recent.set(key, { mark, at: Date.now(), value });
  value.catch(() => recent.delete(key));
  return value;
}
