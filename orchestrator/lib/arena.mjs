import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { READ_ONLY_TOOLS, ask, measured } from "./agents.mjs";
import { knownLenses, learn, lessonsFor, rubricFor, slug } from "./lenses.mjs";
import { LIMIT } from "./limits.mjs";
import { effortFor } from "./models.mjs";
import { notify } from "./notify.mjs";
import { git } from "./proc.mjs";
import { writeShared } from "./shareable.mjs";
import { ticketNumber, titleOf, workDir } from "../../sensors/lib/tickets.mjs";

const WINNER_LINE = /^WINNER: (.+?)\s*$/gm;
const LESSON_LINE = /^LESSON: (.+?)\s*$/m;
const ROUTE_LINE = /^ROUTE: (FAST|ARENA)\b(.*)$/gm;
const ADR_PART = /^## ADR\s*\n([\s\S]*?)(?=^WINNER: |^LESSON: )/m;
const ADRS = "docs/adr";
const ADRS_SHOWN = 60;
const MAX_ROUTED = 4;
const RULES = "Do not edit, create or delete any file, do not commit, and do not start a server. Your reply is your whole output.";

function researchPrompt(job, lens, others) {
  return [
    `You are one of ${others.length + 1} researchers in a design arena for the ticket in ${job.ticket}.`,
    `Your lens is ${lens.name}: ${lens.focus}`,
    `The others argue from these lenses: ${others.map((other) => other.name).join(", ")}. Leave their ground to them and argue yours as strongly as it honestly deserves.`,
    "Read CLAUDE.md and the ticket, then trace the code this ticket touches yourself.",
    "Search the web when a fact from outside this repository would change the design, such as a library's limits or a known pitfall, and name the source.",
    RULES,
    "Reply with a proposal in markdown, under 60 lines: what you found in the code, with file paths; the design you propose; the files it would touch;",
    "what existing code it removes, merges or simplifies, since a design that leaves the codebase leaner beats one that only adds; how it meets the done-check; what it costs in complexity, run time and risk; and the strongest argument against it.",
  ].join(" ");
}

function critiquePrompt(dir, lens, others) {
  return [
    `You are still the ${lens.name} researcher. The other researchers' proposals are now in ${dir}: ${others.map((other) => `${other.key}.md`).join(", ")}. Read them.`,
    "Reply in markdown, under 60 lines. First, for each other proposal: your strongest objection, backed by something in the code, and the one thing in it worth stealing.",
    "Then your own proposal revised in light of theirs: say what you changed and what you conceded. Do not defend a point you no longer believe.",
    RULES,
  ].join(" ");
}

function index(config) {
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
  const records = index(config);
  return [
    records.length > 0
      ? `This project keeps a record of its earlier design decisions. The newest are listed here by file, title and tags:\n\n${records.join("\n")}\n\nOpen the ones that bear on this ticket first, and stay consistent with them or say plainly why this ticket breaks from one.`
      : "",
    `After the project's own records, weigh these general lessons from earlier arenas on all projects; where a lesson and this project's records disagree, the project's records win:\n\n${lessonsFor(config)}\n\n`,
  ].join(" ");
}

function routePrompt(config, job, lenses) {
  return [
    `You decide how the ticket in ${job.ticket} is designed. There are two paths.`,
    "FAST: one builder designs and builds it. Right for most tickets: a small change, a bug with a clear cause, or work whose shape the code or an earlier decision already settles.",
    "ARENA: several researchers each propose a design from a different lens, criticise each other, and a judge decides before the builder starts. It costs several times more and adds ten to twenty minutes,",
    "so it is right only when the design is the hard part: more than one plausible shape, a choice that is expensive to reverse, or real doubt about data, scale or speed.",
    "Read CLAUDE.md and the ticket, and look at the code enough to judge that.",
    memory(config),
    `The lenses available are: ${lenses.map((lens) => `${lens.key} (${lens.focus})`).join("; ")}.`,
    RULES,
    "Reply with two or three sentences of reasoning, then end with exactly one line: ROUTE: FAST, or ROUTE: ARENA followed by the two to four lens names, separated by commas, whose disagreement would be most useful for this ticket.",
  ].join(" ");
}

