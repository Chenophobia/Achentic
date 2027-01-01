import { modelWords } from "../../orchestrator/lib/models.mjs";

const RECENT_MS = 60_000;
const ORDER = { working: 0, next: 1, left: 2 };
const NOTES = /(^|\/)docs\/work\//;
const FILES = [
  ["qa", /(^|\/)(tests?|e2e|verify|__tests__)\/|\.(test|spec)\.[a-z]+$/],
  ["frontend", /(^|\/)(client|components|pages|ui|public|styles|views)\/|\.(tsx|jsx|css|scss|html|svelte|vue)$/],
  ["backend", /(^|\/)(server|api|db|drizzle|migrations|routes)\/|\.sql$/],
];
const WORDS = [
  ["research", /\b(research\w*|investigat\w*|explor\w*|find|search\w*|look|read|survey|understand|trace|map)\b/i],
  ["design", /\b(design\w*|architect\w*|plan\w*|statechart|prototyp\w*|arena)\b/i],
  ["qa", /\b(tests?|testing|tester|verif\w*|qa|review\w*|check\w*|interrogate|audit\w*)\b/i],
  ["frontend", /\b(front.?end|ui|ux|component\w*|css|styl\w*|page|client|react|layout)\b/i],
  ["backend", /\b(back.?end|server|api|database|db|endpoint\w*|migration\w*|schema|sql)\b/i],
];
const LIVE_ROLES = { builder: "builder", verifier: "verifier", docs: "docs-writer" };
const STEPS = [
  { key: "gates", name: "Gates", after: /^branch checks passed/, ran: / · gates (passed|failed|stopped)/ },
  { key: "check", name: "Check", after: /^gates passed/, ran: / · check (passed|failed|stopped)/ },
];

function byFiles(files) {
  const real = (files ?? []).filter((file) => !NOTES.test(file));
  if (real.length === 0) return undefined;
  const totals = {};
  for (const file of real) {
    const role = FILES.find(([, pattern]) => pattern.test(file))?.[0];
    if (role) totals[role] = (totals[role] ?? 0) + 1;
  }
  const [role, count] = Object.entries(totals).sort((a, b) => b[1] - a[1])[0] ?? [];
  return count / real.length >= 0.6 ? role : undefined;
}

function byWords(text) {
  const plain = String(text ?? "").replace(/[-_]/g, " ");
  return WORDS.find(([, pattern]) => pattern.test(plain))?.[0];
}

export function helperRole(agent) {
  if (agent.kind === "Explore") return "research";
  if (agent.kind === "Plan") return "design";
  return byWords(agent.kind) ?? byFiles(agent.files) ?? byWords(agent.description) ?? "dev";
}

export function leadRole(role, activity) {
  if (role === "researcher") return "research";
  if (role === "architect" || role === "judge") return "design";
  if (role === "docs-writer") return "docs";
  return role === "verifier" ? "review" : (byFiles(activity?.files) ?? "dev");
}

export function liveRole(stage) {
  return LIVE_ROLES[stage] ?? "builder";
}

export function stageOf(said) {
  const since = said.slice(said.findLastIndex((line) => /: started/.test(line.text)) + 1);
  const last = since.findLast((line) => line.text.includes(" · ") && !line.text.endsWith(" · security checks passed"))?.text.split(" · ").at(-1) ?? "";
  if (/^(deciding|research|critique|judging)\b/.test(last)) return "arena";
  if (/^documenting\b/.test(last)) return "docs";
  if (/^(check passed|verifier paused|the judge could not judge it)/.test(last)) return "verifier";
  if (/^(verdict PASS|documentation (passed|dropped))/.test(last)) return "landing";
  return STEPS.find((step) => step.after.test(last))?.key ?? "builder";
}

function fresh(iso, now) {
  return iso !== undefined && now - Date.parse(iso) < RECENT_MS;
}

export function helperModel(agent) {
  return modelWords(agent.models?.slice(0, 1)) ?? agent.askedModel;
}

function helpers(session, busy, now) {
  return (session.activity?.subagents ?? []).map((agent, index) => {
    const working = busy && (agent.done === false || (agent.done === undefined && fresh(agent.endedAt ?? agent.startedAt, now)));
    return {
      key: `${session.id}:${index}`,
      role: helperRole(agent),
      name: agent.description || agent.kind,
      kind: agent.kind,
      lead: false,
      state: working ? "working" : "left",
      task: working && agent.last ? `${agent.last.tool} ${agent.last.text}`.trim() : undefined,
      model: helperModel(agent),
      startedAt: agent.startedAt,
      endedAt: working ? undefined : agent.endedAt,
    };
  });
}

