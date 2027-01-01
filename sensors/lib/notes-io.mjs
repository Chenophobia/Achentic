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
  const own = ["-c", "user.name=Achentic", "-c", "user.email=achentic@localhost", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null"];
  return execFileSync("git", [...own, "-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function openHistory(root) {
  if (!existsSync(join(root, ".git"))) {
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

function save({ root, project, first, preamble, entries = [], onlyNew, files = {}, create = {}, message }) {
  statSync(root);
  const home = join(root, project);
  const log = join(home, "decisions.md");
  if (!first && !existsSync(log)) return { away: "unreadable" };
  const missing = Object.entries(create).filter(([path]) => !existsSync(join(home, path)));
  const wanted = { ...Object.fromEntries(missing), ...files };
  const before = read(log);
  const held = new Set(onlyNew ? parseLog(before).entries.map((entry) => entry.id) : []);
  const added = entries.filter((entry) => !held.has(entry.id));
  if (added.length > 0 || first) wanted["decisions.md"] = withEntries(before ?? preamble, added);
  const refused = Object.entries(wanted).find(([, text]) => holdsKey(text));
  if (refused) return { refused: relative(root, join(home, refused[0])) };
  openHistory(root);
  const paths = Object.entries(wanted).map(([path, text]) => {
    write(join(home, path), text);
    return relative(root, join(home, path));
  });
  if (paths.length === 0) return { saved: true };
  git(root, "add", "-f", "--", ...paths);
  if (git(root, "status", "--porcelain", "--untracked-files=no", "--", ...paths) !== "") git(root, "commit", "-q", "-m", message, "--", ...paths);
  return { saved: true };
}

function load({ root, project }) {
  const home = join(root, project);
  return { log: readFileSync(join(home, "decisions.md"), "utf8"), tickets: notesIn(join(home, "tickets")), releases: notesIn(join(home, "releases")) };
}

const OPS = {
  look: ({ root, project }) => (readFileSync(join(root, project, "decisions.md")), {}),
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
