import { declarationOf, isVetted, keepsListedOnly } from "./input.mjs";
import { closing, listAt, once, opening, splitAt, trimmed } from "./source.mjs";

export const DEEPEST = 8;
const QUOTED = /^(["'])\s*\1$/;
export const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const FIXED = /^(?:-?\d[\w.]*|true|false|null|undefined|[A-Z][A-Z0-9_$]+(?:\.[\w$]+|\[[^\]]*\])*|__dirname|__filename|import\.meta\.\w+|process\.(?:execPath|pid|platform|arch)|process\.cwd\(\)|(?:os\.)?(?:tmpdir|homedir)\(\)|[\w$.]+\.(?:length|size))$/;
const MAKES_SAFE = /^(?:(?:[\w$]+\.)*(?:Number|parseInt|parseFloat|Boolean|BigInt|\w*(?:[qQ]uote|[eE]scape)\w*)|Math\.(?:min|max|floor|ceil|round|trunc|abs))\s*\(/;
const LISTED_ONLY = /^\(?\s*([\w$]+)\s*\)?\s*=>\s*([\w$]+)\s*\.\s*(?:includes|has)\s*\(\s*\1\s*\)$/d;
const NUMBER = /^[\w$.\s()]*[*\/%-](?!-)[\w$.\s()*\/%-]*$/;
const EACH = /\.\s*(?:forEach|map|flatMap|filter|some|every)\s*$/;
const RECEIVER = /[\w$]+(?:\s*\??\.\s*[\w$]+)*$/;
const MEMBER_OF = /^([A-Za-z_$][\w$]*)\s*(?:\[|\??\.\s*[\w$]+$)/;
const plus = (code, at) => (code[at] === "+" && code[at + 1] !== "+" && code[at - 1] !== "+" && code[at + 1] !== "=" ? 1 : 0);
const either = (code, at) => (code.startsWith("??", at) || code.startsWith("||", at) ? 2 : 0);
const question = (code, at) => (code[at] === "?" && code[at + 1] !== "." && code[at + 1] !== "?" && code[at - 1] !== "?" ? 1 : 0);
const colon = (code, at) => (code[at] === ":" ? 1 : 0);

const TYPE_REACH = 200;

function bare(code, range) {
  let { start, end } = trimmed(code, range);
  for (;;) {
    const word = /^await\s+/.exec(code.slice(start, end));
    const type = /(?:(?<!\s)\s+(?:as|satisfies)\s+[\w.<>[\]]+|!)$/.exec(code.slice(Math.max(start, end - TYPE_REACH), end));
    if (word) start += word[0].length;
    else if (type) end -= type[0].length;
    else if (code[start] === "(" && closing(code, start) === end - 1) ({ start, end } = trimmed(code, { start: start + 1, end: end - 1 }));
    else return { start, end, text: code.slice(start, end) };
  }
}

function holesOf(code, { start, end }) {
  if (code[start] !== "`") return undefined;
  const holes = [];
  for (let at = start + 1; at < end; at += 1) {
    if (code[at] === "`") return at === end - 1 ? holes : undefined;
    if (code[at] !== "$" || code[at + 1] !== "{") continue;
    const close = closing(code, at + 1);
    holes.push({ start: at + 2, end: close });
    at = close;
  }
  return undefined;
}

function piecesOf(code, range) {
  const parts = splitAt(code, range, plus);
  return parts.length > 1 && parts.every(({ start, end }) => end > start) ? parts : undefined;
}

function choicesOf(code, range) {
  const [, rest, ...more] = splitAt(code, range, question);
  if (rest !== undefined) {
    const last = more.at(-1) ?? rest;
    return splitAt(code, { start: rest.start, end: last.end }, colon);
  }
  const parts = splitAt(code, range, either);
  return parts.length > 1 ? parts : undefined;
}

function joinOf(code, { start, end }) {
  if (code[end - 1] !== ")") return undefined;
  const open = opening(code, end - 1);
  const before = /(?<!\s)\s*\??\.\s*join\s*$/.exec(code.slice(start, open));
  return before === null ? undefined : bare(code, { start, end: start + before.index });
}

function givenTo(file, name, at) {
  const declaration = declarationOf(file, name, at);
  if (declaration === undefined || !declaration.whole) return undefined;
  const { scope } = declaration;
  const later = once(file, "later", declaration, () => file.assigned.filter((one) => one.names[0].name === name && one.at > declaration.at && one.at < scope.end && one.scope.start === scope.start));
  return { declaration, later };
}

const pushedTo = (file, name, declaration) => once(file, "pushed", declaration, () => itemsPushed(file, name, declaration));

function itemsPushed(file, name, { scope }) {
  const pattern = new RegExp(`(?<![\\w$.])${name.replaceAll("$", "\\$")}\\s*\\.\\s*(?:push|unshift)\\s*\\(`, "g");
  const text = file.code.slice(scope.start, scope.end);
  return [...text.matchAll(pattern)].flatMap((found) => listAt(file.code, scope.start + found.index + found[0].length - 1));
}

function repeats(file, { start, end, text }, depth, seen) {
  if (/^(["'])\s*\1\.repeat\s*\(/.test(text)) return true;
  const open = file.code[end - 1] === ")" ? opening(file.code, end - 1) : -1;
  const method = open < start ? null : /(?<!\s)\s*\.\s*(map|fill|filter|sort|slice|reverse|replace|replaceAll)\s*$/.exec(file.code.slice(start, open));
  if (method === null) return false;
  const [, name] = method;
  const ownList = () => isConstant(file, { start, end: start + method.index }, depth, new Set(seen));
  if (name === "sort" || name === "slice" || name === "reverse") return ownList();
  if (name === "replace" || name === "replaceAll") return keepsListedOnly(file.source.slice(open + 1, closing(file.code, open)));
  const [given] = listAt(file.code, open);
  if (given === undefined) return false;
  if (name === "filter") return keepsListed(file, given, depth, seen) || ownList();
  const arrow = /^(?:async\s+)?(?:\(\s*([\w$]*)[^()]*\)|([\w$]+))\s*=>\s*/.exec(file.code.slice(given.start, given.end));
  const body = bare(file.code, { start: given.start + (arrow?.[0].length ?? 0), end: given.end });
  const placeholder = /^`[$:?@]\$\{[^`]*\}`$/.test(file.source.slice(body.start, body.end));
  if (placeholder || /^(?:Number|parseInt|parseFloat|Boolean)$/.test(body.text) || isConstant(file, body, depth, new Set(seen))) return true;
  const item = arrow?.[1] || arrow?.[2];
  return name === "map" && Boolean(item) && ownList() && isConstant(file, body, depth, new Set([...seen, item]));
}

function keepsListed(file, given, depth, seen) {
  const found = LISTED_ONLY.exec(file.code.slice(given.start, given.end));
  if (found === null) return false;
  const [start, end] = found.indices[2].map((at) => given.start + at);
  return isConstant(file, { start, end }, depth, new Set(seen));
}

function isConstantList(file, range, depth, seen) {
  if (range.text.startsWith("[") && closing(file.code, range.start) === range.end - 1) return listAt(file.code, range.start).every((one) => isConstant(file, one, depth, seen));
  if (IDENTIFIER.test(range.text)) {
    const given = givenTo(file, range.text, range.start);
    return given !== undefined && isConstant(file, given.declaration.init, depth, seen) && pushedTo(file, range.text, given.declaration).every((one) => isConstant(file, one, depth, seen));
  }
  return repeats(file, range, depth, seen);
}

function listedParameter(file, name, at, depth, seen) {
  const first = new RegExp(`^\\s*(?:async\\s*)?\\(?\\s*${name.replaceAll("$", "\\$")}(?![\\w$])[^()]*\\)?\\s*=>`);
  for (let open = opening(file.code, at); open !== -1; open = opening(file.code, open)) {
    const method = file.code[open] === "(" ? EACH.exec(file.code.slice(Math.max(0, open - 40), open)) : null;
    if (method === null || !first.test(file.code.slice(open + 1, open + 200))) continue;
    const end = Math.max(0, open - 40) + method.index;
    const start = file.code[end - 1] === "]" ? opening(file.code, end - 1) : end - (RECEIVER.exec(file.code.slice(Math.max(0, end - 80), end))?.[0].length ?? 0);
    return start < end && isConstant(file, { start, end }, depth, new Set(seen));
  }
  return false;
}

function fixedTable(file, { start, end, text }, depth, seen) {
  const found = MEMBER_OF.exec(text);
  if (found === null || (text.endsWith("]") && closing(file.code, start + found[0].length - 1) !== end - 1)) return false;
  const [, name] = found;
  const declaration = declarationOf(file, name, start);
  if (declaration === undefined || !declaration.whole || seen.has(declaration)) return false;
  const fixed = () => isFixedTable(file, name, declaration, depth, seen);
  return seen.size === 0 ? once(file, "fixed-table", `${declaration.at} ${name}`, fixed) : fixed();
}

function isFixedTable(file, name, declaration, depth, seen) {
  const table = trimmed(file.code, declaration.init);
  if (!"{[".includes(file.code[table.start]) || closing(file.code, table.start) !== table.end - 1) return false;
  const word = name.replaceAll("$", "\\$");
  const written = new RegExp(`(?<![\\w$.])${word}\\s*(?:(?:\\[[^\\]]*\\]|\\.\\s*[\\w$]+)\\s*(?:\\+|\\|\\||\\?\\?)?=(?!=)|\\.\\s*(?:push|unshift|splice)\\s*\\()|Object\\s*\\.\\s*assign\\s*\\(\\s*${word}(?![\\w$])`);
  if (written.test(file.code.slice(declaration.scope.start, declaration.scope.end)) || file.assigned.some((one) => one.names[0].name === name && one.scope.start === declaration.scope.start)) return false;
  const tried = new Set(seen).add(declaration);
  return listAt(file.code, table.start).every((entry) => isConstant(file, splitAt(file.code, entry, colon).at(-1), depth, tried));
}

function constantName(file, at, declaration, depth, seen) {
  const vetted = () => declaration !== undefined && isVetted(file, at.text, declaration);
  const given = givenTo(file, at.text, at.start);
  if (given === undefined) return vetted() || (declaration === undefined && listedParameter(file, at.text, at.start, depth, seen));
  if (seen.has(given.declaration)) return true;
  const tried = new Set(seen).add(given.declaration);
  if (![given.declaration.init, ...given.later.map((one) => one.init)].every((one) => isConstant(file, one, depth, tried))) return vetted();
  for (const one of tried) seen.add(one);
  return true;
}

export function isConstant(file, range, depth = 0, seen = new Set()) {
  if (depth > DEEPEST) return false;
  const next = depth + 1;
  const at = bare(file.code, range);
  const all = (parts) => parts.every((one) => isConstant(file, one, next, seen));
  if (at.text === "" || QUOTED.test(at.text) || FIXED.test(at.text) || NUMBER.test(at.text)) return true;
  if (fixedTable(file, at, next, seen)) return true;
  if (MAKES_SAFE.test(at.text) && closing(file.code, at.start + at.text.indexOf("(")) === at.end - 1) return true;
  if (IDENTIFIER.test(at.text)) {
    if (seen.has(at.text)) return true;
    const declaration = declarationOf(file, at.text, at.start);
    const answer = () => constantName(file, at, declaration, next, seen);
    return seen.size === 0 && declaration?.whole ? once(file, "constant", declaration, answer) : answer();
  }
  const parts = holesOf(file.code, at) ?? choicesOf(file.code, at) ?? piecesOf(file.code, at);
  if (parts !== undefined) return all(parts);
  const joined = joinOf(file.code, at);
  return isConstantList(file, joined ?? at, next, seen);
}

function isText(file, range) {
  const at = bare(file.code, range);
  return QUOTED.test(at.text) || holesOf(file.code, at) !== undefined;
}

function gluedName(file, { declaration, later }, depth, seen) {
  seen.add(declaration);
  if ([declaration, ...later].some(({ init }) => isGlued(file, init, depth, seen))) return true;
  return isText(file, declaration.init) && later.some((one) => one.adds && !isConstant(file, one.init));
}

export function isGlued(file, range, depth = 0, seen = new Set()) {
  if (depth > DEEPEST) return false;
  const next = depth + 1;
  const at = bare(file.code, range);
  const anyLoose = (parts) => parts.some((one) => !isConstant(file, one));
  if (IDENTIFIER.test(at.text)) {
    const given = givenTo(file, at.text, at.start);
    if (given === undefined || given.declaration.each || seen.has(given.declaration)) return false;
    const answer = () => gluedName(file, given, next, seen);
    return seen.size === 0 ? once(file, "glued", given.declaration, answer) : answer();
  }
  const holes = holesOf(file.code, at);
  if (holes !== undefined) return anyLoose(holes);
  const choices = choicesOf(file.code, at);
  if (choices !== undefined) return choices.some((one) => isGlued(file, one, next, seen));
  const pieces = piecesOf(file.code, at);
  if (pieces !== undefined) return pieces.some((one) => isText(file, one)) && anyLoose(pieces);
  const joined = joinOf(file.code, at);
  if (joined === undefined || !joined.text.startsWith("[")) return false;
  const items = listAt(file.code, joined.start);
  return items.some((one) => isText(file, one)) && anyLoose(items);
}

export function startOf(file, range, depth = 0) {
  return once(file, "starts", `${range.start} ${range.end} ${depth}`, () => startFrom(file, range, depth));
}

function startFrom(file, range, depth) {
  const at = bare(file.code, range);
  if (depth > DEEPEST) return "";
  if (IDENTIFIER.test(at.text)) {
    const given = givenTo(file, at.text, at.start);
    return given === undefined ? "" : startOf(file, given.declaration.init, depth + 1);
  }
  if (/^["'`]/.test(at.text)) return file.source.slice(at.start + 1, at.end);
  const joined = joinOf(file.code, at);
  const first = choicesOf(file.code, at)?.[0] ?? piecesOf(file.code, at)?.[0] ?? (joined?.text.startsWith("[") ? listAt(file.code, joined.start)[0] : undefined);
  return first === undefined ? "" : startOf(file, first, depth + 1);
}

function concatOf(code, { start, end }) {
  if (code[end - 1] !== ")") return undefined;
  const open = opening(code, end - 1);
  const method = open < start ? null : /(?<!\s)\s*\.\s*concat\s*$/.exec(code.slice(start, open));
  return method === null ? undefined : [{ start, end: start + method.index }, ...listAt(code, open)];
}

export function leadingPieces(file, range, depth = 0) {
  const at = bare(file.code, range);
  if (depth > DEEPEST) return [{ range: at }];
  const holes = holesOf(file.code, at);
  if (holes !== undefined) {
    const pieces = [];
    let from = at.start + 1;
    for (const hole of [...holes, undefined]) {
      const text = file.source.slice(from, hole === undefined ? at.end - 1 : hole.start - 2);
      if (text !== "") pieces.push({ text });
      if (hole === undefined) break;
      pieces.push(...leadingPieces(file, hole, depth + 1));
      from = hole.end + 1;
    }
    return pieces;
  }
  if (QUOTED.test(at.text)) return at.end - at.start > 2 ? [{ text: file.source.slice(at.start + 1, at.end - 1) }] : [];
  const parts = piecesOf(file.code, at) ?? concatOf(file.code, at);
  return parts?.flatMap((one) => leadingPieces(file, one, depth + 1)) ?? [{ range: at }];
}

export function origin(file, range, stop = () => false, depth = 0) {
  const at = bare(file.code, range);
  const given = IDENTIFIER.test(at.text) && depth < DEEPEST && !stop(at) ? givenTo(file, at.text, at.start) : undefined;
  return given === undefined ? at : origin(file, given.declaration.init, stop, depth + 1);
}

export function everyChoice(file, range, holds, depth = 0) {
  const at = bare(file.code, range);
  const choices = depth < DEEPEST ? choicesOf(file.code, at) : undefined;
  return choices === undefined ? holds(at) : choices.every((one) => everyChoice(file, one, holds, depth + 1));
}
