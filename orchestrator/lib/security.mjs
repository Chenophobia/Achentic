import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { isPackageFile, packageCheck } from "./holes.mjs";
import { keyCheck, redact } from "./keys.mjs";
import { notify } from "./notify.mjs";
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
  const bin = join(repo, dir, "node_modules/.bin/biome");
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

function allFiles(repo) {
  const isFile = (path) => existsSync(join(repo, path)) && lstatSync(join(repo, path)).isFile();
  const code = ask(repo, "ls-files", "-z").split("\0").filter(Boolean).filter(isFile).map((path) => ({ path, head: readFileSync(join(repo, path), "utf8") }));
  return { code, packages: code.filter(({ path }) => isPackageFile(path)) };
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
    has("keys/") ? `A key must leave the history of this branch, because a push carries every commit: a new commit that deletes it is not enough. Run git reset --soft $(git merge-base ${config.base} HEAD), take the key out, and commit the work again. Read the value from the environment instead, and never write it down anywhere. In a test, put a made-up value together while the test runs.` : undefined,
    has("biome/") ? "Accepted for a biome/ rule: what the linter's own line above asks for." : undefined,
    has("packages/") ? "Take a version of the package without the hole, or do without the package." : undefined,
    `If a finding is a false alarm, write the line in an accepted form that does the same job. Only when none does, write into your report which line it is and why it is safe, and do not touch ${ALLOWED}, which only the owner may change.`,
  ].filter(Boolean);
}

export async function securityCheck(config, state, job) {
  const { repo, base } = config;
  const allowed = allowedAt(repo, base);
  const outcomes = await allThree(config, () => keysAdded(repo, `${base}..HEAD`), ticketFiles(repo, base));
  const findings = outcomes.flatMap((one) => one.findings).filter((one) => !allowed(one));
  const notes = outcomes.flatMap((one) => one.notes);
  const problems = outcomes.filter((one) => one.problem !== undefined).map((one) => `${one.name}: ${one.problem}`);
  const found = findings.map(lineFor).join("\n");
  state.saveOutput(`${job.id}-security.txt`, [
    `${findings.length} found, ${notes.length} known before this ticket`,
    found,
    ...(notes.length > 0 ? ["Known before this ticket, so they do not stop it:", ...notes.map(lineFor)] : []),
    ...outcomes.flatMap((one) => one.unchecked ?? []),
    ...problems.map((problem) => `could not run: ${problem}`),
  ].filter(Boolean).join("\n").concat("\n"));
  if (notes.length > 0) await notify(config, state, `${job.label}: ${notes.length} known hole(s) in packages were there before this ticket`, `They do not stop it. They stand in logs/${job.id}-security.txt`);
  if (problems.length > 0) return { kind: "block", message: `Security checks could not run: ${problems.join("; ")}${found === "" ? "" : `\nWhat the others found:\n${found}`}` };
  if (findings.length > 0) return { kind: "retry", message: `Security checks found ${findings.length} problem(s) in this change:\n${found}\n\n${adviceFor(config, findings).join("\n")}` };
  return { kind: "ok" };
}

export function guardPush(config, ref, name = ref) {
  const allowed = allowedAt(config.repo, config.base);
  const found = keysAdded(config.repo, ref, "--not", "--remotes=origin").filter((one) => !allowed(one));
  if (found.length === 0) return;
  const places = found.slice(0, SHOWN_PLACES).map((one) => `${one.rule} in ${placeOf(one)}`).join(", ");
  const more = found.length > SHOWN_PLACES ? ` and ${found.length - SHOWN_PLACES} more` : "";
  throw new Error(`Nothing was pushed, because a key would have left this machine: ${places}${more}. It has to leave the history of ${name}; a new commit that deletes it is not enough`);
}

export async function checkProject(config) {
  const { repo } = config;
  const files = allFiles(repo);
  const allowed = allowedAt(repo, "HEAD");
  const lines = ({ path, head }) => ({ path, added: head.replaceAll("\0", "").split("\n").map((text, at) => [at + 1, text]) });
  const outcomes = await allThree(config, () => keyCheck(files.code.flatMap((one) => [lines(one), nameOf(one.path)])), files);
  const sections = outcomes.map(({ name, findings, problem, unchecked = [] }) => ({ name, problem, unchecked, findings: findings.filter((one) => !allowed(one)) }));
  const at = new Date().toISOString();
  const file = join(config.home, "security", `${at.replace(/[:.]/g, "-")}.md`);
  const text = sections.flatMap(({ name, findings, problem, unchecked }) => [
    `## ${name}: ${findings.length}`,
    "",
    ...unchecked,
    ...(problem === undefined ? [] : [`Could not run to the end: ${problem}`, ""]),
    ...findings.map(lineFor),
    "",
  ]);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, `# Security check of ${basename(repo)}, ${at}\n\n${text.join("\n").trimEnd()}\n`, { mode: 0o600 });
  return {
    lines: [...sections.map(({ name, findings, problem }) => `${name}: ${findings.length} found${problem === undefined ? "" : `, could not run to the end: ${problem}`}`), `report: ${file}`],
    complete: sections.every(({ problem }) => problem === undefined),
  };
}
