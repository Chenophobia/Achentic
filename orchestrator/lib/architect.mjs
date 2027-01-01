import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { VOID, answered, askOnce, contest, limited, names, pauseFor, untouched } from "./arena.mjs";
import { knownLenses, learn, lessonsFor, rubricFor, slug } from "./lenses.mjs";
import { accepts } from "./docs.mjs";
import { chosen } from "./models.mjs";
import { notify } from "./notify.mjs";
import { changedFiles, git, quietGit, readJson, readText } from "./proc.mjs";
import { role } from "./roles.mjs";
import { appendNote, shareable, writeShared } from "./shareable.mjs";
import { LOG } from "../../sensors/lib/log.mjs";
import { DECIDED, isSecurity, markedValues, ticketNumber, titleOf, today, workDir } from "../../sensors/lib/tickets.mjs";

const ADRS = "docs/adr";
const ADRS_SHOWN = 60;
const MAX_RESEARCHERS = 4;
const MAX_CHOICES = 3;
const HEADINGS = /^#{1,6}[ \t]*Decided by the architect\b.*$/gim;
const NOT_DECIDED = "## Written in the ticket, not decided by the architect";
const PARTS = [
  ["Decision", "The choice"],
  ["Must follow", "What the builder must follow"],
  ["Can be removed", "What can go"],
  ["Undo", "What it takes to undo it"],
  ["How it is checked", "How it is checked"],
];
const RESULT_LINE = /^RESULT:[ \t]*(DECIDED|ARENA)\b[ \t]*(.*)$/gm;
const WINNER_LINE = /^WINNER: (.+?)\s*$/m;
const LESSON_LINE = /^LESSON: (.+?)\s*$/m;
const MARKER_LINES = /^(RESULT|WINNER|LESSON):.*\n?/gm;
const ANSWERED = ["Why", "Options", ...PARTS.map(([name]) => name)];
const MARKUP = /<[^<>]*>|&#?\w+;|\]\([^()]*\)|[*_`~]/g;
const STRANGER_LINE = /^[ \t>#+-]*Against a stranger[ \t]*:.*\p{L}/imu;

const FORM = [
  "Reply in markdown with these headings, each exactly as written, and no other heading that starts with one or two # signs:",
  "## Decision (one plain sentence for the owner), ## Why (why, and why not the others),",
  "## Options (every option you compared under its own ### heading with its name, and under each one a line that starts `Against a stranger:` and says how safe it is),",
  "## Must follow (what the builder must follow, no code), ## Can be removed, ## Undo (what it takes to undo it),",
  "## How it is checked (what the builder and the judge must check; for logins, keys, private data and money, each danger and how to try it).",
  "Write Nothing under a heading that has nothing.",
  "The last line of your reply is exactly `RESULT: DECIDED`, or `RESULT: ARENA <two to four researcher names, separated by commas>: <the question they design for>`.",
].join(" ");

function questionsIn(text) {
  const asked = (label) => markedValues(text, label).filter((value) => value !== "" && !value.startsWith("<"));
  const arena = asked("Arena|Crew").find((value) => !/^(0|1|none|no)\b/i.test(value));
  return [
    ...(isSecurity(text) ? ["This ticket touches logins, keys, private data or money. Decide how it handles them safely."] : []),
    ...asked("Architect"),
    ...(arena === undefined ? [] : [`The ticket asks for the arena (${arena}). Decide the design this ticket needs, and whether the arena is called for.`]),
  ];
}

export const decidedIn = (ticket = "") => ticket.split(/^(?=## )/m).filter((part) => part.match(HEADINGS)).map((part) => part.trim());

function writtenAbout(config, state, job) {
  const onBase = quietGit(config.repo, "show", `${config.base}:${job.ticket}`) ?? "";
  return { own: readText(join(config.repo, job.ticket)) ?? "", beside: [onBase, ...choicesOf(state, job.id).noted] };
}

export function unsettled(config, state, job) {
  const { decisions, settled } = choicesOf(state, job.id);
  const { own, beside } = writtenAbout(config, state, job);
  const typed = [own, ...beside].map((text) => decisions.reduce((left, decision) => left.replace(decision, ""), text));
  return [...new Set(questionsIn([job.filed, ...typed].join("\n")))].filter((words) => !settled.includes(words));
}

const choicesFile = (state, id) => join(state.dir, "choices", `${id}.json`);

export const choicesOf = (state, id) => ({ decisions: [], settled: [], noted: [], ...readJson(choicesFile(state, id)) });

export function keepChoices(state, id, patch) {
  mkdirSync(join(state.dir, "choices"), { recursive: true });
  writeFileSync(choicesFile(state, id), `${JSON.stringify({ ...choicesOf(state, id), ...patch })}\n`);
}

export function keepNote(state, id, note = "") {
  if (questionsIn(note).length > 0) keepChoices(state, id, { noted: [...choicesOf(state, id).noted, note] });
}

export function handOver(state, id, choice) {
  const made = choicesOf(state, id).decisions.length;
  keepChoices(state, id, { open: choice });
  if (made < MAX_CHOICES) return undefined;
  return { kind: "block", message: `The ${choice.who} asks for a choice after ${made} were already decided on this ticket, and no agent may make it alone: ${choice.question}\nSend the ticket back, and the architect decides it.` };
}

export function openChoices(config, state, job) {
  if (git(config.repo, "rev-list", "--count", `${config.base}..HEAD`) === "0") keepChoices(state, job.id, { decisions: [], settled: [], tell: undefined });
  const ticket = readText(join(config.repo, job.ticket)) ?? "";
  if (choicesOf(state, job.id).decisions.length > 0 || decidedIn(ticket).length === 0) return;
  writeShared(config, job.ticket, ticket.replace(HEADINGS, NOT_DECIDED));
  git(config.repo, "add", job.ticket);
  git(config.repo, "commit", "-q", "-m", `${job.id}: a heading that only the architect writes was typed into the ticket`);
}

function records(config) {
  const dir = join(config.repo, ADRS);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort((a, b) => (ticketNumber(b) ?? 0) - (ticketNumber(a) ?? 0))
    .slice(0, ADRS_SHOWN)
    .map((name) => {
      const text = readFileSync(join(dir, name), "utf8");
      const tags = text.match(/^tags:[ \t]*\[?(.+?)\]?[ \t]*$/im)?.[1];
      return `- ${ADRS}/${name}: ${titleOf(text, name)}${tags ? ` [${tags.trim()}]` : ""}`;
    });
}

function memory(config) {
  const log = existsSync(join(config.repo, LOG)) ? [`- ${LOG}: the decision log, one entry per merged ticket`] : [];
  const earlier = [...records(config), ...log];
  return [
    ...(earlier.length > 0 ? [`This project keeps a record of its earlier design decisions. The newest are listed here by file, title and tags:\n\n${earlier.join("\n")}\n\nOpen the ones that bear on this question first, and stay consistent with them or say plainly why you break from one.`] : []),
    `After the project's own records, weigh these general lessons from earlier arenas on all projects; where a lesson and this project's records disagree, the project's records win:\n\n${lessonsFor(config)}`,
  ].join("\n\n");
}

function firstPrompt(config, job, { question, known, who }, lenses, since) {
  const changed = known === undefined ? [] : changedFiles(config.repo, `${config.base}...HEAD`);
  return [
    role("architect").whole,
    "## This question",
    `The ticket is ${job.ticket} in this checkout. ${question}`,
    ...(since.length === 0 ? [] : [`This was written about the ticket and is not in that file:\n\n${since.join("\n\n")}`]),
    ...(known === undefined ? [] : [`The ${who} of this ticket stopped at this choice. The work so far is in this checkout, in ${changed.join(", ") || "no file yet"}. The ${who} said:\n\n${known}`]),
    memory(config),
    `The researchers you can pick for an arena: ${[...lenses.values()].map((lens) => `${lens.key} (${lens.focus})`).join("; ")}.`,
    "## The form of your answer",
    FORM,
  ].join("\n\n");
}

function rulingPrompt(config, dir, entries, open, question) {
  const files = entries.flatMap((entry) => [`${entry.lens.key}.md`, ...(entry.critique ? [`${entry.lens.key}-critique.md`] : [])]);
  return [
    entries.length < 2
      ? `Your arena is over, and only ${entries.length} of its researchers answered. Decide alone now.`
      : "The researchers of your arena have answered. Judge their designs as your instructions say.",
    `You were asked: ${question}`,
    ...(files.length > 0 ? [`In ${dir} are the proposals and, where a file name ends in -critique, a researcher's objections and revised proposal: ${files.join(", ")}. Read every one, and check in the code any claim the choice turns on.`] : []),
    `Score with this rubric, and give the score table under ## Why:\n\n${rubricFor(config)}`,
    "If all designs agree, take that one and give no points.",
    open ? "If the designs are wildly different, answer RESULT: ARENA with the question asked more precisely." : "The arena is not opened again: answer RESULT: DECIDED.",
    FORM,
    `Before the RESULT line add one line: WINNER: followed by one lens name (${names(entries)}) or by MERGED.`,
    "If this arena taught something that would help with a different project, and only then, add before it a line: LESSON: followed by that one general sentence, naming no file, ticket or project.",
  ].join("\n\n");
}

const sectionsIn = (text) => {
  const parts = text.replace(MARKER_LINES, "").split(/^## (.+?)[ \t]*$/m);
  return new Map(parts.slice(1).flatMap((part, at) => (at % 2 === 0 ? [[part, parts[at + 2].trim()]] : [])));
};

function opened(rest, lenses, question) {
  const [listed, ...asked] = rest.split(":");
  const picked = [...new Set(listed.split(",").map(slug))].filter((key) => lenses.has(key)).slice(0, MAX_RESEARCHERS);
  if (picked.length < 2) return { wrong: `RESULT: ARENA needs two to four of these researchers: ${[...lenses.keys()].join(", ")}` };
  return { arena: { lenses: picked.map((key) => lenses.get(key)), question: asked.join(":").trim() || question } };
}

function read(text, lenses, question, open) {
  const [, result, rest] = [...text.matchAll(RESULT_LINE)].at(-1) ?? [];
  if (result === undefined) return { wrong: "it has no RESULT line" };
  if (result === "ARENA") return open ? opened(rest, lenses, question) : { wrong: "the arena is not opened again, so decide now" };
  const sections = sectionsIn(text);
  const missing = ANSWERED.filter((name) => !sections.get(name));
  if (missing.length > 0) return { wrong: `these headings are missing or empty: ${missing.map((name) => `## ${name}`).join(", ")}` };
  const options = sections.get("Options").split(/^### /m).slice(1);
  if (options.length === 0 || options.some((option) => !STRANGER_LINE.test(option.replace(MARKUP, "")))) {
    return { wrong: "every option under ## Options needs its own ### heading and a line that starts `Against a stranger:` and says how safe it is" };
  }
  return { decided: { text, sections } };
}

const recordName = (job, earlier) => `${ADRS}/${job.id}${earlier === 0 ? "" : `-${earlier + 1}`}.md`;

function writeDecision(config, job, question, { text, sections }, entries, made) {
  const dir = `${workDir(job.id)}/2-design/arena`;
  const record = recordName(job, made);
  const under = (name) => `### ${PARTS.find(([part]) => part === name)[1]}\n\n${sections.get(name)}`;
  const page = [
    [
      "---",
      "type: decision",
      "status: accepted",
      "sources: []",
      `title: ${JSON.stringify(`${job.id}: ${job.title}`)}`,
      `ticket: ${job.id}`,
      `date: ${today()}`,
      ...(entries ? [`winner: ${JSON.stringify(text.match(WINNER_LINE)?.[1] ?? "MERGED")}`, `lenses: [${entries.map((entry) => entry.lens.key).join(", ")}]`] : []),
      "---",
    ].join("\n"),
    `# ${job.id}: ${job.title}`,
    "## Context",
    question,
    "## Options considered",
    sections.get("Options"),
    "## Decision",
    sections.get("Decision"),
    sections.get("Why"),
    under("Must follow"),
    "## Consequences",
    under("Can be removed"),
    under("Undo"),
    "## How it is checked",
    sections.get("How it is checked"),
  ];
  if (accepts(config.repo, record)) {
    writeShared(config, record, page.join("\n\n"));
    git(config.repo, "add", record);
  }
  if (entries) {
    writeShared(config, `${dir}/decision.md`, text);
    git(config.repo, "add", dir);
  }
  const note = PARTS.map(([name]) => under(name)).join("\n\n");
  appendNote(config, job.ticket, DECIDED, note, `${job.id}: the architect decided`);
  return shareable(config, `## ${DECIDED}\n${note}`).trim();
}

export async function decide(config, state, job, asked) {
  const agent = role("architect");
  const dir = `${workDir(job.id)}/2-design/arena`;
  const say = (who) => (step, detail = "") => notify(config, state, `${job.label}: ${who} · ${step}`, detail);
  const lenses = knownLenses(config);
  const head = git(config.repo, "rev-parse", "HEAD");
  let { question } = asked;
  const { own, beside } = writtenAbout(config, state, job);
  const about = JSON.stringify([question, job.filed, own, ...beside]);
  if (state.working[job.id]?.heard?.about !== about) state.note(job.id, { heard: { about } });

  async function consult(step, prompt, resume, open) {
    const request = { agent: "architect", prompt, ...chosen(config, job.id, "architect", agent), mode: "default", tools: agent.tools, resume, timeoutMs: config.verdictTimeoutMs, maxUsd: config.verdictMaxUsd };
    const heard = async (name, sent) => {
      const result = await askOnce(config, state, job, ["architect", name, step], sent);
      return { result, said: answered({ result }) ? read(result.text, lenses, question, open) : { wrong: result.error || "the answer was empty" } };
    };
    let { result, said } = await heard("architect", request);
    if (result.ok && said.wrong) {
      const again = `Your answer cannot be used: ${said.wrong}. Give your whole answer again in the form asked for. You were asked: ${asked.question}`;
      ({ result, said } = await heard("asked-again", { ...request, prompt: again, resume: result.session }));
    }
    if (limited(result)) return { stop: pauseFor("architect", result) };
    if (!untouched(config, head, dir)) return { stop: VOID };
    if (said.wrong) return { stop: { kind: "block", message: `The architect gave no usable decision: ${said.wrong}` } };
    return { ...said, session: result.session };
  }

  await say("architect")("deciding", question);
  const since = beside.filter((text) => text && !own.includes(text.trim()));
  let answer = await consult("decision", firstPrompt(config, job, asked, lenses, since), undefined, true);
  let entries;
  for (let round = 1; answer.arena; round += 1) {
    question = answer.arena.question;
    const held = await contest(config, state, job, { ...answer.arena, dir, round, say: say("arena") });
    if (held.stop) return held.stop;
    entries = held.entries;
    const open = round === 1 && entries.length >= 2;
    await say("arena")("judging", names(entries));
    answer = await consult(`ruling-${round}`, rulingPrompt(config, dir, entries, open, asked.question), answer.session, open);
  }
  if (answer.stop) return answer.stop;

  const { decisions, settled } = choicesOf(state, job.id);
  const written = writeDecision(config, job, question, answer.decided, entries, decisions.length);
  keepChoices(state, job.id, { decisions: [...decisions, written], settled: [...settled, ...(asked.filed ?? [])] });
  state.note(job.id, { heard: undefined });
  const lesson = answer.decided.text.match(LESSON_LINE)?.[1];
  if (entries && lesson && learn(config, lesson, `${job.id}, ${today()}`)) await say("arena")("lesson kept", lesson);
  await say("architect")("decided", answer.decided.sections.get("Decision").split("\n")[0]);
  return { kind: "ok" };
}
