import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { gitAs, outgoingCommits, remoteHistory } from "../git.mjs";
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
    } else if (/^\0[0-9a-f]{40,64}\0/.test(raw)) {
      const [, sha, who, first, end] = raw.split("\0");
      commit = sha;
      file = undefined;
      hunk = undefined;
      message = { path: "commit message", commit, added: [[1, first]] };
      files.push({ path: "commit author", commit, added: [[1, who]] }, message);
      if (end !== undefined) message = undefined;
    } else if (raw.startsWith("diff --")) {
      file = { path: "", commit, added: [], content: true };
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

const outgoingChanges = (repo, head, remote) => addedLines(execFileSync("git", [...HISTORY, head, "--stdin"], {
  cwd: repo, input: remote, encoding: "utf8", maxBuffer: 1 << 30,
  env: { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" }, stdio: ["pipe", "pipe", "pipe"],
}));

const slash = (path) => path.replace(/[\\/]+/g, "/");

function privateChanges(files, home) {
  const normalize = (text) => process.platform === "win32" ? slash(text).toLowerCase() : slash(text);
  const roots = [homedir(), home].filter(Boolean).map(normalize).filter((path) => path !== "/");
  const places = roots.map((path) => new RegExp(`(?<![\\w/])${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^\\w.-])`));
  const paths = files.filter(({ content }) => content).flatMap(({ path, commit, added }) =>
    added.filter(([, text]) => {
      const line = normalize(text).replace(/\bfile:\/(?=[a-z]:\/)/gi, "");
      return places.some((place) => place.test(line));
    })
      .map(([line]) => ({ rule: "paths/local", path, line, commit, what: "An added line contains this computer's home or Achentic folder." })));
  return [...keyCheck(files), ...paths];
}

async function repairHistory(repo, allowed, home, { account, published }) {
  const head = ask(repo, "rev-parse", "HEAD").trim();
  const remote = remoteHistory(repo);
  const found = privateChanges(outgoingChanges(repo, head, remote), home).filter((one) => !allowed(one));
  if (!found.length) return;
  const local = new Map();
  for (const [commit, parents] of outgoingCommits(repo, head, remote)) {
    if (!(await published(commit))) local.set(commit, parents.split(" ").filter(Boolean));
  }
  if (!found.some(({ commit }) => local.has(commit))) return;
  let first = head;
  while (local.has(first)) [first] = local.get(first);
  const parents = [...new Set([first, ...[...local.values()].flat()].filter((parent) => parent && !local.has(parent)))];
  const tree = ask(repo, "rev-parse", `${head}^{tree}`).trim();
  const repaired = await gitAs(repo, account, "commit-tree", tree, ...parents.flatMap((parent) => ["-p", parent]), "-m", "Save the current ticket work");
  if (privateChanges(outgoingChanges(repo, repaired, remote), home).some((one) => !allowed(one))) return;
  await gitAs(repo, account, "update-ref", "HEAD", repaired, head);
  return true;
}

function allowedAt(repo, ref) {
  const lines = (textAt(repo, ref, ALLOWED) ?? "").split("\n").map((line) => /^([a-z]+\/\S+)\s+(\S.*?:\d+)\s+\S/.exec(line)).filter(Boolean);
  const places = new Set(lines.map(([, rule, place]) => `${rule} ${place}`));
  return ({ rule, path, line }) => rule !== "paths/local" && places.has(`${rule} ${path}:${line}`);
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
    has("paths/") ? "Use a project-relative path or get the folder at runtime. Commit the repair so Achentic can repair the unpublished history." : undefined,
    has("biome/") ? "Accepted for a biome/ rule: what the linter's own line above asks for." : undefined,
    has("packages/") ? "Take a version of the package without the hole, or do without the package." : undefined,
    `If a finding is a false alarm, write the line in an accepted form that does the same job. Only when none does, write into your report which line it is and why it is safe, and do not touch ${ALLOWED}, which only the owner may change.`,
  ].filter(Boolean);
}

export async function securityCheck(config) {
  const { repo, base, history, home } = config;
  const allowed = allowedAt(repo, base);
  const findingsAtHead = () => privateChanges(addedLines(ask(repo, ...HISTORY, `${base}..HEAD`)), home);
  const keys = async () => {
    const found = findingsAtHead();
    if (!history || !found.some((one) => !allowed(one))) return found;
    try {
      if (!(await repairHistory(repo, allowed, home, history))) return found;
    } catch {
      throw Object.assign(new CannotRun("Achentic could not repair the unpublished file history."), { found });
    }
    return findingsAtHead();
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

export function privateLeaving(repo, base, head, remote, home) {
  const allowed = allowedAt(repo, base);
  return privateChanges(outgoingChanges(repo, head, remote), home).filter((one) => !allowed(one)).slice(0, SHOWN_PLACES).map((one) => `${one.rule} in ${placeOf(one)}`);
}
