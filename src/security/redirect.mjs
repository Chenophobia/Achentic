import { DEEPEST, IDENTIFIER, everyChoice, leadingPieces, origin } from "./glued.mjs";
import { AS_TEXT, declarationOf, hasInput, isAllowedAddress, startsAtRoot } from "./input.mjs";
import { closing, expressionEnd, listAt, once } from "./source.mjs";

const SAFE_START = /^(?:\/(?![/\\])[^]|\?|#|https?:\/\/[^/]+\/)/;
const ENDS_THE_HOST = /^[/?#]/;
const PATH_OF_ADDRESS = /\.\s*pathname(?![\w$])/;
const PART_AFTER_HOST = /\.\s*(?:pathname|search|hash)$/;
const SAME_HOST = /(?:(?<!\s)\s*\.\s*(?:replace|split|toLowerCase|trim)\s*\(\s*(?:(?:["'`]\s*["'`]|\/\s*\/\w*)(?:\s*,\s*(?:["'`]\s*["'`]|-?\d+))?)?\s*\)(?:\s*\[\s*0\s*\])?)+$/;
const PAGE = String.raw`(?:(?:window|document|self|globalThis)\s*\.\s*)?location`;
const NEXT_URL = String.raw`(?:req|request)\s*\.\s*nextUrl(?:\s*\.\s*clone\s*\(\s*\))?`;
const OWN_STRING = new RegExp(String.raw`^(?:${PAGE}\s*\.\s*(?:href|pathname)|(?:req|request)\s*\.\s*headers\s*(?:\.\s*host|\[\s*["']\s*["']\s*\]))`);
const OWN_PAGE = new RegExp(String.raw`^(?:new\s+URL\s*\(\s*)?${PAGE}(?:\s*\.\s*href)?\s*\)?$`);
const OWN_BASE = new RegExp(String.raw`^(?:(?:(?:c|ctx|context)\s*\.\s*)?(?:req|request)\s*\??\.\s*url|event\s*\.\s*(?:url|request\s*\.\s*url)|${NEXT_URL}|${PAGE}(?:\s*\.\s*href)?)$`);
const OWN_OBJECT = new RegExp(`^${NEXT_URL}$`);
const NEW_URL = /^new\s+URL\s*\(/;
const ORIGIN_OF = /\s*\??\.\s*origin$/;

const read = (file, range) => origin(file, range, () => true);

function withoutAsText(file, range) {
  const { start, text } = read(file, range);
  return read(file, { start, end: start + text.replace(AS_TEXT, "").length });
}

function hostWritten(file, range, allowed) {
  const { start, text } = withoutAsText(file, range);
  if (!IDENTIFIER.test(text)) return false;
  const scope = declarationOf(file, text, start)?.scope ?? { start: 0, end: file.code.length };
  const pattern = new RegExp(`(?<![\\w$.])${text.replaceAll("$", "\\$")}\\s*\\.\\s*(?:host|hostname|href)\\s*=(?!=)`, "g");
  const written = once(file, "hosts", `${scope.start} ${pattern.source}`, () => [...file.code.slice(scope.start, scope.end).matchAll(pattern)]);
  return written.some((found) => {
    const from = scope.start + found.index + found[0].length;
    const value = { start: from, end: expressionEnd(file.code, from) };
    return hasInput(file, value) && !allowed(followed(file, value, allowed));
  });
}

const followed = (file, range, allowed) => origin(file, range, (at) => allowed(at) || hostWritten(file, at, allowed));

function keepsPath(file, path, allowed) {
  const from = followed(file, path, allowed);
  if (allowed(from) || (!hasInput(file, path) && !PATH_OF_ADDRESS.test(from.text))) return true;
  const [first] = leadingPieces(file, from);
  return first?.text !== undefined && SAFE_START.test(first.text);
}

function isOwnBase(file, range, allowed, depth) {
  if (hostWritten(file, range, allowed)) return false;
  return !hasInput(file, range) || OWN_BASE.test(followed(file, range, allowed).text) || isOwnUrl(file, range, allowed, depth);
}

function isOwnUrl(file, range, allowed, depth = 0) {
  if (depth > DEEPEST || hostWritten(file, range, allowed)) return false;
  const at = withoutAsText(file, range);
  if (OWN_PAGE.test(at.text.replace(SAME_HOST, "")) || OWN_OBJECT.test(at.text)) return true;
  if (NEW_URL.test(at.text)) {
    const open = at.start + at.text.indexOf("(");
    if (closing(file.code, open) !== at.end - 1) return false;
    const [path, base] = listAt(file.code, open);
    if (path === undefined) return false;
    if (base === undefined) return OWN_BASE.test(followed(file, path, allowed).text) || isOwnUrl(file, path, allowed, depth + 1);
    return keepsPath(file, path, allowed) && isOwnBase(file, base, allowed, depth + 1);
  }
  const declared = IDENTIFIER.test(at.text) ? declarationOf(file, at.text, at.start) : undefined;
  if (declared === undefined || !declared.whole) return false;
  const later = file.assigned.filter((one) => one.names[0].name === at.text && one.scope.start === declared.scope.start);
  return [declared, ...later].every(({ init }) => isOwnUrl(file, init, allowed, depth + 1));
}

function isOwnOrigin(file, range, allowed, depth = 0) {
  if (depth > DEEPEST) return false;
  const at = read(file, range);
  const member = ORIGIN_OF.exec(at.text);
  if (member) return isOwnUrl(file, { start: at.start, end: at.start + member.index }, allowed);
  const declared = IDENTIFIER.test(at.text) ? declarationOf(file, at.text, at.start) : undefined;
  if (declared === undefined) return false;
  if (declared.whole) return isOwnOrigin(file, declared.init, allowed, depth + 1);
  return declared.names.some(({ name, key }) => name === at.text && key === "origin") && isOwnUrl(file, declared.init, allowed);
}

function hostStays(file, pieces, allowed, end) {
  for (const { text, range } of pieces) {
    if (text !== undefined && ENDS_THE_HOST.test(text)) return true;
    if (range === undefined || !hasInput(file, range)) continue;
    const at = read(file, range);
    return PART_AFTER_HOST.test(at.text) || allowed(followed(file, range, allowed)) || startsAtRoot(file, at, end);
  }
  return true;
}

function assignedOnly(file, { start, text }) {
  const declared = declarationOf(file, text, start);
  if (declared !== undefined && (declared.whole || hasInput(file, declared.init))) return [];
  return file.assigned.filter((one) => one.names[0].name === text && one.scope.start <= start && start < one.scope.end).map(({ init }) => init);
}

export function leadsAway(file, value) {
  const allowed = (range) => isAllowedAddress(file, range, value.end);
  const resolved = followed(file, value, allowed);
  if (hostWritten(file, value, allowed) || hostWritten(file, resolved, allowed)) return true;
  const pieces = leadingPieces(file, resolved);
  const first = pieces[0];
  if (first === undefined || (first.text !== undefined && SAFE_START.test(first.text))) return false;
  const deciding = first.text === undefined ? 0 : /^(?:\/{1,2}|https?:\/\/)$/.test(first.text) ? 1 : -1;
  const decides = pieces[deciding];
  if (decides?.range === undefined) return false;
  if (isOwnOrigin(file, decides.range, allowed)) return !hostStays(file, pieces.slice(deciding + 1), allowed, value.end);
  if (OWN_STRING.test(file.code.slice(decides.range.start, decides.range.end))) return false;
  const seen = new Set();
  const stays = (range) => everyChoice(file, range, (one) => {
    if (!hasInput(file, one) || isOwnUrl(file, one, allowed)) return true;
    const from = followed(file, one, allowed);
    if (allowed(from) || isOwnUrl(file, from, allowed)) return true;
    const base = followed(file, withoutAsText(file, from), allowed);
    if (isOwnUrl(file, base, allowed)) return true;
    if (from.start !== one.start && hasInput(file, from)) return stays(from);
    const given = assignedOnly(file, base);
    return given.length > 0 && given.every((init) => seen.has(init) || (seen.add(init), stays(init)));
  });
  return !stays(decides.range);
}
