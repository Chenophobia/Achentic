import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { holdsKey } from "./keys.mjs";
import { withEntries } from "./log.mjs";
import { readText } from "../../orchestrator/lib/proc.mjs";

const STALE_LOCK_MS = 120_000;
const LOCK_LOOK_MS = 100;
const LOCK_LOOKS = 150;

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

function connected(root) {
  if (readdirSync(root).length === 0) throw new Error("the disk is not there");
}

function store(root, project, wanted, message) {
  openHistory(root);
  const paths = Object.keys(wanted).map((path) => relative(root, join(root, project, path)));
  commit(root, paths.filter((path) => existsSync(join(root, path))), `${project}: as it stood before`);
  for (const [path, text] of Object.entries(wanted)) write(join(root, project, path), text);
  commit(root, paths, message);
}

function record({ root, project, preamble, entries = [], files = {}, create = {}, message }) {
  const home = join(root, project);
  const log = join(home, "decisions.md");
  const missing = Object.entries(create).filter(([path]) => !existsSync(join(home, path)));
  const wanted = { ...Object.fromEntries(missing), ...files };
  const before = readText(log);
  if (entries.length > 0 || before === undefined) wanted["decisions.md"] = withEntries(before ?? preamble, entries);
  const refused = Object.entries(wanted).find(([path, text]) => holdsKey(text) || holdsKey(readText(join(home, path)) ?? ""));
  if (refused) return { refused: relative(root, join(home, refused[0])) };
  store(root, project, wanted, message);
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
};

const request = JSON.parse(readFileSync(0, "utf8"));
let answer;
try {
  answer = OPS[request.op](request);
} catch {
  answer = { away: "unreadable" };
}
process.stdout.write(JSON.stringify(answer));
