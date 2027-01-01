import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { runLine, setupLine } from "./check.mjs";
import { dropCheckout, git, reapByCwd, tail } from "./proc.mjs";
import { inScratch } from "./scratch.mjs";

export const POINTS = [
  "It does what it promised",
  "Nothing else broke",
  "It holds up",
  "The old parts are gone",
  "It follows our code rules",
  "The notes are honest",
];

const ITEM = /^(?:\d+[.)]|[-*])\s+(.*)$/;
const MADE = /^(\d+)[.)]\s+(\S.*)$/;
const ROW = /^[ \t>#*_-]*(LINE|POINT)[ \t]+(\d+)\b[^:\n]{0,60}:[ \t*_]*(PASS|FAIL|DOES NOT APPLY|Does not apply|does not apply)\b(.*)$/gm;
const VERDICT = /^[ \t*_]*VERDICT:[ \t*_]*(PASS\+NOTES|PASS|FAIL|BLOCKED)[ \t*_]*$/gm;
const PAGES = /^[ \t*_]*PAGES:[ \t*_]*(PASS|FAIL)[ \t*_]*$/gm;
const ATTACKS =/^[ \t>#*_-]*ATTACKS[ \t*_]*:[\s*_-]*(?![*_]*(?:VERDICT|DECIDED|LINE \d|POINT \d))(\S.*)$/m;

export const plainVerdict = (text) => text.replace(VERDICT, "VERDICT: $1");
export const pagesWord = (text) => [...text.matchAll(PAGES)].at(-1)?.[1];

const unquoted = (text) => String(text ?? "").replace(/^[ \t]*(`{3,}|~{3,})[\s\S]*?^[ \t]*\1[ \t]*$/gm, (block) => block.replace(/[^\n]/g, " "));

function section(text, heading) {
  const whole = String(text ?? "").replace(/\r\n?/g, "\n");
  const bare = unquoted(whole).split("\n");
  const start = bare.findIndex((line) => heading.test(line));
  if (start === -1) return undefined;
  const below = new RegExp(`^#{1,${bare[start].indexOf(" ")}} `);
  const end = bare.findIndex((line, at) => at > start && below.test(line));
  return whole.split("\n").slice(start + 1, end === -1 ? undefined : end).join("\n").trim();
}

function itemsIn(body) {
  const bare = unquoted(body).split("\n");
  const items = [];
  let open = false;
  let gap = false;
  body.split("\n").forEach((line, at) => {
    if (ITEM.test(bare[at])) {
      items.push(line.match(ITEM)[1].trim());
      open = true;
    } else if (line.trim() !== "") {
      if (/^#/.test(bare[at]) || (gap && /^\S/.test(bare[at]))) open = false;
      if (open) items[items.length - 1] += ` ${line.trim()}`;
    }
    gap = line.trim() === "";
  });
  return items;
}

function askedIn(part) {
  const listed = section(part, /^###? Checklist\b/);
  if (listed && itemsIn(listed).length > 0) return { words: listed, items: itemsIn(listed) };
  const done = section(part, /^###? Done-check\b/);
  if (!done) return { words: "", items: [] };
  const items = itemsIn(done);
  return { words: done, items: items.length > 0 ? items : [done.replace(/\s+/g, " ")] };
}

const partsOf = (ticket) => String(ticket ?? "").split(/^(?=## Added )/m).map(askedIn);

export const checklistOf = (ticket) => partsOf(ticket).flatMap((part) => part.items);

export const filedWords = (ticket) => partsOf(ticket).map((part) => part.words).filter(Boolean).join("\n\n");

export function madeIn(report) {
  const body = section(unquoted(report), /^## Checklist\b/) ?? "";
  return new Map(body.split("\n").flatMap((line) => {
    const found = line.trim().match(MADE);
    return found ? [[Number(found[1]), found[2]]] : [];
  }));
}

export function unanswered(report, asked) {
  if (asked.length === 0) return undefined;
  const made = madeIn(report);
  const missing = asked.flatMap((_, index) => (made.has(index + 1) ? [] : [index + 1]));
  const gaps = [
    ...(missing.length > 0 ? [`under "## Checklist" there is no answer for line ${missing.join(", ")}`] : []),
    ...(section(report, /^## Beyond the checklist\b/) ? [] : ['there is no "## Beyond the checklist" section that names what you made beyond the lines, or says Nothing']),
  ];
  if (gaps.length === 0) return undefined;
  return `The build report does not answer the checklist: ${gaps.join("; ")}. Write "<number>. <what you made and where>" for every line, then commit.\n${asked.map((line, index) => `${index + 1}. ${line}`).join("\n")}`;
}

function rowsOf(text, kind, count) {
  const given = [...text.matchAll(ROW)].filter((match) => match[1] === kind);
  return Array.from({ length: count }, (_, index) => {
    const mine = given.filter((match) => Number(match[2]) === index + 1).map(([, , , state, rest]) => ({
      seen: state.toUpperCase(),
      proof: rest.replace(/^[ \t*_]*(?:[-–—:,][ \t]*)?/, "").replace(/[ \t*_]+$/, ""),
    }));
    const row = mine.find((one) => one.seen === "FAIL") ?? mine.filter((one) => one.proof).at(-1);
    return { n: index + 1, seen: row?.seen, proof: row?.proof };
  });
}

export function givenRows(text, kind) {
  const numbers = [...text.matchAll(ROW)].filter((match) => match[1] === kind).map((match) => Number(match[2]));
  if (numbers.length === 0) return [];
  return rowsOf(text, kind, kind === "POINT" ? POINTS.length : Math.max(...numbers));
}

export function readAnswer(text, asked) {
  const word = [...text.matchAll(VERDICT)].at(-1)?.[1];
  const lines = rowsOf(text, "LINE", asked.length);
  const points = rowsOf(text, "POINT", POINTS.length);
  const attacks = text.match(ATTACKS)?.[1];
  const answer = { word, lines, points, attacks, unlisted: givenRows(text, "LINE").slice(asked.length) };
  if (word === "BLOCKED") return { ...answer, outcome: "blocked", why: `The judge answered BLOCKED:\n${tail(text, 12)}` };
  if (word === "FAIL" || [...text.matchAll(ROW)].some((row) => row[3] === "FAIL")) return { ...answer, outcome: "fail" };
  if (word === undefined) return { ...answer, outcome: "blocked", why: "The judge gave no VERDICT line." };
  const missing = [
    ...lines.filter((row) => row.seen === undefined).map((row) => `LINE ${row.n}`),
    ...points.filter((row) => row.seen === undefined).map((row) => `POINT ${row.n}`),
    ...(attacks === undefined ? ["ATTACKS"] : []),
  ];
  if (missing.length > 0) return { ...answer, outcome: "blocked", why: `The judge's answer is missing ${missing.join(", ")}.` };
  return { ...answer, outcome: "pass" };
}

export function briefOf(answer, asked) {
  const failed = (row) => row.seen === "FAIL";
  return [
    ...answer.points.filter(failed).map((row) => `- ${POINTS[row.n - 1]}: no. ${row.proof}`),
    ...answer.lines.filter(failed).map((row) => `- "${asked[row.n - 1]}" is not true. ${row.proof}`),
    ...answer.unlisted.filter(failed).map((row) => `- Something on no line is not right. ${row.proof}`),
  ].join("\n");
}

export function checklistRecord(answer, asked, made) {
  return {
    outcome: answer.outcome,
    attacks: answer.attacks,
    lines: answer.lines.map(({ n, seen, proof }) => ({ n, asked: asked[n - 1], made: made.get(n), seen, proof })),
    points: answer.points.map((row) => ({ ...row, name: POINTS[row.n - 1] })),
  };
}

export async function withOldCopy(config, ref, work) {
  return inScratch(config, async (dir) => {
    const tree = join(dir, "old");
    const data = { old: join(dir, "data-old"), new: join(dir, "data-new") };
    git(config.repo, "worktree", "add", "-q", "--detach", tree, ref);
    try {
      for (const folder of Object.values(data)) mkdirSync(folder);
      const line = setupLine({ ...config, repo: tree });
      const set = line === "" ? undefined : await runLine({ ...config, repo: tree }, line);
      const problem = set !== undefined && (set.code !== 0 || set.timedOut) ? `${line} failed:\n${tail(set.stdout + set.stderr, 20)}` : undefined;
      return await work({ dir, tree, data, problem });
    } finally {
      await reapByCwd(dir, (said) => config.log?.(said));
      dropCheckout(config.repo, tree);
    }
  });
}
