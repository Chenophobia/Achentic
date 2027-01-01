import { ask, keepRun } from "./agents.mjs";
import { LIMIT } from "./limits.mjs";
import { chosen } from "./models.mjs";
import { git } from "./proc.mjs";
import { role } from "./roles.mjs";
import { writeShared } from "./shareable.mjs";

const MINUTE = 60_000;

export const answered = (entry) => entry.result.ok && entry.result.text.trim() !== "";
export const VOID = { kind: "block", message: "An arena agent changed the repository; the arena is void" };
export const limited = (result) => !result.ok && (result.held || LIMIT.test(result.error));
export const pauseFor = (who, result) => (result.held ? { kind: "held" } : { kind: "pause", message: `The ${who} stopped at the account's limit: ${result.error}` });
export const names = (entries) => entries.map((entry) => entry.lens.name).join(", ");

function researchPrompt(job, question, lens, others) {
  const named = others.map((other) => other.name).join(", ");
  return role("researcher").say("", { count: others.length + 1, ticket: job.ticket, question, name: lens.name, focus: lens.focus, others: named });
}

function critiquePrompt(dir, lens, others) {
  return role("researcher").say("Critique", { name: lens.name, dir, files: others.map((other) => `${other.key}.md`).join(", ") });
}

export async function askOnce(config, state, job, [who, name, step], request) {
  const key = `${step}/${name}`;
  const earlier = state.working[job.id]?.heard?.[key];
  if (earlier !== undefined) return earlier;
  const result = await ask(config, request);
  const log = `${job.id}-${who}-${name}-${step}.json`;
  keepRun(state, log, { ticket: job.id, role: who, lens: who === "researcher" ? name : undefined, round: step, attempt: 1, log, model: request.model }, result);
  if (answered({ result })) state.note(job.id, { heard: { ...state.working[job.id]?.heard, [key]: { ok: true, text: result.text, session: result.session } } });
  return result;
}

export function untouched(config, head, dir) {
  const changed = git(config.repo, "status", "--porcelain", "-uall").split("\n").filter(Boolean).map((line) => line.slice(3));
  return git(config.repo, "rev-parse", "HEAD") === head && changed.every((path) => path.startsWith(`${dir}/`));
}

function together(config, state, job, step, entries, promptFor) {
  return Promise.all(
    entries.map(async (entry) => {
      const start = chosen(config, job.id, "arena", entry.lens, job.effort);
      const result = await askOnce(config, state, job, ["researcher", entry.lens.key, step], {
        engine: entry.lens.engine,
        lens: entry.lens.name,
        agent: `researcher: ${entry.lens.name}`,
        prompt: promptFor(entry.lens, entries.filter((other) => other !== entry).map((other) => other.lens)),
        ...start,
        mode: "default",
        tools: entry.lens.tools,
        resume: entry.session,
        timeoutMs: config.arenaTimeoutMs ?? entry.lens.minutes * MINUTE,
        maxUsd: config.arenaMaxUsd ?? entry.lens.maxUsd,
      });
      return { ...entry, result };
    }),
  );
}

export async function contest(config, state, job, { lenses, question, dir, round, say }) {
  const step = (name) => (round === 1 ? name : `${name}-${round}`);
  const head = git(config.repo, "rev-parse", "HEAD");
  const stopped = (entries) => {
    const limit = entries.find((entry) => limited(entry.result));
    if (limit) return pauseFor(`researcher (${limit.lens.name})`, limit.result);
    return untouched(config, head, dir) ? undefined : VOID;
  };
  const started = lenses.map((lens) => ({ lens }));

  await say("research", names(started));
  const researched = await together(config, state, job, step("research"), started, (lens, others) => researchPrompt(job, question, lens, others));
  const halted = stopped(researched);
  if (halted) return { stop: halted };
  const proposals = researched.filter(answered).map((entry) => ({ lens: entry.lens, session: entry.result.session, proposal: entry.result.text }));
  for (const entry of proposals) writeShared(config, `${dir}/${entry.lens.key}.md`, entry.proposal);
  if (proposals.length < 2 || config.arenaCritique === false) return { entries: proposals };

  await say("critique", names(proposals));
  const critiqued = await together(config, state, job, step("critique"), proposals, (lens, others) => critiquePrompt(dir, lens, others));
  const interrupted = stopped(critiqued);
  if (interrupted) return { stop: interrupted };
  const entries = critiqued.map(({ result, ...entry }) => (answered({ result }) ? { ...entry, critique: result.text } : entry));
  for (const entry of entries) if (entry.critique) writeShared(config, `${dir}/${entry.lens.key}-critique.md`, entry.critique);
  return { entries };
}
