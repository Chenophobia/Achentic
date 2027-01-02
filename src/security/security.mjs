import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { isPackageFile, packageCheck } from "./holes.mjs";
import { keyCheck, redact } from "./keys.mjs";
import { ACCEPTED, CannotRun, codeCheck } from "./unsafe.mjs";

export const ALLOWED = "scripts/security-allow.txt";

const LINTER = "@biomejs/biome";
const HISTORY = ["-c", "core.quotePath=false", "-c", "log.showRoot=true", "-c", "log.showSignature=false", "log", "--no-color", "--no-ext-diff", "--no-textconv", "--text", "--raw", "--patch", "--cc", "--unified=0", "--find-renames", "--src-prefix=a/", "--dst-prefix=b/", "--no-notes", "--format=%x00%H%x00%an <%ae>, %cn <%ce>%x00%B%x00"];
const SHOWN_PLACES = 5;

function ask(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", detached: true, maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "pipe"] });
}

function textAt(repo, ref, path) {
  try {
    return ask(repo, "show", `${ref}:${path}`);
  } catch {
    return undefined;
  }
}

const filesAt = (repo, ref) => ask(repo, "ls-tree", "-r", "-z", "--name-only", ref).split("\0").filter(Boolean);

function changes(repo, base) {
  const fields = ask(repo, "diff", "--name-status", "-z", "--find-renames", base, "HEAD").split("\0").filter(Boolean);
  const found = [];
  for (let at = 0; at < fields.length; ) {
    const moved = /^[RC]/.test(fields[at]);
    const [before, path] = moved ? [fields[at + 1], fields[at + 2]] : [fields[at + 1], fields[at + 1]];
    found.push({ path, before });
    at += moved ? 3 : 2;
  }
  return found;
}

const unquoted = (path) => path.replace(/^"(.*)"$/, "$1");
const nameOf = (path, commit) => ({ path, commit, named: true, added: [[1, path]] });

