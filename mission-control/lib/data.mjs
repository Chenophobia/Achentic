import { existsSync, readdirSync } from "node:fs";
import { readTicketLog } from "../../orchestrator/lib/ticketlog.mjs";
import { basename, dirname, join } from "node:path";
import { classified, yesHold } from "../../orchestrator/lib/yes.mjs";
import { changeOf, filedRecord, forecastIds, inboxEntries, isJudged, notWaitingFor, previewPath, ticketNumber, titleOf, verdictPaths, workDir } from "../../sensors/lib/tickets.mjs";
import { LOG, closedAt, hasMoved, judgedRef, logAt, readLog, show, ticketTextAt } from "../../sensors/lib/log.mjs";
import { snapshot } from "../../sensors/lib/notes.mjs";
import { askLiveOften, releaseStatus, repoWebUrl, ticketsBetween } from "../../orchestrator/lib/versions.mjs";
import { developmentStatus } from "../../orchestrator/lib/development.mjs";
import { checklist, checklistItems, spentLine } from "../../orchestrator/lib/checklist.mjs";
import { answerOf, pending } from "../../orchestrator/lib/decisions.mjs";
import { limitReset } from "../../orchestrator/lib/limits.mjs";
import { billedOn, outputFile } from "../../orchestrator/lib/models.mjs";
import { queue } from "../../orchestrator/lib/pipeline.mjs";
import { epicOf, heldReason } from "../../orchestrator/lib/order.mjs";
import { aboutTicket, runHolds } from "../../orchestrator/lib/state.mjs";
import { inLine, lineWords, turnOf } from "../../orchestrator/lib/turn.mjs";
import { FREE_TO_START, USAGE_LIMIT, busyWorkers, capOf, defaultCap, holding, readLimits, ticketsUnderWay, turnWait, ticketSeats } from "../../orchestrator/lib/workers.mjs";
import { minFreeGb, shortage } from "../../orchestrator/lib/disk.mjs";
import { waitsOf } from "../../orchestrator/lib/waits.mjs";
import { PHASES, skillsByPhase } from "./phases.mjs";
import { previewFor, previewSettings } from "./preview.mjs";
import { crewOf, helperModel, liveRole, stageOf } from "./crew.mjs";
import { activity, liveAction, liveSession, sessionSteps, short } from "./transcript.mjs";
import { jsonLines, quietGit, readJson, readText, repoTitle } from "../../orchestrator/lib/proc.mjs";

export { repoTitle };

const ROLE_WHO = { builder: "builder", verifier: "verifier", "docs-writer": "documentation writer" };

const DAY = 864e5;
const MINUTE = 60_000;
const TESTING = /branch checks passed|gates|check|documenting|documentation|verifier|verdict/;
const ownWords = (line) => line.text.replace(/`.*`/, "");
const STAGE_PHASE = { arena: 1, gates: 3, check: 3, docs: 3, verifier: 3, landing: 4 };

const read = (file) => readText(file) ?? "";

export const json = (file, fallback) => readJson(file) ?? fallback;

function publishBranch(config) {
  const raw = config?.publish;
  return raw === undefined || raw === "off" ? undefined : raw;
}

export function logLines(dir) {
  return read(join(dir, "orchestrator.log")).split("\n").filter(Boolean).map((line) => {
    const space = line.indexOf(" ");
    return { at: line.slice(0, space), text: line.slice(space + 1) };
  });
}

export const git = (repo, ...args) => quietGit(repo, ...args) ?? "";

export function ticketFiles(repo) {
  const found = {};
  const walk = (dir, place) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name), entry.name);
      else if (ticketNumber(entry.name) !== undefined) found[basename(entry.name, ".md")] = { file: join(dir, entry.name), place };
    }
  };
  walk(join(repo, "tickets"), "tickets");
  return found;
}

function waitFields({ waits, neverStarts } = { waits: [] }) {
  return { waitsFor: waits.map((wait) => wait.on), waits, neverStarts };
}