function judgePrompt(config, job, dir, entries) {
  const files = entries.flatMap((entry) => [`${entry.lens.key}.md`, ...(entry.critique ? [`${entry.lens.key}-critique.md`] : [])]);
  return [
    `You are the judge of a design arena for the ticket in ${job.ticket}. You wrote none of the proposals.`,
    `In ${dir} are the researchers' proposals and, where a file name ends in -critique, a researcher's objections to the others and its revised proposal: ${files.join(", ")}.`,
    "Read CLAUDE.md, the ticket and every one of those files, and check against the code yourself any claim the decision turns on.",
    memory(config),
    `Score each proposal against this rubric:\n\n${rubricFor(config)}\n\n`,
    "Then decide. Crown one proposal, or merge parts of several into one design when that is truly better than any single one; a compromise that keeps a part of each to be fair is worse than a clear winner.",
    RULES,
    "Reply with the decision in markdown, under 80 lines: the score table; the design to build, specific enough to build from, with its shape, the files and the order of work;",
    "what existing code the builder removes or simplifies first; what was taken from which proposal; what was rejected and why; the risks the builder must watch.",
    "After the decision add a section headed exactly ## ADR: the decision record this project keeps, under 25 lines, readable without the proposals:",
    "a first line Tags: with three to six lower-case words for the parts of the app and the kind of choice it covers; a second line Related: with the ticket ids of the earlier records this one builds on or overrides, or none; then these five parts in this order, each under a heading of exactly that name written with three hashes: Context (the question), Options considered (a line each), Decision (with the reason), Consequences (what it commits later tickets to), How it is checked.",
    `Then one line: WINNER: followed by one lens name (${entries.map((entry) => entry.lens.name).join(", ")}) or by MERGED.`,
    "If this arena taught something that would help the judge of a different project, and only then, add a last line: LESSON: followed by that one general sentence, naming no file, ticket or project.",
  ].join(" ");
}

function record(state, job, role, name, round, model, result) {
  const log = `${job.id}-${role}-${name}-${round}.json`;
  state.saveOutput(log, result.raw ?? "");
  state.recordRun({ ticket: job.id, role, lens: role === "judge" ? undefined : name, round, attempt: 1, log, model, ...measured(result) });
}

function untouched(config, head, dir) {
  const changed = git(config.repo, "status", "--porcelain", "-uall").split("\n").filter(Boolean).map((line) => line.slice(3));
  return git(config.repo, "rev-parse", "HEAD") === head && changed.every((path) => path.startsWith(`${dir}/`));
}

function round(config, state, job, name, entries, promptFor) {
  return Promise.all(
    entries.map(async (entry) => {
      const model = entry.lens.model ?? config.arenaModel ?? config.builderModel;
      const result = await ask(config, {
        engine: entry.lens.engine,
        lens: entry.lens.name,
        prompt: promptFor(entry.lens, entries.filter((other) => other !== entry).map((other) => other.lens)),
        model,
        effort: effortFor(config, "arena", job.effort),
        mode: "default",
        tools: READ_ONLY_TOOLS,
        resume: entry.session,
        timeoutMs: config.arenaTimeoutMs ?? config.verdictTimeoutMs,
        maxUsd: config.arenaMaxUsd ?? config.verdictMaxUsd,
      });
      record(state, job, "researcher", entry.lens.key, name, model, result);
      return { ...entry, result };
    }),
  );
}

const answered = (entry) => entry.result.ok && entry.result.text.trim() !== "";
const names = (entries) => entries.map((entry) => entry.lens.name).join(", ");
const VOID = { kind: "block", message: "An arena agent changed the repository; the arena is void" };
const limited = (result) => !result.ok && (result.held || LIMIT.test(result.error));
const pauseFor = (who, result) => (result.held ? { kind: "held" } : { kind: "pause", message: `The ${who} stopped at the account's limit: ${result.error}` });

async function judged(config, state, job, dir, entries) {
  const model = config.judgeModel ?? config.verifierModel;
  const result = await ask(config, { prompt: judgePrompt(config, job, dir, entries), model, effort: effortFor(config, "judge", job.effort), mode: "default", tools: READ_ONLY_TOOLS, timeoutMs: config.verdictTimeoutMs, maxUsd: config.verdictMaxUsd });
  record(state, job, "judge", "judge", "decision", model, result);
  if (limited(result)) return { paused: result };
  const winner = [...result.text.matchAll(WINNER_LINE)].at(-1)?.[1];
  if (!result.ok || winner === undefined) return undefined;
  return { text: result.text, winner, adr: result.text.match(ADR_PART)?.[1]?.trim(), lesson: result.text.match(LESSON_LINE)?.[1] };
}

async function routed(config, state, job, say) {
  const known = knownLenses(config);
  const model = config.routerModel ?? config.arenaModel ?? config.builderModel;
  const result = await ask(config, { prompt: routePrompt(config, job, [...known.values()]), model, effort: effortFor(config, "router", job.effort), mode: "default", tools: READ_ONLY_TOOLS, timeoutMs: config.arenaTimeoutMs ?? config.verdictTimeoutMs, maxUsd: config.arenaMaxUsd ?? config.verdictMaxUsd });
  record(state, job, "judge", "judge", "routing", model, result);
  if (limited(result)) return { paused: result };
  const [, route, rest = ""] = [...result.text.matchAll(ROUTE_LINE)].at(-1) ?? [];
  const keys = [...new Set(rest.split(",").map(slug))];
  const lenses = keys.filter((key) => known.has(key)).slice(0, MAX_ROUTED).map((key) => known.get(key));
  if (result.ok && route === "ARENA" && lenses.length >= 2) {
    await say("routed to the arena", lenses.map((lens) => lens.name).join(", "));
    return { lenses };
  }
  await say("routed to the fast path", result.ok && route === "FAST" ? "One builder is enough for this ticket" : "The routing call gave no usable answer");
  return { lenses: undefined };
}

