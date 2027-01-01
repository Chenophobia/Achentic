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
const ATTACKS = /^[ \t>#*_-]*ATTACKS[ \t*_]*:[\s*_-]*(?![*_]*(?:VERDICT|DECIDED))(\S.*)$/m;

export const plainVerdict = (text) => text.replace(VERDICT, "VERDICT: $1");

function section(text, heading) {
  const lines = String(text ?? "").replace(/^(`{3,})[\s\S]*?^\1[ \t]*$/gm, "").split("\n");
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) return undefined;
  const rest = lines.slice(start + 1);
  const below = new RegExp(`^#{1,${lines[start].indexOf(" ")}} `);
  const end = rest.findIndex((line) => below.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n").trim();
}

function itemsIn(body) {
  const items = [];
  for (const line of body.split("\n")) {
    const opened = line.match(ITEM);
    if (opened) items.push(opened[1].trim());
    else if (/^\s+\S/.test(line) && items.length > 0) items[items.length - 1] += ` ${line.trim()}`;
  }
  return items;
}

function askedIn(part) {
  const listed = itemsIn(section(part, /^###? Checklist\b/) ?? "");
  if (listed.length > 0) return listed;
  const done = section(part, /^###? Done-check\b/);
  if (!done) return [];
  const items = itemsIn(done);
  return items.length > 0 ? items : [done.replace(/\s+/g, " ")];
}

export function checklistOf(ticket) {
  return String(ticket ?? "").split(/^(?=## Added )/m).flatMap(askedIn);
}

export function madeIn(report) {
  const body = section(report, /^## Checklist\b/) ?? "";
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

export function answerForm(asked) {
  return [
    "## The form of your answer",
    "",
    "Code reads your answer. Give these lines exactly, each on its own line, with the proof on the same line. A missing line stops the merge.",
    "",
    ...(asked.length > 0 ? [`LINE <number>: PASS - <proof>   one for each checklist line, 1 to ${asked.length}; the states are PASS, FAIL and DOES NOT APPLY - <reason>`] : []),
    `POINT <number>: PASS - <proof>   one for each of the six points, 1 to ${POINTS.length}; the same states`,
    "ATTACKS: <which simple attacks you tried on the throwaway copy and what happened, or why none fits>",
    "DECIDED: <one plain sentence for the owner on what was decided>   at most three, only when it passes",
    "VERDICT: PASS, VERDICT: FAIL or VERDICT: BLOCKED as the last line",
  ].join("\n");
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
  const answer = { word, lines, points, attacks };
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