function inboxAndWaits(app, ticketsState) {
  const ideas = inboxEntries(app.dir).map((entry) => classified(app.dir, app.repo, ticketsState, entry)).filter((entry) => entry.kind === "idea");
  const forecasts = forecastIds(app.repo, ideas.length);
  const views = waitsOf(app.repo, { home: app.dir, states: ticketsState, ideas: ideas.map(({ text }, index) => ({ id: forecasts[index], text })) });
  const inbox = ideas.map((entry, index) => {
    const forecastId = forecasts[index];
    return {
      id: basename(entry.name, ".md"),
      number: ticketNumber(forecastId),
      forecastId,
      title: titleOf(entry.text, entry.name),
      status: "waiting",
      phase: 0,
      text: entry.text,
      cost: 0,
      attempts: 0,
      updatedAt: undefined,
      ...waitFields(views.get(forecastId)),
    };
  });
  return { inbox, views };
}

function additionsByTarget(app, ticketsState) {
  const additions = {};
  for (const entry of inboxEntries(app.dir).map((entry) => classified(app.dir, app.repo, ticketsState, entry))) {
    if (entry.kind !== "addition") continue;
    (additions[entry.target] ??= []).push(titleOf(entry.text, entry.name));
  }
  return additions;
}

const mentions = (lines, id) => lines.filter((line) => aboutTicket(line.text, id));

function fromBranch(app, id, path) {
  return git(app.repo, "show", `agent/${id}:${path}`) || (show(app.repo, judgedRef(app.repo, `agent/${id}`, id), path) ?? "");
}

function saved(app, id, rel) {
  const path = `${workDir(id)}/${rel}`;
  return read(join(app.repo, path)) || fromBranch(app, id, path);
}

function phaseOf(app, id, status, said) {
  if (status === "waiting" || status === "queued") return 0;
  if (status === "merged" || status === "done") return 5;
  if (status === "rejected") return 0;
  if (status === "review" || status === "merging") return 4;
  if (status === "building") return STAGE_PHASE[stageOf(said)] ?? (saved(app, id, "2-design/design.md") ? 2 : 1);
  const sinceStart = said.slice(said.findLastIndex((line) => /started/.test(ownWords(line))) + 1);
  if (sinceStart.some((line) => /branch checks stopped/.test(line.text))) return 2;
  return sinceStart.some((line) => TESTING.test(ownWords(line))) ? 3 : 2;
}

function heldBack(entry, nowMs) {
  return entry.notBefore !== undefined && Date.parse(entry.notBefore) > nowMs;
}

function statusOf(app, id, entry, place, running, nowMs) {
  if (running.includes(id)) return "building";
  if (isJudged(app.repo, id)) return "merged";
  if (entry?.status === "merging") return "merging";
  if (entry?.status === "rejected" || place === "rejected") return "rejected";
  if (entry?.status === "review") return "review";
  if (entry?.status === "blocked") return "blocked";
  if (entry?.status === "resume") return heldBack(entry, nowMs) ? "paused" : "queued";
  if (place === "ready") return "queued";
  return "done";
}

function heldUntilOf(entry, nowMs) {
  if (entry?.reason === undefined || entry.notBefore === undefined) return undefined;
  const named = limitReset(entry.reason, nowMs);
  return named !== undefined && named - Date.parse(entry.notBefore) > MINUTE ? new Date(named).toISOString() : undefined;
}

function reasonOf(status, entry) {
  if (status === "queued" && entry?.status === "resume" && entry.notBefore !== undefined) return undefined;
  return entry?.reason?.split("\n")[0];
}

