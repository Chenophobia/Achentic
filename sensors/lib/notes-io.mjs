import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { parseLog, withEntries } from "./log.mjs";

const KEYS = [
  /sk-ant-[A-Za-z0-9_-]{16,}/,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{35}/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  /discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]{20,}/,
  /(?:password|passwd|secret|token|api[_-]?key)["']?\s*[=:]\s*["']?(?=[\w/+-]*\d)(?=[\w/+-]*[A-Za-z])[\w/+-]{16,}/i,
];
const SECRET_NAME = /TOKEN|SECRET|PASSWORD|_KEY|APIKEY|WEBHOOK|_DSN|HEARTBEAT_URL/;
const STALE_LOCK_MS = 120_000;

function holdsKey(text) {
  const own = Object.entries(process.env).some(([name, value]) => SECRET_NAME.test(name) && value.length >= 12 && text.includes(value));
  return own || KEYS.some((shape) => shape.test(text));
}

function read(file) {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
}

function notesIn(folder) {
  if (!existsSync(folder)) return {};
  return Object.fromEntries(readdirSync(folder).filter((name) => name.endsWith(".md")).map((name) => [name.slice(0, -3), read(join(folder, name))]));
}

function git(root, ...args) {
  const beside = existsSync(`${root}.git`) ? [`--git-dir=${root}.git`, `--work-tree=${root}`] : [];
  const own = [...beside, "-c", "user.name=Achentic", "-c", "user.email=achentic@localhost", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null"];
  return execFileSync("git", [...own, "-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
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

function record({ root, project, first, preamble,entries = [], onlyNew, files = {}, create = {}, message }) {
  const home = join(root, project);
  const log = join(home, "decisions.md");
  const missing = Object.entries(create).filter(([path]) => !existsSync(join(home, path)));
  const wanted = { ...Object.fromEntries(missing), ...files };
  const before = read(log);
  const held = new Set(onlyNew ? parseLog(before).entries.map((entry) => entry.id) : []);
  const added = entries.filter((entry) => !held.has(entry.id));
  if (added.length > 0 || first) wanted["decisions.md"] = withEntries(before ?? preamble, added);
  const refused = Object.entries(wanted).find(([path, text]) => holdsKey(text) || holdsKey(read(join(home, path)) ?? ""));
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
  return read(join(root, project, "decisions.md"));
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