function adrText(job, decision, entries) {
  const line = (name) => decision.adr.match(new RegExp(`^${name}:[ \\t]*(.*)$`, "im"))?.[1] ?? "";
  const list = (text) => text.split(",").map((item) => item.trim()).filter((item) => item !== "" && !/^none\.?$/i.test(item));
  const related = list(line("Related")).filter((id) => ticketNumber(id) !== undefined && id !== job.id);
  const body = decision.adr.replace(/^(Tags|Related):.*\n?/gim, "").replace(/^### /gm, "## ").trim();
  return [
    "---",
    "type: decision",
    "status: accepted",
    "sources: []",
    `title: ${JSON.stringify(`${job.id}: ${job.title}`)}`,
    `ticket: ${job.id}`,
    `date: ${new Date().toISOString().slice(0, 10)}`,
    `winner: ${JSON.stringify(decision.winner)}`,
    `lenses: [${entries.map((entry) => entry.lens.key).join(", ")}]`,
    `tags: [${list(line("Tags")).map((tag) => tag.toLowerCase().replace(/[^a-z0-9-]+/g, "-")).join(", ")}]`,
    "---",
    "",
    `# ${job.id}: ${job.title}`,
    "",
    body,
    ...(related.length > 0 ? ["", `Related: ${related.map((id) => `[[${id}]]`).join(", ")}`] : []),
  ].join("\n");
}

export async function arena(config, state, job) {
  const dir = `${workDir(job.id)}/2-design/arena`;
  const say = (step, detail = "") => notify(config, state, `${job.label}: arena · ${step}`, detail);
  const head = git(config.repo, "rev-parse", "HEAD");
  let chosen = job.lenses;
  if (chosen === undefined) {
    const route = await routed(config, state, job, say);
    if (route.paused) return pauseFor("router", route.paused);
    chosen = route.lenses;
  }
  if (!untouched(config, head, dir)) return VOID;
  if (chosen === undefined) return { kind: "ok" };
  const started = chosen.map((lens) => ({ lens }));

  await say("research", names(started));
  const researched = await round(config, state, job, "research", started, (lens, others) => researchPrompt(job, lens, others));
  const researchLimit = researched.find((entry) => limited(entry.result));
  if (researchLimit) return pauseFor(`researcher (${researchLimit.lens.name})`, researchLimit.result);
  if (!untouched(config, head, dir)) return VOID;
  const proposals = researched.filter(answered).map((entry) => ({ lens: entry.lens, session: entry.result.session, proposal: entry.result.text }));
  if (proposals.length < 2) {
    await say("skipped", `Only ${proposals.length} of ${started.length} researchers returned a proposal; building without the arena`);
    return { kind: "ok" };
  }
  for (const entry of proposals) writeShared(config, `${dir}/${entry.lens.key}.md`, entry.proposal);

  let entries = proposals;
  if (config.arenaCritique !== false) {
    await say("critique", names(proposals));
    const critiqued = await round(config, state, job, "critique", proposals, (lens, others) => critiquePrompt(dir, lens, others));
    const critiqueLimit = critiqued.find((entry) => limited(entry.result));
    if (critiqueLimit) return pauseFor(`researcher (${critiqueLimit.lens.name})`, critiqueLimit.result);
    if (!untouched(config, head, dir)) return VOID;
    entries = critiqued.map(({ result, ...entry }) => (answered({ result }) ? { ...entry, critique: result.text } : entry));
    for (const entry of entries) if (entry.critique) writeShared(config, `${dir}/${entry.lens.key}-critique.md`, entry.critique);
  }

  await say("judging", names(entries));
  const decision = await judged(config, state, job, dir, entries);
  if (decision?.paused) return pauseFor("judge", decision.paused);
  if (!untouched(config, head, dir)) return VOID;
  if (decision) writeShared(config, `${dir}/decision.md`, decision.text);
  if (decision?.adr) writeShared(config, `${ADRS}/${job.id}.md`, adrText(job, decision, entries));
  if (decision?.lesson && learn(config, decision.lesson, `${job.id}, ${new Date().toISOString().slice(0, 10)}`)) await say("lesson kept", decision.lesson);
  git(config.repo, "add", dir, ...(decision?.adr ? [`${ADRS}/${job.id}.md`] : []));
  git(config.repo, "commit", "-q", "-m", `${job.id}: record the arena (${decision ? `winner: ${decision.winner}` : "no decision"})`);
  await say(decision ? "decided" : "undecided", decision ? `Winner: ${decision.winner}. Decision in ${dir}/decision.md` : `The judge gave no decision; the builder chooses among the proposals in ${dir}`);
  return { kind: "ok", plan: { dir, decision: decision ? `${dir}/decision.md` : undefined } };
}