function holdsOf(app, state, seats) {
  const root = dirname(app.dir);
  const limits = readLimits(root);
  const base = { total: limits.total, busy: busyWorkers(root) };
  const dailyCap = json(join(app.dir, "orchestrator.json"), {}).dailyCap;
  const stepping = seats.filter((seat) => seat.waiting).map((seat) => seat.ticket);
  const cap = capOf(limits, app.name, defaultCap(app.dir));
  const waiting = json(join(app.dir, "waiting.json"), {});
  const usageLimit = waiting.reason === "account limit";
  const queued = holding({
    ...base,
    cap,
    underWay: limits.total === undefined ? ticketsUnderWay(app.dir) : 0,
    disk: shortage(app.dir, { minFreeGb: minFreeGb() }),
    usageLimit,
    dailyLimit: state.days?.[new Date().toLocaleDateString("sv-SE")] >= dailyCap ? dailyCap : undefined,
  });
  const continuesAt = usageLimit && queued === USAGE_LIMIT && Date.parse(waiting.until) > Date.now() ? waiting.until : undefined;
  return (id, status, text) => {
    const stopped = status === "queued" ? (heldReason(app.dir, id, epicOf(text)) ?? yesHold(app.dir, app.repo, state.tickets, id, text)) : undefined;
    if (stopped !== undefined) return { held: stopped };
    if (status === "queued") return queued === FREE_TO_START ? {} : { held: queued, continuesAt };
    if (status === "merging" && inLine(state.tickets[id])) return { held: lineWords(id, turnOf(state)) };
    const behind = status === "building" ? state.working?.[id]?.behind : undefined;
    if (behind !== undefined) return { held: turnWait(behind) };
    return stepping.includes(id) ? { held: holding({ ...base, cap, underWay: 0 }) } : {};
  };
}

function treeOf(app, id) {
  return join(app.dir, "worktrees", id);
}

function aheadOfHead(repo, branch) {
  if (!branch) return false;
  const tip = git(repo, "rev-parse", branch);
  if (!tip) return false;
  const base = git(repo, "merge-base", "HEAD", branch);
  return base === "" || base !== tip;
}

export function entriesOf(app, known) {
  const noted = hasMoved(app.repo) ? (snapshot(app.dir)?.entries ?? []) : [];
  const ids = new Set(noted.map((entry) => entry.id));
  return [...known.filter((entry) => !ids.has(entry.id)), ...noted].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

export function closedLine(app, ref, id, hash = "%H") {
  const closed = closedAt(app.repo, ref).get(id);
  return closed && git(app.repo, "log", "-1", `--format=${hash}|%cI|%s`, closed.commit);
}

function onBase(app, id) {
  const base = json(join(app.dir, "orchestrator.json"), {}).base ?? "main";
  return verdictPaths(id).some((path) => git(app.repo, "cat-file", "-t", `${base}:${path}`) === "blob") || logAt(app.repo, base).some((entry) => entry.id === id);
}

function runningTickets(app, lines) {
  if (!runHolds(app.dir)) return [];
  const { tickets: records = {}, working = {} } = json(join(app.dir, "state.json"), {});
  const setDown = (id) => records[id]?.status === "resume" && working[id] === undefined;
  const trees = join(app.dir, "worktrees");
  const together = existsSync(trees) ? readdirSync(trees).sort((a, b) => (ticketNumber(a) ?? 0) - (ticketNumber(b) ?? 0)) : [];
  const branch = together.length > 0 ? "" : git(app.repo, "branch", "--show-current");
  const own = branch.startsWith("agent/") ? branch.slice("agent/".length) : undefined;
  const last = lines.findLast((line) => /: started/.test(line.text))?.text.match(/^([\w-]+) .*: started/)?.[1];
  const found = together.length > 0 ? together : [own ?? last].filter(Boolean);
  const finished = (id) => ["merged", "rejected"].includes(records[id]?.status) || setDown(id) || (id === own ? onBase(app, id) : isJudged(app.repo, id));
  return found.filter((id) => !finished(id));
}

export function appFolders(home) {
  if (!existsSync(home)) return [];
  return readdirSync(home, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(home, entry.name, "repo")))
    .map((entry) => {
      const repo = read(join(home, entry.name, "repo")).trim();
      return { name: entry.name, dir: join(home, entry.name), repo };
    })
    .filter((app) => existsSync(app.repo));
}

