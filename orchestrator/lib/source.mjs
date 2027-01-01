const REGEX_AFTER = /(?:^|[=(,;:[!&|?{+\-*%~^]|=>|\b(?:return|typeof|case|in|of|do|else|void|delete|await|yield|throw))\s*$/;
const OPENERS = { "(": ")", "[": "]", "{": "}" };
const CLOSERS = new Set([")", "]", "}"]);
const GOES_ON_BEFORE = /(?:[=(,:[&|?{+\-*/%~^<>!.]|=>|\b(?:return|typeof|await|new|in|of|instanceof|as|extends))\s*$/;
const GOES_ON_AFTER = /^\s*(?:[.?:&|+*/%=,)\]}`]|-(?!-)|in\b|instanceof\b|as\b)/;
const CONTENT = /\S/g;
const TAG_NAME = /[A-Za-z_$>]/;
const CANNOT_FOLLOW = /\s*(?:\/?>(?![=>])|\{|(?!(?:in|instanceof|as|satisfies)(?![\w$-]|\s*[=/>]))[A-Za-z_$])/y;
const BEFORE_A_BODY = /\)(?:\s*:[^{}=;()]*)?\s*(?:=>\s*)?$|(?<![\w$])([\w$]+)\s*=>\s*$/;
export const CONTROL_BLOCK = /\b(?:if|for|while|switch|catch|with)\s*\([^{}]*\)\s*$|\b(?:else|do|try|finally)\s*$/;

export function mask(source) {
  const out = source.split("");
  const blank = (from, to) => {
    for (let at = from; at < to && at < out.length; at += 1) if (out[at] !== "\n") out[at] = " ";
  };
  const templates = [];
  let depth = 0;
  let at = 0;
  const endOf = (from, quote) => {
    let end = from;
    while (end < source.length && source[end] !== quote && source[end] !== "\n") end += source[end] === "\\" ? 2 : 1;
    return end;
  };
  const inTemplate = (from) => {
    let end = from;
    while (end < source.length && source[end] !== "`" && !(source[end] === "$" && source[end + 1] === "{")) end += source[end] === "\\" ? 2 : 1;
    blank(from, end);
    if (source[end] !== "$") return end + 1;
    templates.push(depth);
    return end + 2;
  };
  while (at < source.length) {
    const char = source[at];
    const next = source[at + 1];
    if (char === "/" && next === "/") {
      const end = source.indexOf("\n", at);
      blank(at, end === -1 ? source.length : end);
      at = end === -1 ? source.length : end;
    } else if (char === "/" && next === "*") {
      const end = source.indexOf("*/", at + 2);
      blank(at, end === -1 ? source.length : end + 2);
      at = end === -1 ? source.length : end + 2;
    } else if (char === '"' || char === "'") {
      const end = endOf(at + 1, char);
      blank(at + 1, end);
      at = end + 1;
    } else if (char === "`") {
      at = inTemplate(at + 1);
    } else if (char === "/" && REGEX_AFTER.test(out.slice(Math.max(0, at - 40), at).join(""))) {
      let end = at + 1;
      for (let inClass = false; end < source.length && source[end] !== "\n" && (inClass || source[end] !== "/"); end += source[end] === "\\" ? 2 : 1) {
        if (source[end] === "[") inClass = true;
        else if (source[end] === "]") inClass = false;
      }
      if (source[end] === "/") blank(at + 1, end);
      at = source[end] === "/" ? end + 1 : at + 1;
    } else {
      if (char === "{") depth += 1;
      if (char === "}" && templates.at(-1) === depth) {
        templates.pop();
        at = inTemplate(at + 1);
        continue;
      }
      if (char === "}") depth -= 1;
      at += 1;
    }
  }
  return out.join("");
}

export function trimmed(code, { start, end }) {
  while (start < end && /\s/.test(code[start])) start += 1;
  while (end > start && /\s/.test(code[end - 1])) end -= 1;
  return { start, end };
}

const tables = new Map();

function tableOf(code) {
  const known = tables.get(code);
  if (known !== undefined) return known;
  const around = new Int32Array(code.length + 1);
  const close = new Int32Array(code.length).fill(code.length);
  const open = [];
  for (let at = 0; at <= code.length; at += 1) {
    around[at] = open.at(-1) ?? -1;
    if (code[at] in OPENERS) open.push(at);
    else if (CLOSERS.has(code[at]) && open.length > 0) close[open.pop()] = at;
  }
  const table = { around, close };
  tables.set(code, table);
  return table;
}

export const forgetBrackets = () => {
  tables.clear();
  lineStarts.clear();
};
export const closing = (code, open) => tableOf(code).close[open] ?? code.length;
export const opening = (code, at) => tableOf(code).around[at];

export function splitAt(code, { start, end }, isBreak) {
  const parts = [];
  let from = start;
  for (let at = start; at < end; at += 1) {
    if (code[at] in OPENERS) {
      at = Math.min(closing(code, at), end);
      continue;
    }
    const length = isBreak(code, at);
    if (!length) continue;
    parts.push(trimmed(code, { start: from, end: at }));
    from = at + length;
    at = from - 1;
  }
  parts.push(trimmed(code, { start: from, end }));
  return parts;
}

const comma = (code, at) => (code[at] === "," ? 1 : 0);

export function listAt(code, open) {
  const range = { start: open + 1, end: closing(code, open) };
  return splitAt(code, range, comma).filter(({ start, end }) => end > start);
}

function templateEnd(code, open) {
  for (let at = open + 1; at < code.length; at += 1) {
    if (code[at] === "`") return at;
    if (code[at] === "{") at = closing(code, at);
  }
  return code.length;
}

function valueEnd(code, at) {
  const end = code[at] === "{" ? closing(code, at) : code[at] === '"' || code[at] === "'" ? code.indexOf(code[at], at + 1) : -1;
  if (end === -1) return undefined;
  CANNOT_FOLLOW.lastIndex = end + 1;
  return CANNOT_FOLLOW.test(code) ? end + 1 : undefined;
}

export function expressionEnd(code, start, limit = code.length) {
  CONTENT.lastIndex = start;
  const content = CONTENT.exec(code)?.index ?? code.length;
  const ended = valueEnd(code, content);
  if (ended !== undefined) return ended;
  let elements = 0;
  for (let at = start; at < limit; at += 1) {
    const char = code[at];
    if (char in OPENERS) at = closing(code, at);
    else if (char === "`") at = templateEnd(code, at);
    else if (char === ";" || char === "," || CLOSERS.has(char)) return at;
    else if (char === "<" && code[at + 1] === "/") {
      if (elements === 0) return at;
      elements -= 1;
      at += 1;
    } else if (char === "<" && TAG_NAME.test(code[at + 1] ?? "")) elements += 1;
    else if (char === "/" && code[at + 1] === ">" && elements > 0) elements -= 1;
    else if (char === "\n" && content < at && !GOES_ON_BEFORE.test(code.slice(Math.max(start, at - 40), at)) && !GOES_ON_AFTER.test(code.slice(at, at + 200))) return at;
  }
  return limit;
}

function parametersOf(code, brace) {
  const from = Math.max(0, brace - 400);
  const before = code.slice(from, brace);
  const found = CONTROL_BLOCK.test(before) ? null : BEFORE_A_BODY.exec(before);
  if (found === null) return undefined;
  const [, only] = found;
  return only ?? code.slice(opening(code, from + found.index) + 1, from + found.index);
}

export function bodyTaking(code, at, name) {
  const taken = new RegExp(`(?<![\\w$.])${name.replaceAll("$", "\\$")}(?![\\w$])`);
  let outermost = code.lastIndexOf("\n", at) + 1;
  for (let open = opening(code, at); open !== -1; open = opening(code, open)) {
    const parameters = code[open] === "{" ? parametersOf(code, open) : undefined;
    if (parameters === undefined) continue;
    if (taken.test(parameters)) return open;
    outermost = open;
  }
  return outermost;
}

export function blockAround(code, at) {
  const open = opening(code, at);
  if (open === -1) return { start: 0, end: code.length };
  return code[open] === "{" ? { start: open, end: closing(code, open) } : blockAround(code, open);
}

const lineStarts = new Map();

export function firstFrom(sorted, value) {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle] < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

export function lineAt(text, at) {
  if (!lineStarts.has(text)) lineStarts.set(text, [...text.matchAll(/\n/g)].map((found) => found.index));
  return firstFrom(lineStarts.get(text), at) + 1;
}

export function once(owner, name, key, work) {
  const known = (owner[name] ??= new Map());
  if (!known.has(key)) known.set(key, work());
  return known.get(key);
}
