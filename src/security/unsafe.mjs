import { mkdirSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { isConstant, isGlued, origin, startOf } from "./glued.mjs";
import { calls, hasInput, importsOf, isChecked, isVettedHere, read, readsInput, spacesOf } from "./input.mjs";
import { run } from "../run.mjs";
import { leadsAway } from "./redirect.mjs";
import { inScratch } from "./scratch.mjs";
import { CONTROL_BLOCK, blockAround, closing, expressionEnd, firstFrom, lineAt, listAt, once, opening } from "./source.mjs";

export class CannotRun extends Error {}

const CODE_FILE = /\.[cm]?[jt]sx?$/;
const BIOME_LIMIT_MS = 50_000;
const FAR_ENOUGH = 300;
const SHELL = /^["'`](?:\/(?:usr\/)?bin\/)?(?:sh|bash|zsh|dash|cmd|cmd\.exe|powershell)["'`]$/;
const SQLITE_NAME = /(?<![\w$])(?:db|database|sqlite|[\w$]*(?:Db|DB|Database))(?:\s*\(\s*\))?\s*\??$/;
const DATABASE_NAME = /(?<![\w$])(?:db|dbClient|database|dataSource|entityManager|queryRunner|sqlite|sql|conn|connection|pool|client|trx|tx|prisma|knex|sequelize|pg|mysql|[\w$]*(?:Db|DB|Database|Pool|Connection))(?:\s*\(\s*\))?\s*\??$/;
const TAKES_SQL = { query: DATABASE_NAME, prepare: DATABASE_NAME, exec: DATABASE_NAME, execute: DATABASE_NAME, raw: DATABASE_NAME, unsafe: DATABASE_NAME, all: SQLITE_NAME, run: SQLITE_NAME, each: SQLITE_NAME, $queryRawUnsafe: /(?:)/, $executeRawUnsafe: /(?:)/ };
const ROW_WORDS = /^[\s(]*(?:select|insert|update|delete|replace|with|merge|call)\s/i;
const TABLE_WORDS = /^[\s(]*(?:create|alter|drop|truncate|grant)\s/i;
const READS_AND_WRITES = ["readFile", "readFileSync", "writeFile", "writeFileSync", "appendFile", "appendFileSync", "createReadStream", "createWriteStream", "unlink", "unlinkSync", "rmSync", "rmdir", "rmdirSync", "readdir", "readdirSync", "mkdirSync", "copyFile", "copyFileSync", "renameSync", "openSync", "cpSync", "opendir", "opendirSync"];
const SHARED_NAMES = ["rm", "mkdir", "rename", "open", "cp", "truncate", "chmod", "symlink"];
const SECRET_WORDS = /\b(?:token|secret|password|passwd|passcode|nonce|salt|otp|csrf|auth)\b|\bapi key\b|\bsession (?:id|key)\b|\b(?:reset|invite|verification|verify|login) code\b/;
const COUNT_WORDS = /\b(?:count|max|min|length|size|usage|total|index|color|limit|number|used|cost)\b/;
const SETS_HEADER = /(?:\.\s*(?:setHeader|header|appendHeader)|(?:(?<![\w$])(?:res|response|reply)\s*\.(?:\s*\w+\s*\([^()]*\)\s*\.)*|[Hh]eaders\s*\.)\s*(?:set|append))\s*$/;

const matches = (file, pattern) => [...file.code.matchAll(pattern)].map((found) => ({ at: found.index, end: found.index + found[0].length, found }));
const definedHere = (file, name) => once(file, "defined", name, () => new RegExp(`\\bfunction\\s+${name}\\b|\\b(?:const|let|var)\\s+${name}\\b`).test(file.code));

function callsFrom(file, module, { spaces, names, clear = names }) {
  const local = importsOf(file.source, module);
  const wanted = new Set(names);
  const renamed = new Map([...local].filter(([, name]) => wanted.has(name)));
  const needs = (name) => renamed.has(name) || (clear.includes(name) && !definedHere(file, name));
  const either = (words) => [...new Set(words)].map((word) => word.replaceAll("$", "\\$")).join("|");
  const inline = new RegExp(`require\\s*\\(\\s*["'](?:node:)?${module}["']\\s*\\)\\s*\\.\\s*(?:promises\\s*\\.\\s*)?(${either(names)})\\s*\\(`, "g");
  const required = [...file.source.matchAll(inline)].filter((found) => file.code[found.index] === "r").map((found) => ({ name: found[1], at: found.index, args: listAt(file.code, found.index + found[0].length - 1) }));
  const called = calls(file, { spaces: either([...spaces, ...spacesOf(file.source, module)]), names: either([...names, ...renamed.keys()]), needs });
  return [...called, ...required].map((call) => ({ ...call, name: renamed.get(call.name) ?? call.name }));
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

const SQL_PROPERTY = /^\s*(?:text|sql)\s*(?::|(?=$))/;

function statementIn(file, first) {
  const { start } = origin(file, first);
  if (file.code[start] !== "{") return first;
  for (const entry of listAt(file.code, start)) {
    const found = SQL_PROPERTY.exec(file.code.slice(entry.start, entry.end));
    if (found !== null) return { start: found[0].endsWith(":") ? entry.start + found[0].length : entry.start, end: entry.end };
  }
  return first;
}

const GLUED_QUESTION = "a database question put together from text; give the values as parameters instead";

function queryFromText(file) {
  const parts = matches(file, /\.\s*(?:\w*[wW]hereRaw|(?:having|orderBy|groupBy|join|select|from)Raw|literal)\s*\(/g).map(({ at, end }) => {
    const [text, bindings] = listAt(file.code, end - 1);
    return { at, text, bound: bindings !== undefined };
  });
  const filters = matches(file, /(?<![\w$])\$where\s*["'`]?\s*:\s*/g).map(({ at, end }) => ({ at, text: { start: end, end: expressionEnd(file.code, end) } }));
  const pieces = [...parts, ...filters].filter(({ text, bound }) => text !== undefined && (bound ? hasInput(file, text) : loose(file, text))).map(({ at }) => ({ at, what: GLUED_QUESTION }));
  return [...pieces, ...matches(file, /\.\s*(query|prepare|exec|execute|raw|unsafe|all|get|run|each|\$queryRawUnsafe|\$executeRawUnsafe)\s*(?:<[^()]{0,600}>)?\s*\(/g).flatMap(({ at, end, found }) => {
    const [first] = listAt(file.code, end - 1);
    if (first === undefined) return [];
    const text = statementIn(file, first);
    if (takenWhole(file, found[1], at, text)) return [{ at, what: "a database question taken from input; write the question in the code and give the values as parameters" }];
    if (!isGlued(file, text)) return [];
    const start = startOf(file, text);
    if (!ROW_WORDS.test(start) && !(TABLE_WORDS.test(start) && hasInput(file, origin(file, text)))) return [];
    return [{ at, what: GLUED_QUESTION }];
  })];
}

function runsText(file) {
  const evals = matches(file, /(?<![\w$.])(?:(?:window|globalThis|global|self)\s*\.\s*)?eval\s*\(/g).filter(({ at }) => !/\bfunction\s*$/.test(file.code.slice(Math.max(0, at - 20), at)));
  const what = "text that is run as program code";
  const timers = matches(file, /(?<![\w$.])(?:(?:window|globalThis|self)\s*\.\s*)?set(?:Timeout|Interval)\s*\(/g).filter(({ end }) => {
    const [first] = listAt(file.code, end - 1);
    return first !== undefined && !/=>|\bfunction\b/.test(file.code.slice(first.start, first.end)) && readsInput(file, first) && hasInput(file, first);
  });
  const sandboxed = matches(file, /(?<![\w$])(?:vm\s*\.\s*(?:runIn(?:New|This)?Context|compileFunction)|new\s+vm\s*\.\s*Script)\s*\(/g).filter(({ end }) => {
    const [first] = listAt(file.code, end - 1);
    return first !== undefined && hasInput(file, first);
  });
  return [...[...timers, ...sandboxed].map(({ at }) => ({ at, what })),...[...evals, ...matches(file, /\bnew\s+Function\s*\(/g)].flatMap(({ at, end }) =>
    listAt(file.code, end - 1).some((one) => !/^(["'`])\s*\1$/.test(file.code.slice(one.start, one.end))) ? [{ at, what }] : [])];
}

function hasMarkup(file, { start, end }) {
  return once(file, "markup", `${start} ${end}`, () => [...file.source.slice(start, end).matchAll(/<[a-zA-Z!/]/g)].some((found) => file.code[start + found.index] === " "));
}

const TEXT_FIELD = /^(?:req|request)\s*\.\s*(?:query|params)\s*\??\.\s*[\w$]+$/;
const OTHER_TYPE = /(?:\.\s*(?:type|contentType)\s*\(|content-type["'`]\s*[,:])\s*["'`](?![^"'`]{0,200}html)/gi;

function sentAsText(file, at, value) {
  const typed = once(file, "typed", "", () => [...file.source.matchAll(OTHER_TYPE)].map((found) => found.index));
  if (typed[firstFrom(typed, blockAround(file.code, at).start)] < value.start) return false;
  return isGlued(file, value) || TEXT_FIELD.test(origin(file, value).text);
}

function shownAsCode(file) {
  const what = "input that reaches the page as program code; show it as plain text or escape it";
  const from = (pattern) => matches(file, pattern).map(({ at, end }) => ({ at, value: { start: end, end: expressionEnd(file.code, end) } }));
  const argument = (pattern, number) => matches(file, pattern).map(({ at, end }) => ({ at, value: listAt(file.code, end - 1)[number] }));
  const shown = [
    ...from(/\.\s*(?:innerHTML|outerHTML)\s*\+?=(?!=)\s*/g),
    ...from(/(?<![\w$])__html\s*:\s*/g),
    ...from(/\.\s*srcdoc\s*=(?!=)\s*/g),
    ...argument(/\.\s*insertAdjacentHTML\s*\(/g, 1),
    ...argument(/(?<![\w$])(?:\$|jQuery)\s*\([^()]*\)\s*\.\s*html\s*\(/g, 0),
    ...argument(/\.\s*createContextualFragment\s*\(/g, 0),
    ...argument(/\bdocument\s*\.\s*write(?:ln)?\s*\(/g, 0),
  ];
  const sent = [
    ...argument(/(?<![\w$.])(?:res|response|reply)\s*\.(?:\s*\w+\s*\([^()]*\)\s*\.)*\s*(?:send|end|write)\s*\(/g, 0),
    ...argument(/\bnew\s+(?:Next)?Response\s*\(/g, 0),
    ...argument(/(?<![\w$.])(?:c|ctx)\s*\.\s*html\s*\(/g, 0),
  ].filter(({ value }) => value !== undefined && hasMarkup(file, origin(file, value)));
  const texts = argument(/(?<![\w$.])(?:res|response)\s*\.(?:\s*\w+\s*\([^()]*\)\s*\.)*\s*send\s*\(/g, 0)
    .filter(({ at, value }) => value !== undefined && sentAsText(file, at, value));
  return [...shown, ...sent, ...texts].filter(({ value }) => value !== undefined && hasInput(file, value)).map(({ at }) => ({ at, what }));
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
  const sent = matches(file, /(?:\.\s*sendFile|(?<![\w$.])(?:res|response|reply)\s*\.\s*download)\s*\(/g).map(({ at, end }) => ({ at, name: "sendFile", args: listAt(file.code, end - 1) }));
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
  const given = ({ at, end }) => {
    const args = listAt(file.code, end - 1);
    return { at, value: args.length > 1 && /^\d+$/.test(file.code.slice(args[0].start, args[0].end)) ? args[1] : args[0] };
  };
  const bare = matches(file, /(?<![\w$.])(?:permanentRedirect|redirect)\s*\(/g).filter(({ at }) => !/\bfunction\s*$/.test(file.code.slice(Math.max(0, at - 20), at)));
  const redirects = [...matches(file, /(?:\.\s*redirect|(?<![\w$.])(?:res|response|reply)\s*\.\s*location)\s*\(/g).map(given),...bare.map(given).filter(({ value }) => value !== undefined && file.code[value.start] !== "{")];
  const moves = matches(file, /(?<![\w$.])(?:(?:window|document|self|top|globalThis)\s*\.\s*location(?:\s*\.\s*href)?|location\s*\.\s*href)\s*=(?!=)\s*/g).map(({ at, end }) => ({ at, value: { start: end, end: expressionEnd(file.code, end) } }));
  const assigned = file.named.has("location") ? [] : matches(file, /(?<![\w$.])location\s*=(?!=)\s*(?![\s{])/g).map(({ at, end }) => ({ at, value: { start: end, end: expressionEnd(file.code, end) } }));
  const opens = matches(file, /(?<![\w$])(?:location\s*\.\s*(?:assign|replace)|window\s*\.\s*open)\s*\(/g).map(({ at, end }) => ({ at, value: listAt(file.code, end - 1)[0] }));
  return [...redirects, ...moves, ...assigned, ...opens, ...headerValues(file)]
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
    const named = /(?:\bfunction\s*\*?\s*([\w$]+)|([\w$]+)\s*(?::[^=;{}]*)?=\s*(?:async\s*)?(?:function\b[^(]*)?|(?<![\w$.])([\w$]+))\s*(?:<[^()]{0,600}>)?\([^{}]*\)\s*(?::\s*[^{}=;]+)?\s*(?:=>)?\s*$/.exec(before);
    return { name: named?.[1] ?? named?.[2] ?? named?.[3] ?? "", open };
  }
  return { name: "", open: -1 };
}

const COLLECTED_INTO = /([\w$]+)\s*(?:\+?=(?![=>])|\.\s*(?:push|unshift)\s*\()(?:(?!\.\s*(?:push|unshift)(?![\w$]))[^;={}])*$/;

function buildsSecret(file, at) {
  const into = COLLECTED_INTO.exec(file.code.slice(Math.max(0, at - 200), at))?.[1];
  if (into === undefined) return false;
  const { name, open } = functionAround(file.code, at);
  return namesSecret(name) && once(file, "returned", `${open} ${into}`, () => {
    const returned = new RegExp(`(?<![\\w$.])return(?![\\w$])[^;{}]*(?<![\\w$.])${into.replaceAll("$", "\\$")}(?![\\w$])`);
    return returned.test(file.code.slice(open, closing(file.code, open)));
  });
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
    else if (/\breturn$/.test(code.slice(Math.max(0, back - 6), back + 1)) && !/[\w$]/.test(code[back + 1] ?? "")) return functionAround(code, back).name;
  }
  return "";
}

const SECRET_KEY = /sess|\bsid\b|token|secret|auth|csrf|passw|api[-_]?key/i;

function storedAsSecret(file) {
  return matches(file, /\.\s*(?:cookie|setCookie|setItem|setHeader)\s*\(/g).flatMap(({ end }) => {
    const [key, ...values] = listAt(file.code, end - 1);
    if (key === undefined || !SECRET_KEY.test(file.source.slice(key.start, key.end))) return [];
    return values.flatMap(({ start, end: stop }) => [...file.code.slice(start, stop).matchAll(/(?<![\w$.])Math\s*\.\s*random\s*\(\s*\)/g)].map((found) => ({ at: start + found.index })));
  });
}

function weakRandom(file) {
  const named = matches(file, /(?<![\w$.])Math\s*\.\s*random\s*\(\s*\)/g).filter(({ at }) => namesSecret(purposeOf(file.code, at)) || buildsSecret(file, at));
  return [...named, ...storedAsSecret(file)].map(({ at }) => ({ at, what: "a guessable random number for something secret; use node:crypto (randomBytes, randomUUID) or crypto.getRandomValues" }));
}

const CHECKED_FIRST = 'checked first (a list with has or includes, an anchored pattern with test or match, in, Object.hasOwn, some with ===, a comparison with fixed texts that returns, a check named like isSafeName, or a cleaner assigned back to the same name, or cut to listed characters with replace(/[^a-z0-9-]/g, ""))';

export const ACCEPTED = {
  "command-from-text": "a fixed program started with execFile or spawn without a shell, each value as its own argument",
  "query-from-text": `? parameters for values; for a column or table name a fixed table, Number() around a number, or a variable ${CHECKED_FIRST}`,
  "input-as-code": "textContent, res.type(\"text/plain\") before send for a page that is only text, a function with escape or quote in its name around the input, replace(/</g, \"&lt;\"), a value cut to listed characters with replace(/[^a-z0-9-]/g, \"\"), or JSON.parse instead of eval",
  "path-from-input": `basename() around the name, startsWith or relative against the folder, or a variable ${CHECKED_FIRST}`,
  "redirect-to-input": `a fixed path, new URL("/page", request.url), url.origin + "/page", startsWith("/") and not startsWith("//"), a check of url.origin, or a variable ${CHECKED_FIRST}`,
  "weak-random": "randomUUID or randomBytes from node:crypto, or crypto.getRandomValues",
};

const RULES = {
  "command-from-text": commandFromText,
  "query-from-text": queryFromText,
  "input-as-code": (file) => [...runsText(file), ...shownAsCode(file)],
  "path-from-input": pathFromInput,
  "redirect-to-input": redirectToInput,
  "weak-random": weakRandom,
};

const FINDING_REACH = 4_000;

function ownFindings(path, source) {
  const file = read(source);
  const found = new Map();
  for (const [name, rule] of Object.entries(RULES)) {
    for (const { at, what } of rule(file)) {
      const line = lineAt(source, at);
      const key = `${name} ${line}`;
      if (found.has(key)) continue;
      const text = source.slice(source.lastIndexOf("\n", at - 1) + 1, expressionEnd(file.code, at, Math.min(source.length, at + FINDING_REACH)));
      found.set(key, { rule: `unsafe/${name}`, path, line, what, text });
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