export function listApps(home) {
  return appFolders(home).map((app) => ({ ...app, title: repoTitle(app.repo, app.name) }));
}

function runDetail(app, claudeHome, run) {
  const raw = json(outputFile(app.dir, run), {});
  const session = raw.session_id ?? run.session;
  const did = activity(claudeHome, session, run.cwd ?? app.repo);
  return {
    ...run,
    session,
    model: billedOn(run, raw),
    report: typeof raw.result === "string" ? raw.result : undefined,
    activity: did && { ...did, subagents: did.subagents.map((agent) => ({ ...agent, model: helperModel(agent) })) },
  };
}

function arenaOf(app, id, runs) {
  const mine = runs.filter((run) => ["researcher", "architect", "judge"].includes(run.role));
  if (mine.every((run) => run.role === "architect")) return undefined;
  const decision = saved(app, id, "2-design/arena/decision.md");
  const lenses = [...new Set(mine.filter((run) => run.role === "researcher").map((run) => run.lens))];
  return {
    runs: mine,
    decision,
    winner: decision.match(/^WINNER: (.+?)\s*$/m)?.[1],
    record: read(join(app.repo, "docs/adr", `${id}.md`)) || git(app.repo, "show", `agent/${id}:docs/adr/${id}.md`),
    proposals: lenses.map((lens) => ({ lens, proposal: saved(app, id, `2-design/arena/${lens}.md`), critique: saved(app, id, `2-design/arena/${lens}-critique.md`) })).filter((entry) => entry.proposal),
  };
}

function reviewOf(id, source) {
  if (!source.gates && !source.verdict) return undefined;
  const list = checklist(checklistItems(), { ...source, adrPath: `docs/adr/${id}.md` });
  return { ...list, spent: spentLine(list) };
}