function sessionsOf(runs, live, stage) {
  const found = new Map();
  for (const run of runs) {
    const id = run.session ?? `${run.role}-${run.attempt}`;
    found.set(id, { id, role: run.role, lens: run.lens, model: run.model, activity: run.activity ?? found.get(id)?.activity, busy: false });
  }
  const role = LIVE_ROLES[stage];
  if (role === undefined) return [...found.values()];
  const known = live ? found.get(live.session) : undefined;
  const model = modelWords(live?.activity?.models?.slice(-1)) ?? known?.model;
  if (known?.role === role) return [...found.values()].map((session) => (session === known ? { ...session, model, activity: live.activity, busy: true } : session));
  if (live && known === undefined) return [...found.values(), { id: live.session, role, model, activity: live.activity, busy: true }];
  return [...found.values(), { id: `live-${stage}`, role, busy: true }];
}

const title = (key) => `${key.charAt(0).toUpperCase()}${key.slice(1).replace(/-/g, " ")}`;

function leadName(session) {
  if (session.role === "researcher") return `${title(session.lens ?? "arena")} researcher`;
  if (session.role === "architect") return "Architect";
  if (session.role === "judge") return "Arena judge";
  if (session.role === "docs-writer") return "Documentation writer";
  return session.role === "verifier" ? "Verifier" : "Builder";
}

const lensKey = (name) => name?.toLowerCase().replace(/ /g, "-");

function seatState(session, seats) {
  if (session.role === "researcher" && !seats.some((seat) => seat.lens)) return session;
  const mine = seats.filter((seat) => lensKey(seat.lens) === (session.role === "researcher" ? session.lens : undefined));
  const busy = mine.some((seat) => !seat.waiting);
  return { ...session, busy, next: !busy && mine.length > 0 };
}

function inArena(said, found) {
  const asked = /(?:arena|architect) · (deciding|research|critique|judging)\b:? ?(.*)$/;
  const line = said.findLast((entry) => asked.test(entry.text));
  const [, step, listed = ""] = line?.text.match(asked) ?? [];
  const working = step === "deciding" || step === "judging" ? [{ role: "architect" }] : listed.split(", ").filter(Boolean).map((name) => ({ role: "researcher", lens: lensKey(name) }));
  const busy = working.map((one) => ({ ...found.find((session) => session.role === one.role && session.lens === one.lens), ...one, id: `live-${one.role}-${one.lens ?? ""}`, busy: true, activity: { startedAt: line?.at } }));
  return [...found.filter((session) => !busy.some((one) => one.role === session.role && one.lens === session.lens)), ...busy];
}

function lead(session) {
  const last = session.activity?.last;
  return {
    key: `lead:${session.id}`,
    role: leadRole(session.role, session.activity),
    name: leadName(session),
    kind: session.role,
    lead: true,
    state: session.busy ? "working" : session.next ? "next" : "left",
    task: session.busy && last ? `${last.tool} ${last.text}`.trim() : undefined,
    model: session.model,
    startedAt: session.activity?.startedAt,
    endedAt: session.busy || session.next ? undefined : session.activity?.endedAt,
  };
}

function checks(said, stage) {
  return STEPS.filter((step) => stage === step.key || said.some((line) => step.ran.test(line.text))).map((step) => ({
    key: `check:${step.key}`,
    role: "qa",
    name: step.name,
    kind: "automatic check",
    lead: false,
    auto: true,
    state: stage === step.key ? "working" : "left",
    startedAt: said.findLast((line) => step.ran.test(line.text))?.at,
  }));
}

export function crewOf({ runs = [], said = [], running = false, live, seats = [], now = Date.now() }) {
  const logged = running ? stageOf(said) : undefined;
  const stage = seats.length > 0 && STEPS.some((step) => step.key === logged) ? "verifier" : logged;
  const found = sessionsOf(runs, running ? live : undefined, stage);
  const sessions = stage === "arena" ? inArena(said, found) : found;
  const held = seats.length > 0 ? sessions.map((session) => (session.busy ? seatState(session, seats) : session)) : sessions;
  const members = held.flatMap((session) => [lead(session), ...helpers(session, session.busy, now)]);
  return [...members, ...checks(said, stage)].sort((a, b) => ORDER[a.state] - ORDER[b.state]);
}
