import { mkdirSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { everyChoice, isConstant, isGlued, leadingPieces, origin, startOf } from "./glued.mjs";
import { calls, declarationOf, hasInput, importsOf, isAllowedAddress, isChecked, isVettedHere, read, spacesOf } from "./input.mjs";
import { run } from "./proc.mjs";
import { inScratch } from "./scratch.mjs";
import { CONTROL_BLOCK, expressionEnd, lineAt, listAt, opening } from "./source.mjs";

export class CannotRun extends Error {}

const CODE_FILE = /\.[cm]?[jt]sx?$/;
const BIOME_LIMIT_MS = 50_000;
const FAR_ENOUGH = 300;
const SHELL = /^["'`](?:\/(?:usr\/)?bin\/)?(?:sh|bash|zsh|dash|cmd|cmd\.exe|powershell)["'`]$/;
const SQLITE_NAME = /(?<![\w$])(?:db|database|sqlite|[\w$]*(?:Db|DB|Database))(?:\s*\(\s*\))?\s*\??$/;
const DATABASE_NAME = /(?<![\w$])(?:db|dbClient|database|sqlite|sql|conn|connection|pool|client|trx|tx|prisma|knex|sequelize|pg|mysql|[\w$]*(?:Db|DB|Database|Pool|Connection))(?:\s*\(\s*\))?\s*\??$/;
const TAKES_SQL = { query: DATABASE_NAME, prepare: DATABASE_NAME, exec: DATABASE_NAME, execute: DATABASE_NAME, raw: DATABASE_NAME, unsafe: DATABASE_NAME, all: SQLITE_NAME, run: SQLITE_NAME, each: SQLITE_NAME, $queryRawUnsafe: /(?:)/, $executeRawUnsafe: /(?:)/ };
const ROW_WORDS = /^[\s(]*(?:select|insert|update|delete|replace|with|merge|call)\s/i;
const TABLE_WORDS = /^[\s(]*(?:create|alter|drop|truncate|grant)\s/i;
const READS_AND_WRITES = ["readFile", "readFileSync", "writeFile", "writeFileSync", "appendFile", "appendFileSync", "createReadStream", "createWriteStream", "unlink", "unlinkSync", "rmSync", "rmdir", "rmdirSync", "readdir", "readdirSync", "mkdirSync", "copyFile", "copyFileSync", "renameSync", "openSync", "cpSync", "opendir", "opendirSync"];
const SHARED_NAMES = ["rm", "mkdir", "rename", "open", "cp", "truncate", "chmod", "symlink"];
const SECRET_WORDS = /\b(?:token|secret|password|passwd|passcode|nonce|salt|otp|csrf|auth)\b|\bapi key\b|\bsession (?:id|key)\b|\b(?:reset|invite|verification|verify|login) code\b/;
const COUNT_WORDS = /\b(?:count|max|min|length|size|usage|total|index|color|limit|number|used|cost)\b/;
const SAFE_START = /^(?:\/(?![/\\])[^]|\?|#|https?:\/\/[^/]+\/)/;
const SETS_HEADER = /(?:\.\s*(?:setHeader|header|appendHeader)|(?:(?<![\w$])(?:res|response|reply)\s*\.(?:\s*\w+\s*\([^()]*\)\s*\.)*|[Hh]eaders\s*\.)\s*(?:set|append))\s*$/;
const AS_ADDRESS = /(?<!\s)\s*\.\s*(?:href|toString\s*\(\s*\))$/;
const OWN_URL = /^(?:new\s+URL\s*\(\s*)?(?:(?:window|document|self)\s*\.\s*)?location(?:\s*\.\s*href)?\s*\)?(?:\s*\.\s*split\s*\([^()]*\)\s*\[\s*0\s*\])?$/;
const OWN_ADDRESS = /^(?:window\s*\.\s*|document\s*\.\s*)?location\s*\.\s*(?:href|pathname|origin)|^(?:req|request)\s*\.\s*headers\s*(?:\.\s*host|\[\s*["']\s*["']\s*\])/;

const matches = (file, pattern) => [...file.code.matchAll(pattern)].map((found) => ({ at: found.index, end: found.index + found[0].length, found }));
const definedHere = (file, name) => new RegExp(`\\bfunction\\s+${name}\\b|\\b(?:const|let|var)\\s+${name}\\b`).test(file.code);

function callsFrom(file, module, { spaces, names, clear = names }) {
  const local = importsOf(file.source, module);
  const wanted = new Set(names);
  const renamed = new Map([...local].filter(([, name]) => wanted.has(name)));
  const needs = (name) => renamed.has(name) || (clear.includes(name) && !definedHere(file, name));
  const either = (words) => [...new Set(words)].map((word) => word.replaceAll("$", "\\$")).join("|");
  return calls(file, { spaces: either([...spaces, ...spacesOf(file.source, module)]), names: either([...names, ...renamed.keys()]), needs }).map((call) => ({ ...call, name: renamed.get(call.name) ?? call.name }));
}

const loose = (file, range) => isGlued(file, range) || hasInput(file, range);

function unsafeCommand(file, { name, args }) {
  const [program, list, ...rest] = args;
  if (program === undefined) return undefined;
  if (name === "exec" || name === "execSync") return loose(file, program) ? program : undefined;
  if (hasInput(file, program)) return program;
  const options = [list, ...rest].filter((one) => one !== undefined && file.code[one.start] === "{");
  const throughShell = options.some((one) => /\bshell\s*:\s*(?:true\b|["'`])/.test(file.code.slice(one.start, one.end)));
  const items = list !== undefined && file.code[list.start] === "[" ? listAt(file.code, list.start) : [];
  if (throughShell) return isGlued(file, program) ? program : items.find((one) => !isConstant(file, one) && !file.code.startsWith("...", one.start));
  if (!SHELL.test(file.source.slice(program.start, program.end))) return undefined;
  const flag = items.findIndex((one) => /^["'`](?:-\w*c|\/c)["'`]$/.test(file.source.slice(one.start, one.end)));
  const command = flag === -1 ? undefined : items[flag + 1];
  return command !== undefined && loose(file, command) ? command : undefined;
}

function commandFromText(file) {
  const promised = matches(file, /\b(?:const|let|var)\s+([\w$]+)\s*=\s*(?:[\w$]+\s*\.\s*)?promisify\s*\(\s*(?:[\w$]+\s*\.\s*)?exec\s*\)/g).map(({ found }) => found[1]);
  const direct = callsFrom(file, "child_process", { spaces: ["child_process", "childProcess"], names: ["exec", "execSync", "spawn", "spawnSync", "execFile", "execFileSync"] });
  const wrapped = promised.length === 0 ? [] : calls(file, { spaces: "promised", names: promised.join("|") }).map((call) => ({ ...call, name: "exec" }));
  return [...direct, ...wrapped]
    .filter((call) => unsafeCommand(file, call) !== undefined)
    .map(({ at }) => ({ at, what: "a command put together from text or taken from input; run a fixed program and give the values as separate arguments (execFile, spawn without a shell)" }));
}

function takenWhole(file, method, at, text) {
  if (!TAKES_SQL[method]?.test(file.code.slice(Math.max(0, at - 60), at))) return false;
  return !"{[".includes(file.code[origin(file, text).start]) && hasInput(file, text);
}

function queryFromText(file) {
  return matches(file, /\.\s*(query|prepare|exec|execute|raw|unsafe|all|get|run|each|\$queryRawUnsafe|\$executeRawUnsafe)\s*(?:<[^()]*>)?\s*\(/g).flatMap(({ at, end, found }) => {
    const [text] = listAt(file.code, end - 1);
    if (text === undefined) return [];
    if (takenWhole(file, found[1], at, text)) return [{ at, what: "a database question taken from input; write the question in the code and give the values as parameters" }];
    if (!isGlued(file, text)) return [];
    const start = startOf(file, text);
    if (!ROW_WORDS.test(start) && !(TABLE_WORDS.test(start) && hasInput(file, origin(file, text)))) return [];
    return [{ at, what: "a database question put together from text; give the values as parameters instead" }];
  });
}

function runsText(file) {
  const evals = matches(file, /(?<![\w$.])(?:(?:window|globalThis|global|self)\s*\.\s*)?eval\s*\(/g).filter(({ at }) => !/\bfunction\s*$/.test(file.code.slice(Math.max(0, at - 20), at)));
  return [...evals, ...matches(file, /\bnew\s+Function\s*\(/g)].flatMap(({ at, end }) =>
    listAt(file.code, end - 1).some((one) => !/^(["'`])\s*\1$/.test(file.code.slice(one.start, one.end))) ? [{ at, what: "text that is run as program code" }] : []);
}

function hasMarkup(file, { start, end }) {
  return [...file.source.slice(start, end).matchAll(/<[a-zA-Z!/]/g)].some((found) => file.code[start + found.index] === " ");
}

function shownAsCode(file) {
  const what = "input that reaches the page as program code; show it as plain text or escape it";
  const from = (pattern) => matches(file, pattern).map(({ at, end }) => ({ at, value: { start: end, end: expressionEnd(file.code, end) } }));
  const argument = (pattern, number) => matches(file, pattern).map(({ at, end }) => ({ at, value: listAt(file.code, end - 1)[number] }));
  const shown = [
    ...from(/\.\s*(?:innerHTML|outerHTML)\s*\+?=(?!=)\s*/g),
    ...from(/(?<![\w$])__html\s*:\s*/g),
    ...argument(/\.\s*insertAdjacentHTML\s*\(/g, 1),
    ...argument(/\bdocument\s*\.\s*write(?:ln)?\s*\(/g, 0),
  ];
  const sent = [
    ...argument(/(?<![\w$.])(?:res|response|reply)\s*\.(?:\s*\w+\s*\([^()]*\)\s*\.)*\s*(?:send|end|write)\s*\(/g, 0),
    ...argument(/\bnew\s+Response\s*\(/g, 0),
    ...argument(/(?<![\w$.])(?:c|ctx)\s*\.\s*html\s*\(/g, 0),
  ].filter(({ value }) => value !== undefined && hasMarkup(file, origin(file, value)));
  return [...shown, ...sent].filter(({ value }) => value !== undefined && hasInput(file, value)).map(({ at }) => ({ at, what }));
}

function unchecked(file, range) {
  if (!hasInput(file, range)) return false;
  const at = origin(file, range);
  if (!hasInput(file, at)) return true;
  const joined = /^(?:path\s*\.\s*)?(?:join|resolve)\s*\(/.exec(at.text);
  return joined ? listAt(file.code, at.start + joined[0].length - 1).some((one) => unchecked(file, one)) : !isVettedHere(file, at);
}

function pathFromInput(file) {
  const files = callsFrom(file, "fs(?:/promises)?", { spaces: ["fs", "fsp", "fsPromises"], names: [...READS_AND_WRITES, ...SHARED_NAMES], clear: READS_AND_WRITES });
  const sent = matches(file, /\.\s*sendFile\s*\(/g).map(({ at, end }) => ({ at, name: "sendFile", args: listAt(file.code, end - 1) }));
  const joined = callsFrom(file, "path", { spaces: ["path"], names: ["join", "resolve"], clear: [] });
  const kept = (at) => {
    const into = [...file.declared, ...file.assigned].filter((one) => one.whole && one.init.start <= at && at < one.init.end).at(-1);
    return into !== undefined && isChecked(file, into.names[0].name, into);
  };
  const paths = (call) => (/^(?:copyFile|rename|cp|symlink)/.test(call.name) ? call.args.slice(0, 2) : call.args.slice(0, 1));
  return [...[...files, ...sent].map((call) => ({ at: call.at, values: paths(call) })), ...joined.map((call) => ({ at: call.at, values: call.args }))]
    .filter(({ at, values }) => values.some((one) => unchecked(file, one)) && !kept(at))
    .map(({ at }) => ({ at, what: "a path built from input; check that the result stays inside its folder" }));
}

function assignedOnly(file, { start, text }) {
  const declared = declarationOf(file, text, start);
  if (declared !== undefined && (declared.whole || hasInput(file, declared.init))) return [];
  return file.assigned.filter((one) => one.names[0].name === text && one.scope.start <= start && start < one.scope.end).map(({ init }) => init);
}

function leadsAway(file, value) {
  const allowed = (range) => isAllowedAddress(file, range, value.end);
  const pieces = leadingPieces(file, origin(file, value, allowed));
  const first = pieces[0];
  if (first === undefined || (first.text !== undefined && SAFE_START.test(first.text))) return false;
  const decides = first.text === undefined ? first : /^(?:\/{1,2}|https?:\/\/)$/.test(first.text) ? pieces[1] : undefined;
  if (decides?.range === undefined || OWN_ADDRESS.test(file.code.slice(decides.range.start, decides.range.end))) return false;
  const seen = new Set();
  const stays = (range) => everyChoice(file, range, (one) => {
    if (!hasInput(file, one)) return true;
    const from = origin(file, one, allowed);
    if (allowed(from)) return true;
    const base = origin(file, { start: from.start, end: from.start + from.text.replace(AS_ADDRESS, "").length }, allowed);
    if (OWN_URL.test(base.text)) return true;
    if (from.start !== one.start && hasInput(file, from)) return stays(from);
    const given = assignedOnly(file, base);
    return given.length > 0 && given.every((init) => seen.has(init) || (seen.add(init), stays(init)));
  });
  return !stays(decides.range);
}

function headerValues(file) {
  return [...file.source.matchAll(/(?:(["'`])location\1|(?<![\w$.])Location)\s*([,:])\s*/gi)].flatMap((found) => {
    const at = found.index;
    if (file.code[at] !== file.source[at] || (found[1] === undefined && found[2] === ",")) return [];
    const open = opening(file.code, at);
    const before = file.code.slice(Math.max(0, open - 80), Math.max(0, open));
    const outer = file.code.slice(Math.max(0, opening(file.code, Math.max(0, open)) - 40), Math.max(0, open));
    const isHeader = found[2] === "," ? SETS_HEADER.test(before) : /\bheaders\s*:\s*$|\bnew\s+Headers\s*\(\s*$/.test(before) || /\bwriteHead\s*\(/.test(outer);
    const start = at + found[0].length;
    return isHeader ? [{ at, value: { start, end: expressionEnd(file.code, start) } }] : [];
  });
}

function redirectToInput(file) {
  const redirects = matches(file, /\.\s*redirect\s*\(/g).map(({ at, end }) => {
    const args = listAt(file.code, end - 1);
    return { at, value: args.length > 1 && /^\d+$/.test(file.code.slice(args[0].start, args[0].end)) ? args[1] : args[0] };
  });
  const moves = matches(file, /(?<![\w$.])(?:(?:window|document|self|top|globalThis)\s*\.\s*location(?:\s*\.\s*href)?|location\s*\.\s*href)\s*=(?!=)\s*/g).map(({ at, end }) => ({ at, value: { start: end, end: expressionEnd(file.code, end) } }));
  const opens = matches(file, /(?<![\w$])(?:location\s*\.\s*(?:assign|replace)|window\s*\.\s*open)\s*\(/g).map(({ at, end }) => ({ at, value: listAt(file.code, end - 1)[0] }));
  return [...redirects, ...moves, ...opens, ...headerValues(file)]
    .filter(({ value }) => value !== undefined && leadsAway(file, value))
    .map(({ at }) => ({ at, what: "a redirect to an address that comes from input; allow only addresses of this app" }));
}

const namesSecret = (name) => {
  const words = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[^A-Za-z]+/g, " ").toLowerCase();
  return SECRET_WORDS.test(words) && !COUNT_WORDS.test(words);
};

function functionAround(code, at) {
  for (let open = opening(code, at); open !== -1; open = opening(code, open)) {
    if (code[open] !== "{") continue;
    const before = code.slice(Math.max(0, open - 400), open);
    if (CONTROL_BLOCK.test(before)) continue;
    const named = /(?:\bfunction\s*\*?\s*([\w$]+)|([\w$]+)\s*(?::[^=;{}]*)?=\s*(?:async\s*)?(?:function\b[^(]*)?|(?<![\w$.])([\w$]+))\s*(?:<[^()]*>)?\([^{}]*\)\s*(?::\s*[^{}=;]+)?\s*(?:=>)?\s*$/.exec(before);
    return named?.[1] ?? named?.[2] ?? named?.[3] ?? "";
  }
  return "";
}

function purposeOf(code, at) {
  for (let back = at - 1, steps = 0; back >= 0 && steps < FAR_ENOUGH; back -= 1) {
    const char = code[back];
    if (char !== " " && char !== "\n") steps += 1;
    const before = code.slice(Math.max(0, back - 200), back);
    if (char === ")" || char === "]" || char === "}") back = opening(code, back);
    else if (char === ";") return "";
    else if (char === "(" && /\b(?:if|for|while|switch|catch)\s*$/.test(before)) return "";
    else if (char === "{" && !before.endsWith("$") && /(?:\)|=>|\b(?:else|do|try|finally))\s*$/.test(before)) return "";
    else if (char === "=" && code[back + 1] !== "=" && code[back + 1] !== ">" && !/[=!<>]$/.test(before)) return /([\w$]+)\s*(?:\??:[^=;,(){}]*)?[+?|&]*\s*$/.exec(before)?.[1] ?? "";
    else if (char === ":" && /[{,]\s*(?:["']\s*["']|[\w$]+)\s*$/.test(before)) return /([\w$]+)\s*$/.exec(before)?.[1] ?? "";
    else if (/\breturn$/.test(code.slice(Math.max(0, back - 6), back + 1)) && !/[\w$]/.test(code[back + 1] ?? "")) return functionAround(code, back);
  }
  return "";
}

function weakRandom(file) {
  return matches(file, /(?<![\w$.])Math\s*\.\s*random\s*\(\s*\)/g)
    .filter(({ at }) => namesSecret(purposeOf(file.code, at)))
    .map(({ at }) => ({ at, what: "a guessable random number for something secret; use node:crypto (randomBytes, randomUUID) or crypto.getRandomValues" }));
}

const RULES = {
  "command-from-text": commandFromText,
  "query-from-text": queryFromText,
  "input-as-code": (file) => [...runsText(file), ...shownAsCode(file)],
  "path-from-input": pathFromInput,
  "redirect-to-input": redirectToInput,
  "weak-random": weakRandom,
};

function ownFindings(path, source) {
  const file = read(source);
  const found = new Map();
  for (const [name, rule] of Object.entries(RULES)) {
    for (const { at, what } of rule(file)) {
      const line = lineAt(source, at);
      const text = source.slice(source.lastIndexOf("\n", at - 1) + 1, expressionEnd(file.code, at));
      const key = `${name} ${line}`;
      if (!found.has(key)) found.set(key, { rule: `unsafe/${name}`, path, line, what, text });
    }
  }
  return [...found.values()];
}

const BIOME_SETTINGS = {
  vcs: { enabled: false },
  files: { maxSize: 50_000_000 },
  javascript: { parser: { unsafeParameterDecoratorsEnabled: true } },
};
const BIOME_ASKS = ["lint", "--only=security", "--reporter=github", "--max-diagnostics=50000", "--colors=off"];
const ANNOTATION = /^::\w+ title=([^,]*),file=([^,]*),line=(\d+),.*?::(.*)$/;
const PROOF_IT_LOOKED = '\n;eval("looked");\n';

const plain = (words) => words.replace(/%0[AD]/g, " ").replace(/%25/g, "%");

function answerOf(outcome, marks, where) {
  const said = outcome.stdout.split("\n").map((text) => ANNOTATION.exec(text)).filter(Boolean)
    .map(([, category, file, line, words]) => ({ category, name: basename(file), line: Number(line), message: plain(words) }));
  const seen = new Set(said.filter(({ category, name, line }) => category === "parse" || line === marks.get(name)).map(({ name }) => name));
  const strange = said.find(({ category }) => !/^(?:lint\/security\/|suppressions\/|parse)/.test(category));
  const blind = [...marks.keys()].some((name) => !seen.has(name));
  const complaint = outcome.stderr.trim().split("\n")[0].slice(0, 200);
  const reason = outcome.timedOut ? "it took too long" : strange ? `it stopped with ${strange.category}` : blind ? `it did not check every file (exit ${outcome.code}${complaint && `, ${complaint}`}). Achentic works with Biome 1.8 and newer` : undefined;
  if (reason !== undefined) throw new CannotRun(`the linter Biome of ${where} did not finish: ${reason}`);
  return said.filter(({ category, name, line }) => category.startsWith("lint/security/") && category !== "lint/security/noSecrets" && line !== marks.get(name));
}

async function biomeFindings(versions, { bin, dir }, config) {
  const where = dir === "" ? "the project" : dir;
  if (bin === undefined) throw new CannotRun(`${where} uses the linter Biome, but it is not installed there (node_modules/.bin/biome is missing)`);
  return inScratch(config, async (scratch, onSpawn) => {
    mkdirSync(join(scratch, "src"));
    writeFileSync(join(scratch, "biome.json"), JSON.stringify(BIOME_SETTINGS));
    const names = new Map(versions.map((version, number) => [`${number}${extname(version.path)}`, version]));
    for (const [name, { source }] of names) writeFileSync(join(scratch, "src", name), source.replace(/biome-ignore/gi, "ignored-here") + PROOF_IT_LOOKED);
    const outcome = await run(bin, [...BIOME_ASKS, `--config-path=${scratch}`, "src"], { cwd: scratch, timeoutMs: BIOME_LIMIT_MS, onSpawn });
    const marks = new Map([...names].map(([name, { source }]) => [name, source.split("\n").length + 1]));
    return answerOf(outcome, marks, where).map(({ category, message, name, line }) => {
      const version = names.get(name);
      return { head: version.head, rule: `biome/${category.split("/").at(-1)}`, path: version.path, line, what: message, text: version.source.split("\n")[line - 1] ?? "" };
    });
  });
}

function broughtBy(head, base) {
  const key = ({ rule, text }) => `${rule}\n${text.replace(/\s+/g, " ").trim()}`;
  const before = new Map();
  for (const one of base) before.set(key(one), (before.get(key(one)) ?? 0) + 1);
  return head.filter((one) => {
    const left = before.get(key(one)) ?? 0;
    before.set(key(one), left - 1);
    return left <= 0;
  });
}

const nearest = (projects, path) => projects.filter(({ dir }) => dir === "" || path.startsWith(`${dir}/`)).sort((a, b) => b.dir.length - a.dir.length)[0];

export async function codeCheck(files, { projects = [], config = { home: "code-check" } } = {}) {
  const versions = files
    .filter(({ path }) => CODE_FILE.test(path))
    .flatMap(({ path, head, base }) => [{ path, source: head, head: true }, { path, source: base, head: false }])
    .filter(({ source }) => source !== undefined)
    .map((one) => ({ ...one, source: one.source.replace(/\r\n?/g, "\n") }));
  const found = versions.flatMap(({ path, source, head }) => ownFindings(path, source).map((one) => ({ ...one, head })));
  let problem;
  for (const [project, own] of Map.groupBy(versions, ({ path }) => nearest(projects, path))) {
    if (project === undefined) continue;
    try {
      found.push(...(await biomeFindings(own, project, config)));
    } catch (error) {
      problem ??= error;
    }
  }
  const brought = broughtBy(found.filter((one) => one.head), found.filter((one) => !one.head)).map(({ rule, path, line, what }) => ({ rule, path, line, what }));
  if (problem !== undefined) throw Object.assign(problem, { found: brought });
  return brought;
}