export function prOf(app, record, logged, subject = "") {
  if (record?.pr?.url) return record.pr;
  const named = subject.match(/^Merge pull request #(\d+)|\(#(\d+)\)$/);
  const number = record?.pr?.number ?? logged?.pr ?? (named && Number(named[1] ?? named[2]));
  if (!number) return undefined;
  const origin = git(app.repo, "config", "--get", "remote.origin.url");
  return { number, url: /github\.com[:/]/.test(origin) ? `${repoWebUrl(origin)}/pull/${number}` : undefined };
}

function mergedFacts(app, record, logged, runs) {
  return {
    log: logged,
    change: changeOf(logged.change, logged.version),
    models: [...new Set(runs.map((run) => billedOn(run, json(outputFile(app.dir, run), {}))).filter(Boolean))],
    pr: prOf(app, record, logged),
  };
}

function crewFor(app, claudeHome, id, runs, said, running, seats) {
  const tree = treeOf(app, id);
  return crewOf({ runs, said, running, seats: seats.filter((seat) => seat.ticket === id), live: running ? liveSession(claudeHome, existsSync(tree) ? tree : app.repo) : undefined });
}

function filedTickets(app, list) {
  const titles = new Map(list.map((one) => [one.id, one.title]));
  const taken = (one) => !one.merged && titles.has(one.id) && titles.get(one.id) !== titleOf(one.text, one.id);
  const found = filedRecord(app.repo).tickets.filter((one) => !titles.has(one.id) || taken(one));
  return found.map((one) => {
    const same = found.filter((other) => other.number === one.number);
    return {
      id: same[0] === one && !taken(one) ? one.id : `${one.id}.pr${one.pr}`,
      forecastId: one.id,
      number: one.number,
      title: titleOf(one.text, one.id),
      status: one.merged ? "queued" : "proposed",
      phase: 0,
      text: one.text,
      pr: { number: one.pr, url: one.url },
      twice: !one.merged && (same.length > 1 || taken(one)) ? same.filter((other) => other !== one).map((other) => other.pr) : undefined,
      cost: 0,
      attempts: 0,
      ...waitFields(),
    };
  });
}

export function tickets(app, claudeHome, nowMs = Date.now()) {
  const state = json(join(app.dir, "state.json"), { tickets: {}, days: {} });
  const runs = jsonLines(join(app.dir, "runs.jsonl"));
  const lines = logLines(app.dir);
  const files = ticketFiles(app.repo);
  const running = runningTickets(app, lines);
  const decided = Object.fromEntries(pending(app.dir).map((decision) => [decision.id, decision]));
  const logged = new Map(entriesOf(app, readLog(app.repo)).map((entry) => [entry.id, entry]));
  const ids = [...new Set([...Object.keys(files), ...Object.keys(state.tickets), ...logged.keys()])].sort((a, b) => (ticketNumber(a) ?? 0) - (ticketNumber(b) ?? 0));
  const configured = previewSettings(app) !== undefined;
  const additions = additionsByTarget(app, state.tickets);
  const seats = ticketSeats(dirname(app.dir), app.name);
  const heldBy = holdsOf(app, state, seats);
  const { inbox, views } = inboxAndWaits(app, state.tickets);
  const list = ids.map((id) => {
    const entry = state.tickets[id];
    const mine = runs.filter((run) => run.ticket === id);
    const said = mentions(lines, id);
    const status = statusOf(app, id, entry, files[id]?.place, running, nowMs);
    const text = files[id] ? read(files[id].file) : undefined;
    return {
      id,
      number: ticketNumber(id),
      title: text === undefined ? (logged.get(id)?.title ?? id) : titleOf(text, id),
      status,
      previewable: configured && (status === "review" || (status === "blocked" && aheadOfHead(app.repo, entry?.branch))),
      phase: phaseOf(app, id, status, said),
      verdict: entry?.verdict,
      reason: reasonOf(status, entry),
      ...heldBy(id, status, text),
      resumesAt: status === "paused" ? entry?.notBefore : undefined,
      heldUntil: status === "paused" ? heldUntilOf(entry, nowMs) : undefined,
      branch: entry?.branch,
      pr: entry?.pr,
      cleared: entry?.cleared,
      stuck: status === "merging" ? entry.stuck : undefined,
      attempts: Math.max(0, ...mine.map((run) => run.attempt ?? 0)),
      cost: mine.reduce((total, run) => total + (run.costUsd ?? 0), 0),
      updatedAt: status === "merged" ? (entry?.mergedAt ?? said.at(-1)?.at ?? entry?.updatedAt ?? logged.get(id)?.date) : (said.at(-1)?.at ?? entry?.updatedAt),
      decision: decided[id],
      answer: answerOf(app.dir, id),
      crew: claudeHome === undefined ? undefined : crewFor(app, claudeHome, id, mine.map((run) => runDetail(app, claudeHome, run)), said, status === "building", seats),
      ...waitFields(status === "queued" ? views.get(id) : undefined),
      additions: additions[id],
      ...(status === "merged" && logged.has(id) ? mergedFacts(app, entry, logged.get(id), mine) : {}),
    };
  });
  return [...inbox, ...list, ...filedTickets(app, list)];
}

function origin(text) {
  if (/^#\s+Live check failing/m.test(text)) return "The scheduled live check";
  if (/^#\s+Live error/m.test(text)) return "The error tracker";
  const issue = text.match(/GitHub issue #(\d+)/)?.[1];
  return issue ? `GitHub issue #${issue}` : "You";
}

function merge(app, id, branch) {
  const found = git(app.repo, "log", "-1", "--merges", "--format=%h|%cI|%s", `--grep=agent/${id}`);
  if (found) {
    const [commit, at, subject] = found.split("|");
    return { commit, at, subject };
  }
  const landed =
    verdictPaths(id).map((path) => git(app.repo, "log", "-1", "--diff-filter=AM", "--format=%h|%cI|%s", "--", path)).find(Boolean) ||
    (hasMoved(app.repo) ? closedLine(app, "HEAD", id, "%h") : git(app.repo, "log", "-1", "--format=%h|%cI|%s", `-S## ${id}: `, "--", LOG));
  if (!landed) return undefined;
  const [commit, at, subject] = landed.split("|");
  return { commit, at, subject, branch };
}

const at = (url, path) => (path ? `${url.replace(/\/$/, "")}${path}` : url);

function withPath(preview, path) {
  if (!preview?.configured || !preview.url) return { ...preview, path };
  return { ...preview, path, url: at(preview.url, path) };
}

function developmentUrlFor(app, id, path) {
  const status = developmentStatus(app.dir);
  return status?.up && ticketsBetween(app.repo, undefined, status.commit).includes(id) ? at(status.url, path) : undefined;
}

export function previewRef(app, id) {
  const summary = tickets(app).find((item) => item.id === id);
  if (summary === undefined) return undefined;
  if (summary.status === "review" || summary.status === "blocked") return summary.branch;
  if (summary.status === "merged") return merge(app, id, summary.branch)?.commit;
  return undefined;
}

function usedSkills(runs) {
  return runs.flatMap((run) => [...(run.activity?.skills ?? []), ...(run.activity?.subagents ?? []).flatMap((agent) => agent.skills ?? [])]);
}

export async function ticket(app, claudeHome, id) {
  const waiting = inboxAndWaits(app, json(join(app.dir, "state.json"), { tickets: {} }).tickets).inbox.find((item) => item.id === id);
  if (waiting) return { ...waiting, removed: notWaitingFor(waiting.text), timeline: [], phases: { Plan: { text: waiting.text, origin: "You, in mission control" } }, skills: skillsByPhase([]) };
  const summary = tickets(app).find((item) => item.id === id);
  if (summary === undefined) return undefined;
  if (summary.text !== undefined) return { ...summary, removed: notWaitingFor(summary.text), timeline: [], phases: { Plan: { text: summary.text, origin: `Pull request #${summary.pr.number}` } }, skills: skillsByPhase([]) };
  const lines = logLines(app.dir);
  const file = ticketFiles(app.repo)[id]?.file;
  const text = file ? read(file) : saved(app, id, "1-plan/ticket.md") || (ticketTextAt(app.repo, "HEAD", id) ?? read(join(app.dir, "descriptions", `${id}.md`)));
  if (summary.cleared && !summary.log) return { ...summary, removed: notWaitingFor(text), timeline: [], phases: { Plan: { text, origin: origin(text) } }, skills: skillsByPhase([]) };
  const runs = jsonLines(join(app.dir, "runs.jsonl")).filter((run) => run.ticket === id).map((run) => runDetail(app, claudeHome, run));
  const builders = runs.filter((run) => run.role === "builder");
  const full = json(join(app.dir, "state.json"), { tickets: {} }).tickets[id];
  const merged = summary.status === "merged" ? merge(app, id, summary.branch) : undefined;
  const path = full?.preview ?? previewPath(text);
  const developmentUrl = summary.status === "merged" || summary.status === "done" ? developmentUrlFor(app, id, path) : undefined;
  const preview =
    summary.status === "review" || summary.status === "blocked" || merged !== undefined
      ? withPath(await previewFor(app, id, merged ? merged.commit : summary.branch), path)
      : undefined;
  const crew = crewFor(app, claudeHome, id, runs, mentions(lines, id), summary.status === "building", ticketSeats(dirname(app.dir), app.name));
  const judged = json(join(app.dir, "checklists", `${id}.json`), undefined);
  if (summary.log) return { ...summary, judged, description: snapshot(app.dir)?.tickets[id] ?? text, crew, preview, developmentUrl, runs: runs.map(({ role, attempt, round, lens, model, effort, wallMs, costUsd }) => ({ role, attempt, round, lens, model, effort, wallMs, costUsd })) };
  const verdictText = verdictPaths(id).map((path) => read(join(app.repo, path)) || fromBranch(app, id, path)).find(Boolean) ?? "";
  const base = summary.branch ? git(app.repo, "merge-base", "HEAD", summary.branch) : "";
  const gates = saved(app, id, "4-test/gates.txt") || read(join(app.dir, "logs", `${id}-gates.txt`));
  const check = saved(app, id, "4-test/check.txt") || saved(app, id, "4-test/browser.txt") || read(join(app.dir, "logs", `${id}-check.txt`)) || read(join(app.dir, "logs", `${id}-browser.txt`));
  const arena = arenaOf(app, id, runs);
  const orchestratorConfig = json(join(app.dir, "orchestrator.json"), {});
  return {
    ...summary,
    judged,
    crew,
    removed: notWaitingFor(text),
    reason: full?.reason,
    base: orchestratorConfig.base,
    publish: publishBranch(orchestratorConfig),
    prMerge: orchestratorConfig.merge === "pr",
    needsDecision: summary.status === "review" || summary.status === "blocked",
    preview,
    developmentUrl,
    timeline: mentions(lines, id).map((line) => ({ at: line.at, text: line.text.replace(/^.*?: /, "") })),
    skills: skillsByPhase(usedSkills(runs)),
    phases: {
      Plan: { text, origin: origin(text) },
      Design: { note: saved(app, id, "2-design/design.md"), arena },
      Build: {
        note: saved(app, id, "3-build/report.md") || builders.at(-1)?.report || "",
        runs: builders,
        changed: summary.branch && base ? git(app.repo, "diff", "--stat", `${base}..${summary.branch}`).split("\n").filter(Boolean) : [],
      },
      Test: {
        gates,
        check,
        verdict: verdictText,
        checklist: reviewOf(id, { gates, check, verdict: verdictText, adr: arena?.record, decision: arena?.decision, runs }),
        runs: runs.filter((run) => run.role === "verifier"),
      },
      Deploy: { merged, branch: summary.branch, ready: summary.status === "review", mergedBy: full?.mergedBy },
      Maintain: { sensors: merged ? lines.filter((line) => /sensor|live check|live error/i.test(line.text) && line.at > merged.at).slice(-5) : [] },
    },
  };
}

function cost(runs, sinceMs) {
  const recent = runs.filter((run) => Date.now() - Date.parse(run.at) < sinceMs);
  return { runs: recent.length, usd: recent.reduce((total, run) => total + (run.costUsd ?? 0), 0) };
}

export function costPerDay(runs, days = 7, now = Date.now()) {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const buckets = [];
  for (let back = days - 1; back >= 0; back -= 1) {
    const day = new Date(midnight.getFullYear(), midnight.getMonth(), midnight.getDate() - back);
    const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    const label = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    buckets.push({ date: label, from: day.getTime(), to: next.getTime(), usd: 0, runs: 0 });
  }
  for (const run of runs) {
    const at = Date.parse(run.at);
    const bucket = buckets.find((slot) => at >= slot.from && at < slot.to);
    if (bucket === undefined) continue;
    bucket.usd += run.costUsd ?? 0;
    bucket.runs += 1;
  }
  return buckets.map((slot) => ({ date: slot.date, usd: slot.usd, runs: slot.runs }));
}

function orchestratorSteps(said) {
  return said.map((line) => ({ at: line.at, who: "orchestrator", text: short(line.text, 160) }));
}

function withNotFound(steps) {
  return [...steps, { at: new Date().toISOString(), who: "orchestrator", text: "This agent's own record was not found on this machine." }];
}

function liveMerge(app, claudeHome, id, said) {
  const base = orchestratorSteps(said);
  const tree = treeOf(app, id);
  const live = liveSession(claudeHome, existsSync(tree) ? tree : app.repo);
  const roleWord = liveRole(stageOf(said));
  const found = live ? sessionSteps(claudeHome, live.session, ROLE_WHO[roleWord] ?? roleWord) : undefined;
  const merged = found ? [...base, ...found] : withNotFound(base);
  return merged.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

export function ticketStory(app, id) {
  if (tickets(app).find((item) => item.id === id) === undefined) return undefined;
  return readTicketLog(app.dir, id, jsonLines(join(app.dir, "runs.jsonl")));
}

export function ticketLog(app, claudeHome, id, run, after) {
  if (tickets(app).find((item) => item.id === id) === undefined) return undefined;
  const said = mentions(logLines(app.dir), id);
  const base = orchestratorSteps(said);
  let steps;
  if (run) {
    const [role, attempt] = String(run).split(":");
    const found = jsonLines(join(app.dir, "runs.jsonl")).filter((item) => item.ticket === id).find((item) => item.role === role && String(item.attempt) === String(attempt));
    const sessionId = found ? json(outputFile(app.dir, found), {}).session_id : undefined;
    const runSteps = sessionId ? sessionSteps(claudeHome, sessionId, ROLE_WHO[found.role] ?? found.role) : undefined;
    steps = runSteps ? [...base, ...runSteps] : withNotFound(base);
  } else if (tickets(app, claudeHome).find((item) => item.id === id)?.status === "building") {
    steps = liveMerge(app, claudeHome, id, said);
  } else {
    steps = base;
  }
  steps = steps.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  if (after) steps = steps.filter((step) => String(step.at) > after);
  return steps.length > 200 ? steps.slice(-200) : steps;
}

function now(app, claudeHome, lines, list) {
  return runningTickets(app, lines).map((id) => {
    const said = mentions(lines, id);
    const found = list.find((item) => item.id === id);
    const tree = treeOf(app, id);
    return {
      ticket: id,
      title: found?.title ?? id,
      phase: PHASES[found?.phase ?? 1],
      since: said.findLast((line) => /started/.test(ownWords(line)))?.at,
      step: said.at(-1)?.text.replace(/^.*?: /, "") ?? "starting",
      action: liveAction(claudeHome, existsSync(tree) ? tree : app.repo),
      log: liveMerge(app, claudeHome, id, said).slice(-5),
    };
  });
}

function workLeft(app) {
  const state = json(join(app.dir, "state.json"), { tickets: {}, days: {} });
  return queue({ repo: app.repo }, { dir: app.dir, tickets: state.tickets, now: () => new Date() }).length;
}

function runState(app, lines) {
  if (runHolds(app.dir)) return { state: "building" };
  const waiting = json(join(app.dir, "waiting.json"), undefined);
  if (waiting) return { state: "waiting", reason: waiting.reason, since: waiting.since, until: waiting.until, tickets: waiting.tickets };
  const ready = workLeft(app);
  if (ready === 0) return { state: "idle" };
  const last = lines.findLast((line) => line.text.startsWith("run: "));
  return { state: "stopped", ready, endedAt: last?.at, endedReason: last?.text.slice("run: ".length) };
}

export async function overviewNow(home, claudeHome) {
  const asked = new Map(await Promise.all(listApps(home).map(async (app) => [app.dir, await askLiveOften(app.repo, app.dir)])));
  return overview(home, claudeHome, asked);
}

export function overview(home, claudeHome, asked = new Map()) {
  return listApps(home).map((app) => {
    const runs = jsonLines(join(app.dir, "runs.jsonl"));
    const lines = logLines(app.dir);
    const list = tickets(app);
    const tally = {};
    for (const item of list) tally[item.status] = (tally[item.status] ?? 0) + 1;
    return {
      name: app.name,
      title: app.title,
      repo: app.repo,
      release: releaseStatus(app.repo, app.dir, json(join(app.dir, "orchestrator.json"), {}).base ?? "main", asked.get(app.dir)),
      development: developmentStatus(app.dir),
      now: now(app, claudeHome, lines, list),
      run: runState(app, lines),
      tally,
      today: cost(runs, DAY),
      week: cost(runs, 7 * DAY),
      total: cost(runs, Infinity),
      days: costPerDay(runs),
      lastLine: lines.at(-1),
      sensors: lines.filter((line) => /sensor|intake/.test(line.text)).slice(-3),
    };
  });
}
