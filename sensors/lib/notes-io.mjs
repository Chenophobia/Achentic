import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { holdsKey } from "./keys.mjs";
import { withEntries } from "./log.mjs";
import { readText } from "../../orchestrator/lib/proc.mjs";

const STUB = /^# .*\n?$/;
const STALE_LOCK_MS = 120_000;
const LOCK_LOOK_MS = 100;
const LOCK_LOOKS = 150;
const PAGE = /^(?:(?:features|reference)\/.+|architecture|runbook)\.md$/;

function notesIn(folder) {
  if (!existsSync(folder)) return {};
  return Object.fromEntries(readdirSync(folder).filter((name) => name.endsWith(".md")).map((name) => [name.slice(0, -3), readText(join(folder, name))]));
}

function git(root, ...args) {
  const beside = existsSync(`${root}.git`) ? [`--git-dir=${root}.git`, `--work-tree=${root}`] : [];
  const own = [...beside, "-c", "user.name=Achentic", "-c", "user.email=achentic@localhost", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null"];
  for (let look = 1; ; look += 1) {
    try {
      return execFileSync("git", [...own, "-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    } catch (error) {
      if (look === LOCK_LOOKS || !String(error.stderr).includes("index.lock")) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, LOCK_LOOK_MS);
    }
  }
}

function openHistory(root) {
  if (!existsSync(join(root, ".git")) && !existsSync(`${root}.git`)) {
    const sameDisk = statSync(dirname(root)).dev === statSync(root).dev;
    execFileSync("git", ["init", "-q", ...(sameDisk ? [`--separate-git-dir=${root}.git`] : []), root], { stdio: "ignore" });
  }
  const lock = resolve(root, git(root, "rev-parse", "--git-path", "index.lock"));
  const held = statSync(lock, { throwIfNoEntry: false });
  if (held && Date.now() - held.mtimeMs > STALE_LOCK_MS) rmSync(lock);
}

function write(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, text);
  renameSync(`${file}.tmp`, file);
}

function commit(root, paths, message) {
  if (paths.length === 0) return;
  git(root, "add", "-f", "--", ...paths);
  if (git(root, "status", "--porcelain", "--untracked-files=no", "--", ...paths) !== "") git(root, "commit", "-q", "-m", message, "--", ...paths);
}

function pagesIn(folder) {
  if (!existsSync(folder)) return {};
  const names = readdirSync(folder, { recursive: true }).filter((name) => PAGE.test(name));
  return Object.fromEntries(names.map((name) => [name, readText(join(folder, name))]).filter(([, text]) => !STUB.test(text)));
}

const draftOf = ({ drafts, draft }) => join(drafts, draft);

function mergeText(current, base, own, union) {
  const scratch = mkdtempSync(join(tmpdir(), "achentic-merge-"));
  try {
    const files = [current, base, own].map((text, at) => {
      writeFileSync(join(scratch, String(at)), text ?? "");
      return join(scratch, String(at));
    });
    return execFileSync("git", ["merge-file", "-p", ...(union ? ["--union"] : []), ...files], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return undefined;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function merged(request, union) {
  const dir = draftOf(request);
  const current = pagesIn(join(request.root, request.project));
  const base = pagesIn(join(dir, "base"));
  const own = pagesIn(join(dir, "new"));
  const pages = {};
  const gone = [];
  const conflicts = [];
  for (const name of new Set([...Object.keys(base), ...Object.keys(own)])) {
    const was = base[name];
    const now = current[name];
    const next = own[name];
    if (next === was || next === now) continue;
    if (next === undefined) {
      if (now === was) gone.push(name);
    } else if (now === was || now === undefined) pages[name] = next;
    else {
      const both = mergeText(now, was, next, union);
      if (both === undefined) conflicts.push(name);
      else pages[name] = both;
    }
  }
  return { pages, gone, conflicts, current };
}

function writePages(folder, pages) {
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(pages)) write(join(folder, name), text);
}

function fill(request, base, own) {
  const dir = draftOf(request);
  rmSync(dir, { recursive: true, force: true });
  writePages(join(dir, "base"), base);
  writePages(join(dir, "new"), own);
  return { dir: join(dir, "new") };
}

function connected(root) {
  if (readdirSync(root).length === 0) throw new Error("the disk is not there");
}

function store(root, project, wanted, message, gone) {
  openHistory(root);
  const paths = [...Object.keys(wanted), ...gone].map((path) => relative(root, join(root, project, path)));
  commit(root, paths.filter((path) => existsSync(join(root, path))), `${project}: as it stood before`);
  for (const [path, text] of Object.entries(wanted)) write(join(root, project, path), text);
  for (const path of gone) rmSync(join(root, project, path), { force: true });
  commit(root, paths, message);
}

function record({ root, project, drafts, preamble, entries = [], files = {}, create = {}, message, draft, union }) {
  const home = join(root, project);
  const log = join(home, "decisions.md");
  const missing = Object.entries(create).filter(([path]) => !existsSync(join(home, path)));
  const drafted = draft !== undefined && existsSync(draftOf({ drafts, draft }));
  const { pages = {}, gone = [], conflicts = [] } = drafted ? merged({ root, project, drafts, draft }, union) : {};
  if (conflicts.length > 0) return { clash: conflicts };
  const wanted = { ...Object.fromEntries(missing), ...files, ...pages };
  const before = readText(log);
  if (entries.length > 0 || before === undefined) wanted["decisions.md"] = withEntries(before ?? preamble, entries);
  const refused = Object.entries(wanted).find(([path, text]) => holdsKey(text) || holdsKey(readText(join(home, path)) ?? ""));
  if (refused) return { refused: relative(root, join(home, refused[0])) };
  store(root, project, wanted, message, gone);
  if (drafted) rmSync(draftOf({ drafts, draft }), { recursive: true, force: true });
  return { saved: true };
}

function save(request) {
  const { root, project, first } = request;
  statSync(root);
  if (!first) connected(root);
  if (!first && !existsSync(join(root, project, "decisions.md"))) return { away: "missing" };
  try {
    return record(request);
  } catch {
    return { failed: true };
  }
}

function logOf({ root, project }) {
  connected(root);
  return readText(join(root, project, "decisions.md"));
}

function load(request) {
  const log = logOf(request);
  if (log === undefined) return { away: "missing" };
  const home = join(request.root, request.project);
  return { log, tickets: notesIn(join(home, "tickets")), releases: notesIn(join(home, "releases")) };
}

const OPS = {
  look: (request) => (logOf(request) === undefined ? { away: "missing" } : {}),
  read: load,
  held: ({ root, project, moved }) => {
    if (moved) connected(root);
    else statSync(root);
    return { log: readText(join(root, project, "decisions.md")) };
  },
  save,
  draft: (request) => {
    connected(request.root);
    const current = pagesIn(join(request.root, request.project));
    const { pages = {}, gone = [] } = request.from && existsSync(draftOf({ ...request, draft: request.from })) ? merged({ ...request, draft: request.from }, false) : {};
    const own = { ...current, ...pages };
    for (const name of gone) delete own[name];
    return fill(request, current, own);
  },
  drafted: (request) => {
    connected(request.root);
    const files = pagesIn(join(draftOf(request), "new"));
    const base = pagesIn(join(draftOf(request), "base"));
    return { files, base, refused: Object.keys(files).find((name) => holdsKey(files[name])) };
  },
  accept: (request) => {
    connected(request.root);
    rmSync(draftOf(request), { recursive: true, force: true });
    renameSync(`${draftOf(request)}.next`, draftOf(request));
    return {};
  },
  drop: (request) => {
    rmSync(draftOf(request), { recursive: true, force: true });
    return {};
  },
  drafts: ({ drafts }) => ({ ids: existsSync(drafts) ? readdirSync(drafts) : [] }),
  copy: ({ root, project, to }) => {
    connected(root);
    const from = join(root, project);
    const pages = (folder) => (existsSync(folder) ? readdirSync(folder, { recursive: true }).filter((name) => name.endsWith(".md")) : []);
    const names = pages(from);
    mkdirSync(to, { recursive: true });
    for (const name of names) {
      const text = readText(join(from, name));
      if (text !== readText(join(to, name))) write(join(to, name), text);
    }
    for (const name of pages(to)) if (!names.includes(name)) rmSync(join(to, name));
    return {};
  },
};

const request = JSON.parse(readFileSync(0, "utf8"));
let answer;
try {
  answer = OPS[request.op](request);
} catch {
  answer = { away: "unreadable" };
}
process.stdout.write(JSON.stringify(answer));