function addedLines(log) {
  const files = [];
  let commit;
  let message;
  let file;
  let hunk;
  for (const raw of log.split("\n")) {
    if (message !== undefined) {
      message.added.push([message.added.length + 1, raw.split("\0")[0]]);
      if (raw.includes("\0")) message = undefined;
    } else if (raw.startsWith("\0")) {
      const [, sha, who, first, end] = raw.split("\0");
      commit = sha;
      file = undefined;
      hunk = undefined;
      message = { path: "commit message", commit, added: [[1, first]] };
      files.push({ path: "commit author", commit, added: [[1, who]] }, message);
      if (end !== undefined) message = undefined;
    } else if (raw.startsWith("diff --")) {
      file = { path: "", commit, added: [] };
      hunk = undefined;
      files.push(file);
    } else if (file === undefined && raw.startsWith(":")) {
      const [head, ...paths] = raw.split("\t");
      if (/ [ACR]+\d*$/.test(head)) files.push(nameOf(unquoted(paths.at(-1)), commit));
    } else if (file !== undefined && hunk === undefined && raw.startsWith("+++ ")) {
      file.path = unquoted(raw.slice(4).replace(/\t$/, "")).replace(/^b\//, "");
    } else if (file !== undefined && raw.startsWith("@@")) {
      const [, ats, line] = /^(@+) .*?\+(\d+)/.exec(raw);
      hunk = { columns: ats.length - 1, line: Number(line) };
    } else if (hunk !== undefined && !raw.startsWith("\\")) {
      const marks = raw.slice(0, hunk.columns);
      if (marks.includes("-")) continue;
      if (/^\++$/.test(marks)) file.added.push([hunk.line, raw.slice(hunk.columns).replaceAll("\0", "")]);
      hunk.line += 1;
    }
  }
  return files;
}

const keysAdded = (repo, ...range) => keyCheck(addedLines(ask(repo, ...HISTORY, ...range)));
const OUTGOING = ["--not", "--remotes=origin"];

function repairHistory(repo, scratch, allowed) {
  const head = ask(repo, "rev-parse", "HEAD").trim();
  const found = addedLines(ask(repo, ...HISTORY, head, ...OUTGOING)).flatMap((file) =>
    keyCheck([file]).filter((one) => !allowed(one)).map((one) => ({ ...one, path: file.path })));
  if (!found.length) return;
  const order = ask(repo, "rev-list", "--topo-order", "--reverse", head, ...OUTGOING, "--remotes=origin-tags").trim().split("\n");
  const unpublished = new Set(order);
  const paths = [...new Set(found.map(({ path }) => path))];
  if (found.some(({ commit, path }) => !unpublished.has(commit) || path === "commit author" || path === "commit message")) return;
  const entryAt = (commit, path) => ask(repo, "--literal-pathspecs", "ls-tree", "-r", "-z", commit, "--", path)
    .split("\0").find((entry) => entry.slice(entry.indexOf("\t") + 1) === path);
  const checked = new Map();
  function hasKey(entry, path) {
    if (!entry) return false;
    if (keyCheck([nameOf(path)]).length) return true;
    const [, type, blob] = entry.split("\t", 1)[0].split(" ");
    if (type !== "blob") return false;
    if (!checked.has(blob)) {
      const added = ask(repo, "cat-file", "blob", blob).split("\n").map((line, at) => [at + 1, line]);
      checked.set(blob, keyCheck([{ path, added }]).length > 0);
    }
    return checked.get(blob);
  }
  const clean = new Map(paths.map((path) => [path, entryAt(head, path)]));
  if (paths.some((path) => hasKey(clean.get(path), path))) return;
  const folder = mkdtempSync(join(scratch, "history-"));
  const edited = new Map();
  const rewrite = (args, input, encoding = "utf8") => execFileSync("git", args, {
    cwd: repo, input, encoding, env: { ...process.env, GIT_INDEX_FILE: join(folder, "index") }, stdio: ["pipe", "pipe", "pipe"],
  });
  try {
    for (const commit of order) {
      const raw = rewrite(["cat-file", "commit", commit], undefined, "latin1");
      const end = raw.indexOf("\n\n");
      const headers = raw.slice(0, end);
      let next = headers.replace(/^parent (\w+)$/gm, (line, parent) => edited.has(parent) ? `parent ${edited.get(parent)}` : line);
      const changes = paths.filter((path) => hasKey(entryAt(commit, path), path));
      if (changes.length) {
        rewrite(["read-tree", commit]);
        const zero = "0".repeat(commit.length);
        const removals = changes.map((path) => `0 ${zero}\t${path}\0`).join("");
        const replacements = changes.map((path) => clean.get(path)).filter(Boolean).map((entry) => `${entry}\0`).join("");
        rewrite(["update-index", "-z", "--index-info"], removals + replacements);
        next = next.replace(/^tree \w+/m, `tree ${rewrite(["write-tree"]).trim()}`);
      }
      if (next === headers) continue;
      next = next.replace(/\n(?:gpgsig(?:-sha256)?|mergetag) [^\n]*(?:\n [^\n]*)*/g, "");
      edited.set(commit, rewrite(["hash-object", "-t", "commit", "-w", "--stdin"], Buffer.from(next + raw.slice(end), "latin1")).trim());
    }
    const repaired = edited.get(head);
    if (!repaired || keysAdded(repo, repaired, ...OUTGOING).some((one) => !allowed(one))) return;
    if (ask(repo, "rev-parse", `${head}^{tree}`) !== ask(repo, "rev-parse", `${repaired}^{tree}`)) return;
    ask(repo, "update-ref", "HEAD", repaired, head);
    return true;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function allowedAt(repo, ref) {
  const lines = (textAt(repo, ref, ALLOWED) ?? "").split("\n").map((line) => /^([a-z]+\/\S+)\s+(\S.*?:\d+)\s+\S/.exec(line)).filter(Boolean);
  const places = new Set(lines.map(([, rule, place]) => `${rule} ${place}`));
  return ({ rule, path, line }) => places.has(`${rule} ${path}:${line}`);
}

function usesLinter(text) {
  try {
    const { dependencies, devDependencies, optionalDependencies } = JSON.parse(text);
    return LINTER in { ...dependencies, ...devDependencies, ...optionalDependencies };
  } catch {
    return false;
  }
}

function linterAbove(repo, dir) {
  const bin = join(repo, dir, "node_modules/.bin", process.platform === "win32" ? "biome.cmd" : "biome");
  if (existsSync(bin)) return bin;
  return dir === "" ? undefined : linterAbove(repo, dirname(dir) === "." ? "" : dirname(dir));
}

function linterProjects(repo, packages) {
  const named = packages
    .filter(({ path, head, base }) => basename(path) === "package.json" && (usesLinter(head) || usesLinter(base)))
    .map(({ path }) => (dirname(path) === "." ? "" : dirname(path)))
    .map((dir) => ({ dir, bin: linterAbove(repo, dir) }));
  const installed = ({ dir, bin }) => dir === "" || bin !== undefined || existsSync(join(repo, dir, "node_modules"));
  return { projects: named.filter(installed), unchecked: named.filter((one) => !installed(one)).map(({ dir }) => `${dir} names the linter Biome but has nothing installed, so only Achentic's own rules looked there`) };
}

function ticketFiles(repo, base) {
  const from = ask(repo, "merge-base", base, "HEAD").trim();
  const both = ({ path, before = path }) => ({ path, before, head: textAt(repo, "HEAD", path), base: textAt(repo, from, before) });
  const changed = changes(repo, from);
  const was = new Map(changed.map(({ path, before }) => [path, before]));
  const packages = [...new Set([...filesAt(repo, "HEAD"), ...filesAt(repo, from)])].filter(isPackageFile).map((path) => both({ path, before: was.get(path) }));
  return { code: changed.map(both), packages };
}

async function outcomeOf(name, check) {
  try {
    const found = await check();
    return { name, notes: [], ...(Array.isArray(found) ? { findings: found } : found) };
  } catch (error) {
    const problem = error instanceof CannotRun ? error.message : String(error.message ?? error).split("\n")[0];
    return { name, notes: [], findings: error.found ?? [], problem };
  }
}

function allThree(config, keys, { code, packages }) {
  return Promise.all([
    outcomeOf("keys", keys),
    outcomeOf("unsafe code", async () => {
      const { projects, unchecked } = linterProjects(config.repo, packages);
      return { findings: await codeCheck(code, { projects, config }), unchecked };
    }),
    outcomeOf("packages", () => packageCheck(packages, config)),
  ]);
}

const placeOf = ({ path, line, commit }) => `${redact(path)}:${line}${commit === undefined ? "" : ` (commit ${commit.slice(0, 10)})`}`;
const lineFor = (one) => `- ${one.rule} in ${placeOf(one)}: ${one.what}`;

function adviceFor(config, findings) {
  const has = (group) => findings.some(({ rule }) => rule.startsWith(group));
  const accepted = Object.entries(ACCEPTED).filter(([name]) => findings.some(({ rule }) => rule === `unsafe/${name}`));
  return [
    ...accepted.map(([name, forms]) => `Accepted for unsafe/${name}: ${forms}.`),
    has("keys/") ? "Take the key out of the files and commit the work again. Achentic repairs unpublished file history before sending it. Read the value from the environment instead. In a test, put a made-up value together while the test runs." : undefined,
    has("biome/") ? "Accepted for a biome/ rule: what the linter's own line above asks for." : undefined,
    has("packages/") ? "Take a version of the package without the hole, or do without the package." : undefined,
    `If a finding is a false alarm, write the line in an accepted form that does the same job. Only when none does, write into your report which line it is and why it is safe, and do not touch ${ALLOWED}, which only the owner may change.`,
  ].filter(Boolean);
}

export async function securityCheck(config) {
  const { repo, base, scratch } = config;
  const allowed = allowedAt(repo, base);
  const keys = () => {
    const found = keysAdded(repo, `${base}..HEAD`);
    if (!scratch || !found.some((one) => !allowed(one))) return found;
    try {
      if (!repairHistory(repo, scratch, allowed)) return found;
    } catch {
      throw Object.assign(new CannotRun("Achentic could not repair the unpublished file history."), { found });
    }
    return keysAdded(repo, `${base}..HEAD`);
  };
  const outcomes = await allThree(config, keys, ticketFiles(repo, base));
  const findings = outcomes.flatMap((one) => one.findings).filter((one) => !allowed(one));
  const problems = outcomes.filter((one) => one.problem !== undefined).map((one) => `${one.name}: ${one.problem}`);
  const text = findings.length === 0 ? "" : `${findings.map(lineFor).join("\n")}\n\n${adviceFor(config, findings).join("\n")}`;
  return { count: findings.length, text, problems };
}

export async function cannotCheck(config) {
  const { projects } = linterProjects(config.repo, ticketFiles(config.repo, "HEAD").packages);
  const files = [{ dir: "" }, ...projects].map(({ dir }) => ({ path: join(dir, "rehearsal.js").replaceAll("\\", "/"), head: "export const rehearsal = 1;\n" }));
  return (await outcomeOf("unsafe code", () => codeCheck(files, { projects, config }))).problem;
}

export function keysLeaving(repo, base, head = "HEAD") {
  const allowed = allowedAt(repo, base);
  return keysAdded(repo, head, ...OUTGOING).filter((one) => !allowed(one)).slice(0, SHOWN_PLACES).map((one) => `${one.rule} in ${placeOf(one)}`);
}
