import { blockAround, bodyTaking, closing, expressionEnd, firstFrom, forgetBrackets, listAt, mask, once, opening, splitAt } from "./source.mjs";

const INPUT = /(?<![\w$])(?:(?:(?:c|ctx|context)\s*\.\s*)?(?:req|request)\s*\??\.\s*(?:query|queries|params?|body|parseBody|headers?|cookies|signedCookies|url|originalUrl|formData|json|text|file\s*\??\.\s*originalname)|(?<![\w$])req\s*\.\s*get(?=\s*\()|event\s*\??\.\s*(?:queryStringParameters|pathParameters)|searchParams\s*\??\.\s*(?:get|getAll)|location\s*\??\.\s*(?:search|hash|href)|location(?=\s*\))(?<=\bnew\s+URL\s*\(\s*(?:(?:window|document|self|globalThis)\s*\.\s*)?location)|window\s*\??\.\s*name|document\s*\??\.\s*(?:cookie|referrer|URL))(?![\w$])/g;
const NAME = /(?<![\w$])[A-Za-z_$][\w$]*/g;
const OWNERS = /(?:(?<![\w$])[A-Za-z_$][\w$]*\s*\??\.\s*)+$/;
const A_MEMBER = /(?<!\.\.)\.\s*$/;
const MEMBER = /\s*!?\s*\??\.\s*([\w$]+)\s*(\()?/y;
const INDEX = /\s*!?\s*(?:\?\.)?\s*\[/y;
const DIRECT_CALL = /\s*(?:\?\.\s*)?\(/y;
const ONLY_COMPARED = /\s*(?:=|!=|<|>|\?(?![?.])|&&|in\b|instanceof\b)/y;
const COMPARED_BEFORE = /(?:[=!]=|<=?|(?<!=)>=?|!|\btypeof)\s*$/;
const KEPT_BY_METHOD = new Set([
  "at", "charAt", "concat", "match", "matchAll", "normalize", "padEnd", "padStart", "repeat", "replace", "replaceAll", "slice", "split", "substr", "substring", "toLocaleLowerCase", "toLocaleUpperCase", "toLowerCase", "toString", "toUpperCase", "trim", "trimEnd", "trimLeft", "trimRight", "trimStart", "valueOf",
  "copyWithin", "entries", "fill", "filter", "find", "findLast", "flat", "flatMap", "join", "keys", "map", "pop", "reduce", "reduceRight", "reverse", "shift", "sort", "splice", "toReversed", "toSorted", "toSpliced", "values", "with",
  "arrayBuffer", "blob", "clone", "formData", "get", "getAll", "json", "text", "then",
]);
const LISTED_ONLY = /^\s*\/\[\^((?:\\.|[^\]\\])*)\]\+?\/[a-z]*g[a-z]*\s*,|^\s*\/\\[DW]\+?\/[a-z]*g[a-z]*\s*,/;
const ESCAPES_MARKUP = /^\s*\/(?:\\.|[^/\\\n])*<(?:\\.|[^/\\\n])*\/[a-z]*g[a-z]*\s*,/;
const CONVERTS = /^\s*(?:Number|parseInt|parseFloat|Boolean)\s*$|^\s*\(\s*\)\s*=>/;
const KEPT_IF_LISTED = /^\s*\(?\s*([\w$]+)\s*\)?\s*=>\s*[\w$]+\s*\.\s*(?:includes|has)\s*\(\s*\1\s*\)\s*$/;
const FROM_A_NUMBER = /,\s*-?\d+(?:\.\d+)?\s*$/;
const A_REGEX = /^\s*\/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n[])+\/[a-z]*\s*$/;
const ANYTHING = /\\[SDW]|\[\^|(?<!\\)\./;
const RECEIVER_OF_EXEC = /(\/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n[])+\/[a-z]*|[\w$]+)\s*\??\.\s*exec\s*$/;
const KEPT_AS_ARGUMENT = new Set(["concat", "padStart", "padEnd", "replace", "replaceAll", "exec"]);
const KEPT_BY_CALL = new Set(["String", "decodeURIComponent", "decodeURI", "encodeURI", "unescape", "URL", "URLSearchParams", "JSON.parse", "url.parse", "querystring.parse", "qs.parse", "join", "resolve", "normalize", "path.join", "path.resolve", "path.normalize", "Object.assign", "Object.fromEntries", "Object.values", "Object.entries", "Array.from", "Buffer.from"]);
const DECODES = new Set(["decodeURIComponent", "decodeURI", "unescape"]);
const DOTTED = /^[A-Za-z_$][\w$]*(?:\s*\??\.\s*[A-Za-z_$][\w$]*)*$/;
const A_PATTERN = /[\w$)]\s*$|\$\/\w*\s*$/;
const NOT_LITERAL = /^\s*[^"'`\s]|\$\{|\+/;
const UPWARDS = /^\s*["'`]\.\./;
const ONE_SLASH = /^\s*(["'`])\/\1\s*$/;
const TWO_SLASHES = /^\s*(["'`])\/\/\1\s*$/;
const ANCHORED_ARGUMENT = /(?:\$\/\w*|^\s*[\w$]+)\s*$/;
const ONE_SLASH_PATTERN = /\/\^\\\/\(\?!(?:\\\/|\[(?:\\\/|\\\\){2}\])\)[^\n]{0,100}\/\w*\s*$/;
const FIXED_TEXT = `(?:"[^"\\n]*"|'[^'\\n]*'|\`[^\`$\\n]*\`)`;
const A_SAFETY_CHECK = "(?<![\\w$])(?:is|assert|check|ensure|validate|verify)[\\w$]*?(?:[Ss]afe|[Ll]ocal|[Rr]elative|[Aa]llow|[Ii]nternal|[Ss]ameOrigin|[Tt]rusted|[Rr]edirect|[Ii]nside|[Ww]ithin)[\\w$]*\\s*\\(\\s*(?:[^()]*,\\s*)?";
const IF = "(?<![\\w$])if\\s*\\(\\s*";
export const AS_TEXT = /(?<!\s)\s*\??\.\s*(?:href|toString\s*\(\s*\))$/;
const WORDS = new Set(["return", "await", "typeof", "in", "of", "case", "yield", "throw", "void"]);
const HANDLER = /\(\s*(\{[^{}]*\})\s*(?::[^(){}]*)?,\s*(?:res|response|reply)(?![\w$])[^()]*\)\s*(?::\s*[\w$<>.[\]]+\s*)?(?:=>\s*)?/g;
const OF_THE_REQUEST = new Set(["query", "params", "body", "headers", "cookies", "url", "originalUrl"]);
const PAGE_PROPS = /\(\s*\{[^{}()]*(?<![\w$.:])searchParams(?![\w$:])[^{}()]*\}\s*(?::[^()]*)?\)\s*(?::\s*[\w$<>.[\]]+\s*)?(?:=>\s*)?/g;
const COLLECTED = /(?<![\w$])(?:req|request)\s*\.\s*on\s*\(\s*["'`]\s*["'`]\s*,\s*(?:async\s+)?(?:function\s*)?\(?\s*([A-Za-z_$][\w$]*)/g;
const PUSHED = /(?<![\w$.])([A-Za-z_$][\w$]*)\s*\.\s*(?:push|unshift)\s*\(/g;
const STORED = /(?<![\w$.])([A-Za-z_$][\w$]*)\s*(?:\.\s*[\w$]+|\[[^[\]]*\])\s*\+?=(?![=>])\s*/g;
const EACH_ITEM = /\.\s*(?:forEach|map|flatMap|filter|find|findIndex|some|every|then)\s*\(\s*(?:async\s+)?(?:function\s*)?\(?\s*([A-Za-z_$][\w$]*)/g;
const RECEIVER_LINKS = 60;
const CHECK_REACH = 600;
const CHECK_LEAD = 200;
const DECLARED = /(?<![\w$.])(?:const|let|var)\s+/g;
const ASSIGNED = /(?=[A-Za-z_$])(?<![\w$.]|(?:const|let|var)\s+)([A-Za-z_$][\w$]*)\s*(\+=|\?\?=|\|\|=|=(?![=>]))\s*(?!\{)/g;
const GIVEN = /\s*(?::(?:[^=;]|=>)*)?=(?![=>])\s*/y;
const TAKEN_FROM = /\s+of\s+/y;

const match = (pattern, text, at) => {
  pattern.lastIndex = at;
  return pattern.exec(text);
};
const within = (scope, at) => scope.start <= at && at < scope.end;

function patternNames(code, { start, end }) {
  return splitAt(code, { start: start + 1, end: end - 1 }, (text, at) => (text[at] === "," ? 1 : 0)).flatMap((part) => {
    const text = code.slice(part.start, part.end);
    const [, key, renamed] = /^(?:\.\.\.)?([\w$]+)?\s*(?::\s*([\w$]+))?/.exec(text) ?? [];
    const open = text.search(/[{[]/);
    if (renamed === undefined && open !== -1) return patternNames(code, { start: part.start + open, end: closing(code, part.start + open) + 1 });
    return (renamed ?? key) === undefined ? [] : [{ name: renamed ?? key, key }];
  });
}

function declarators(code, from) {
  const found = [];
  for (let at = from; at < code.length; ) {
    while (/\s/.test(code[at])) at += 1;
    const pattern = code[at] === "{" || code[at] === "[";
    const nameEnd = pattern ? closing(code, at) + 1 : at + (/^[\w$]+/.exec(code.slice(at, at + 200))?.[0].length ?? 0);
    if (nameEnd === at) break;
    const names = pattern ? patternNames(code, { start: at, end: nameEnd }) : [{ name: code.slice(at, nameEnd) }];
    const each = match(TAKEN_FROM, code, nameEnd);
    const given = each ?? match(GIVEN, code, nameEnd);
    if (given === null) break;
    const start = nameEnd + given[0].length;
    const end = each ? closing(code, opening(code, start)) : expressionEnd(code, start);
    found.push({ names, whole: !pattern, each: each !== null, at, init: { start, end }, scope: blockAround(code, at) });
    if (each || code[end] !== ",") break;
    at = end + 1;
  }
  return found;
}

export function read(source) {
  forgetBrackets();
  const code = mask(source);
  const declared = [...code.matchAll(DECLARED)].flatMap((found) => declarators(code, found.index + found[0].length));
  const named = new Map();
  for (const one of declared) {
    for (const { name } of one.names) {
      if (!named.has(name)) named.set(name, []);
      named.get(name).push(one);
    }
  }
  const file = { source, code, declared, named, assigned: [], tainted: new Map() };
  for (const found of code.matchAll(ASSIGNED)) {
    const start = found.index + found[0].length;
    const scope = declarationOf(file, found[1], found.index)?.scope ?? blockAround(code, found.index);
    file.assigned.push({ names: [{ name: found[1] }], whole: true, adds: found[2] === "+=", at: found.index, init: { start, end: expressionEnd(code, start) }, scope });
  }
  takeFromParameters(file);
  followInput(file);
  return file;
}

export function declarationOf(file, name, at) {
  const fits = (file.named.get(name) ?? []).filter((one) => one.at < at && within(one.scope, at));
  return fits.reduce((best, one) => (best === undefined || one.scope.start >= best.scope.start ? one : best), undefined);
}

const asPattern = (dotted) => dotted.split(/\s*\??\.\s*/).map((one) => one.replaceAll("$", "\\$")).join("\\s*\\??\\.\\s*");

function positionsOf(file, name) {
  if (file.words === undefined) {
    file.words = new Map();
    for (const found of file.code.matchAll(NAME)) {
      if (!file.words.has(found[0])) file.words.set(found[0], []);
      file.words.get(found[0]).push(found.index);
    }
  }
  return file.words.get(name) ?? [];
}

function nearby(file, name) {
  return once(file, "near", name, () => {
    const spans = [];
    for (const at of positionsOf(file, name)) {
      if (spans.length > 0 && at - CHECK_LEAD <= spans.at(-1)[1]) spans.at(-1)[1] = at + CHECK_REACH;
      else spans.push([Math.max(0, at - CHECK_LEAD), at + CHECK_REACH]);
    }
    return spans;
  });
}

function matchesNear(file, name, pattern) {
  return once(file, "uses", `${name} ${pattern}`, () => {
    const found = nearby(file, name).flatMap(([start, end]) => [...file.code.slice(start, end).matchAll(new RegExp(pattern, "g"))].map((one) => Object.assign(one, { index: start + one.index })));
    return { found, starts: found.map((one) => one.index) };
  });
}

function checksOf(file, base, word, from, to) {
  const { code, source } = file;
  const mentions = positionsOf(file, base);
  const checkable = firstFrom(mentions, to) - firstFrom(mentions, from) > 1;
  const uses = (pattern, about = base) => {
    if (!checkable) return [];
    const { found, starts } = matchesNear(file, about, pattern);
    return found.slice(firstFrom(starts, from), firstFrom(starts, to)).filter((one) => one.index + one[0].length <= to);
  };
  const passedTo = (method) => uses(`(?<![\\w$.])${word}\\s*\\??\\.\\s*${method}\\s*\\(`).map((found) => {
    const open = found.index + found[0].length - 1;
    return source.slice(open + 1, closing(code, open));
  });
  const testedBy = (pattern) => uses(`\\.\\s*test\\s*\\(\\s*${word}\\s*\\)`).some((found) => pattern.test(source.slice(Math.max(from, found.index - 200), found.index)));
  const found = (pattern) => uses(pattern).length > 0;
  const is = `${word}\\s*===?\\s*${FIXED_TEXT}`;
  const isNot = `${word}\\s*!==?\\s*${FIXED_TEXT}`;
  const either = `${is}(?:\\s*\\|\\|\\s*${is})*\\s*`;
  const whole = `(?<![\\w$.])${word}(?![\\w$])`;
  const vetted =
    found(`\\.\\s*(?:has|includes)\\s*\\(\\s*${word}\\s*[,)]`) ||
    testedBy(A_PATTERN) ||
    passedTo("match").some((one) => ANCHORED_ARGUMENT.test(one)) ||
    found(`(?<![\\w$.])(?<!(?<![\\w$])(?:const|let|var)\\s+)${word}\\s+in\\s+[A-Za-z_$]`) ||
    found(`\\.\\s*some\\s*\\(\\s*\\(?\\s*([\\w$]+)\\s*\\)?\\s*=>\\s*(?:\\1\\s*===?\\s*${whole}|${whole}\\s*===?\\s*\\1(?![\\w$]))`) ||
    found(`(?<![\\w$])(?:hasOwn|hasOwnProperty(?:\\.call)?)\\s*\\((?:[^()]*,)?\\s*${word}\\s*\\)`) ||
    found(`${A_SAFETY_CHECK}${word}\\s*[,)]`) ||
    found(`${IF}${isNot}(?:\\s*&&\\s*${isNot})*\\s*\\)\\s*(?:\\{[^{}]{0,200}?)?(?<![\\w$])(?:return|throw)(?![\\w$])`) ||
    found(`${IF}${either}\\)\\s*(?:\\{\\s*)?(?:return(?![\\w$])|[\\w$.]*redirect\\s*\\()[^;]{0,200}?${whole}`) ||
    found(`(?<![\\w$.])${either}\\)?\\s*\\?\\s*${whole}`) ||
    uses(`(?<![\\w$.])${word}\\s*=(?![=>])\\s*(?:await\\s+)?([\\w$]+(?:\\.[\\w$]+)*)\\s*\\(\\s*(?:[^()]*,\\s*)?${word}\\s*[,)]`).some(([, by]) => !KEPT_BY_CALL.has(by));
  return { uses, passedTo, testedBy, vetted };
}

function hasCheckedOrigin(uses, word) {
  const compared = (name, about) => {
    const origin = `(?<![\\w$.])${name}\\s*\\??\\.\\s*(?:origin|host|hostname)(?![\\w$])`;
    return uses(`${origin}\\s*[!=]==?|[!=]==?\\s*${origin}|\\.\\s*(?:has|includes)\\s*\\(\\s*${origin}|${origin}\\s*\\??\\.\\s*endsWith\\s*\\(`, about).length > 0;
  };
  return compared(word) || uses(`(?<![\\w$])([\\w$]+)\\s*=\\s*new\\s+URL\\s*\\(\\s*${word}\\s*[,)]`).some(([, url]) => compared(url, url));
}

export const isVetted = (file, name, { init, scope }) => checksOf(file, name, asPattern(name), init.end, scope.end).vetted;

function checksBefore(file, { start, text }, end) {
  const [base] = /^[\w$]+/.exec(text);
  const declaration = declarationOf(file, base, start);
  const from = declaration?.init.end ?? bodyTaking(file.code, start, base);
  const until = declaration?.scope.end ?? (file.code[from] === "{" ? closing(file.code, from) : file.code.length);
  return checksOf(file, /[\w$]+$/.exec(text)[0], asPattern(text), from, Math.min(end, until));
}

export const startsAtRoot = (file, value, end) => DOTTED.test(value.text) && checksBefore(file, value, end).passedTo("startsWith").some((one) => ONE_SLASH.test(one));
export const isVettedHere = (file, value) => DOTTED.test(value.text) && checksBefore(file, value, value.end).vetted;

export function isChecked(file, name, { init, scope }) {
  const word = asPattern(name);
  const { uses, passedTo, vetted } = checksOf(file, name, word, init.end, scope.end);
  return (
    vetted ||
    passedTo("startsWith").some((one) => NOT_LITERAL.test(one) || UPWARDS.test(one)) ||
    passedTo("includes").some((one) => UPWARDS.test(one)) ||
    uses(`(?<![\\w$])relative\\s*\\([^()]*,\\s*${word}\\s*\\)`).length > 0
  );
}

export function isAllowedAddress(file, { start, text: written }, end) {
  const text = written.replace(AS_TEXT, "");
  if (!DOTTED.test(text)) return false;
  const { uses, passedTo, testedBy, vetted } = checksBefore(file, { start, text }, end);
  const prefixes = passedTo("startsWith");
  return (
    vetted ||
    hasCheckedOrigin(uses, asPattern(text)) ||
    prefixes.some((one) => NOT_LITERAL.test(one)) ||
    (prefixes.some((one) => ONE_SLASH.test(one)) && prefixes.some((one) => TWO_SLASHES.test(one))) ||
    testedBy(ONE_SLASH_PATTERN)
  );
}

function patternOf(file, written, at) {
  const name = written.trim();
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) return name;
  const declared = declarationOf(file, name, at);
  return declared?.whole ? file.source.slice(declared.init.start, declared.init.end) : "";
}

const isNarrow = (pattern) => A_REGEX.test(pattern) && !ANYTHING.test(pattern.replace(/\[(?!\^)(?:\\.|[^\]\\])*\]/g, "[]"));

export function keepsListedOnly(args) {
  const found = LISTED_ONLY.exec(args);
  return found !== null && !/[/<]/.test(found[1] ?? "");
}

function ignoresItsItem(code) {
  const arrow = /^\s*(?:async\s+)?(?:\(\s*([A-Za-z_$][\w$]*)[^()=]*\)|([A-Za-z_$][\w$]*))\s*=>/.exec(code);
  const item = arrow?.[1] ?? arrow?.[2];
  return item !== undefined && !new RegExp(`(?<![\\w$.])${item.replaceAll("$", "\\$")}(?![\\w$])`).test(code.slice(arrow[0].length));
}

function cleans(file, method, at, end) {
  const args = file.source.slice(at, end);
  if (method === "replace" || method === "replaceAll") return keepsListedOnly(args) || ESCAPES_MARKUP.test(args);
  if (method === "map") return CONVERTS.test(args) || ignoresItsItem(file.code.slice(at, end));
  if (method === "filter") return KEPT_IF_LISTED.test(args);
  if (method === "reduce") return FROM_A_NUMBER.test(args);
  return method === "match" && isNarrow(patternOf(file, args, at));
}

function chain(file, from, limit) {
  const { code } = file;
  let at = from;
  let plain = true;
  while (at < limit) {
    const member = match(MEMBER, code, at);
    if (member !== null) {
      const [whole, name, call] = member;
      at += whole.length;
      if (!call && (name === "length" || name === "size")) return undefined;
      if (name === "pathname") plain = false;
      if (!call) continue;
      const close = closing(code, at - 1);
      if (!KEPT_BY_METHOD.has(name) || cleans(file, name, at, close)) return undefined;
      at = close + 1;
      continue;
    }
    const index = match(INDEX, code, at);
    if (index === null) break;
    at = closing(code, at + index[0].length - 1) + 1;
  }
  if (match(DIRECT_CALL, code, at) || match(ONLY_COMPARED, code, at)) return undefined;
  return { end: at, plain };
}

function carriedOut(file, range, at) {
  const { code, source } = file;
  let decoded = false;
  let plain = true;
  for (let open = opening(code, at); open >= range.start; open = opening(code, open)) {
    const before = code.slice(Math.max(0, open - 120), open);
    if (code[open] === "[" && /[\w$)\]]\s*$/.test(before) && !/\b(?:return|of|in|case)\s*$/.test(before)) return undefined;
    if (code[open] === "{" && !before.endsWith("$") && /(?:\)|=>|\b(?:else|do|try|finally))\s*$/.test(before)) return undefined;
    if (code[open] !== "(") continue;
    const callee = /([\w$]+(?:\s*\??\.\s*[\w$]+)*)\s*$/.exec(before)?.[1].replace(/\s|\?/g, "");
    if (callee === undefined) {
      if (/[)\]]\s*$/.test(before)) return undefined;
    } else if (!WORDS.has(callee)) {
      const method = callee.split(".").at(-1);
      if (!KEPT_BY_CALL.has(callee) && !KEPT_AS_ARGUMENT.has(method)) return undefined;
      if (method === "exec" && isNarrow(patternOf(file, RECEIVER_OF_EXEC.exec(source.slice(Math.max(0, open - 200), open))?.[1] ?? "", open))) return undefined;
      decoded ||= DECODES.has(callee);
    }
    const rest = chain(file, closing(code, open) + 1, range.end);
    if (rest === undefined) return undefined;
    plain &&= rest.plain;
  }
  return { decoded, plain };
}

function arrives(file, range, start, after, plain) {
  const { code } = file;
  const before = code.slice(Math.max(0, start - 20), start);
  if (COMPARED_BEFORE.test(before)) return undefined;
  const end = match(DIRECT_CALL, code, after) && plain === "call" ? closing(code, code.indexOf("(", after)) + 1 : after;
  if (/^\s*:/.test(code.slice(end, end + 5)) && /[{,(]\s*$/.test(before)) return undefined;
  const rest = chain(file, end, range.end);
  const way = rest && carriedOut(file, range, start);
  if (!way) return undefined;
  return (rest.plain && way.plain && plain !== false) || way.decoded ? "input" : "path of an address";
}

function taintAt(file, name, at) {
  const inner = declarationOf(file, name, at)?.scope.start ?? -1;
  return file.tainted.get(name)?.find(({ scope }) => within(scope, at) && scope.start >= inner)?.level;
}

function levelIn(file, range) {
  const { code } = file;
  const text = code.slice(range.start, range.end);
  const levels = [];
  for (const found of text.matchAll(INPUT)) {
    const at = range.start + found.index;
    const whole = at - (OWNERS.exec(code.slice(Math.max(0, at - 80), at))?.[0].length ?? 0);
    levels.push(arrives(file, range, whole, at + found[0].length, "call"));
  }
  if (file.tainted.size > 0) {
    for (const found of text.matchAll(NAME)) {
      const at = range.start + found.index;
      const level = A_MEMBER.test(code.slice(Math.max(0, at - 20), at)) ? undefined : taintAt(file, found[0], at);
      if (level !== undefined) levels.push(arrives(file, range, at, at + found[0].length, level === "input"));
    }
  }
  return levels.includes("input") ? "input" : levels.find(Boolean);
}

export const hasInput = (file, range) => levelIn(file, range) === "input";
export const readsInput = ({ code }, { start, end }) => code.slice(start, end).match(INPUT) !== null;

function inputIn(file, one) {
  const from = file.code.slice(one.init.start, one.init.end).trim();
  if (one.each && /^(?:req|request)$/.test(from)) return { level: "input", names: one.names };
  const level = levelIn(file, one.init);
  if (level !== undefined) return { level, names: one.names };
  const names = one.whole || !DOTTED.test(from) ? [] : one.names.filter(({ key }) => `${from}.${key}`.match(INPUT) !== null);
  return names.length > 0 ? { level: "input", names } : undefined;
}

function bodyAfter(code, found) {
  const from = found.index + found[0].length;
  return { start: found.index, end: code[from] === "{" ? closing(code, from) : expressionEnd(code, from) };
}

function takeFromParameters(file) {
  const { code, source, tainted } = file;
  const take = (name, scope) => tainted.set(name, [...(tainted.get(name) ?? []), { scope, level: "input" }]);
  for (const found of code.matchAll(HANDLER)) {
    const start = found.index + found[0].indexOf("{");
    for (const { name, key } of patternNames(code, { start, end: start + found[1].length })) {
      if (OF_THE_REQUEST.has(key ?? name)) take(name, bodyAfter(code, found));
    }
  }
  for (const found of code.matchAll(PAGE_PROPS)) take("searchParams", bodyAfter(code, found));
  for (const found of code.matchAll(COLLECTED)) {
    if (!/["'`]data["'`]/.test(source.slice(found.index, found.index + found[0].length))) continue;
    const open = found.index + found[0].indexOf("(");
    take(found[1], { start: open, end: closing(code, open) });
  }
}

const given = (name, init, scope) => ({ names: [{ name }], whole: true, init, scope });

function putInto(file) {
  const pushed = [...file.code.matchAll(PUSHED)].flatMap((found) => {
    const scope = declarationOf(file, found[1], found.index)?.scope;
    const open = found.index + found[0].length - 1;
    return scope === undefined ? [] : [given(found[1], { start: open + 1, end: closing(file.code, open) }, scope)];
  });
  const stored = [...file.code.matchAll(STORED)].flatMap((found) => {
    const declared = declarationOf(file, found[1], found.index);
    if (declared === undefined || !/^\s*[{[]/.test(file.code.slice(declared.init.start, declared.init.end))) return [];
    const start = found.index + found[0].length;
    return [given(found[1], { start, end: expressionEnd(file.code, start) }, declared.scope)];
  });
  return [...pushed, ...stored];
}

function receiverStart(code, end) {
  let at = end;
  let links = 0;
  while (at > 0 && links < RECEIVER_LINKS) {
    const char = code[at - 1];
    if (char === ")" || char === "]") {
      at = opening(code, at - 1);
      links += 1;
    } else if (/[\w$.?]/.test(char) || (/\s/.test(char) && /^\s*\??\./.test(code.slice(at, at + 200)))) at -= 1;
    else break;
  }
  return Math.max(at, 0);
}

function handedOn(file) {
  return [...file.code.matchAll(EACH_ITEM)].map((found) => {
    const open = found.index + found[0].indexOf("(");
    return given(found[1], { start: receiverStart(file.code, found.index), end: found.index }, { start: open, end: closing(file.code, open) });
  });
}

function followInput(file) {
  const open = [...file.declared, ...file.assigned, ...putInto(file), ...handedOn(file)];
  for (let grew = true; grew; ) {
    grew = false;
    for (const one of open) {
      if (one.level !== undefined) continue;
      const taken = inputIn(file, one);
      one.level = taken?.level;
      if (one.level === undefined) continue;
      grew = true;
      for (const { name, key } of taken.names) {
        if (isChecked(file, name, one)) continue;
        const level = key === "pathname" ? "path of an address" : one.level;
        file.tainted.set(name, [...(file.tainted.get(name) ?? []), { scope: one.scope, level }]);
      }
    }
  }
}

export function calls(file, { spaces, names, needs = () => true }) {
  const found = [];
  const pattern = new RegExp(`(?<![\\w$])(?:(?<space>${spaces})\\s*\\.\\s*(?:promises\\s*\\.\\s*)?|(?<![\\w$.]))(?<name>${names})\\s*\\(`, "g");
  for (const call of file.code.matchAll(pattern)) {
    const { space, name } = call.groups;
    if (space === undefined && (/\bfunction\s*$/.test(file.code.slice(0, call.index).slice(-20)) || !needs(name))) continue;
    found.push({ name, at: call.index, args: listAt(file.code, call.index + call[0].length - 1) });
  }
  return found;
}

export function spacesOf(source, module) {
  const pattern = `\\bimport\\s+(?:\\*\\s*as\\s+)?([\\w$]+)\\s*(?:,\\s*\\{[^}]*\\}\\s*)?from\\s*["'](?:node:)?${module}["']|(?<![\\w$])([\\w$]+)\\s*=\\s*(?:await\\s+import|require)\\(\\s*["'](?:node:)?${module}["']`;
  return [...source.matchAll(new RegExp(pattern, "g"))].map(([, imported, required]) => imported ?? required);
}

export function importsOf(source, module) {
  const names = new Map();
  const lists = [
    ...source.matchAll(new RegExp(`\\bimport\\s+(?:[\\w$]+\\s*,\\s*)?\\{([^}]*)\\}\\s*from\\s*["'](?:node:)?${module}["']`, "g")),
    ...source.matchAll(new RegExp(`\\{([^{}]*)\\}\\s*=\\s*(?:await\\s+import|require)\\(\\s*["'](?:node:)?${module}["']`, "g")),
  ];
  for (const [, list] of lists) {
    for (const part of list.split(",")) {
      const [, name, local] = /([\w$]+)(?:\s*(?:as|:)\s*([\w$]+))?/.exec(part) ?? [];
      if (name !== undefined) names.set(local ?? name, name);
    }
  }
  return names;
}
