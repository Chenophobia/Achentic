export const STAGES = ["Queued", "Building", "Checking", "Merged", "Live"];

function stage(one) {
  if (one.status === "merged") return one.version ? 4 : 3;
  if (one.status === "github") return 2;
  if (one.status === "working") return (one.now ? one.now.phase === "Checking" : (one.job || one.pull) && !one.feedback && !one.repairing) ? 2 : 1;
  if (one.status === "stopped") {
    const failedAtGithub = one.steps?.some(({ who, bad, at }) => who === "GitHub" && bad && at >= (one.since ?? 0));
    if (one.now?.phase === "Checking" || failedAtGithub || (one.pull && !one.repairing)) return 2;
    if (one.since || one.now) return 1;
  }
  return 0;
}

export const needsYou = (one) => ["idea", "stopped"].includes(one.status) && !one.job;

export function ticketTldr(one) {
  const words = one.status === "merged" ? one.builtTldr ?? one.tldr : one.tldr;
  if (one.held && words) return "This change was taken back. It stays out until you decide to release it again.";
  return (one.status !== "dropped" && one.problem) || words;
}

export const minutes = (ms) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : `${Math.floor(ms / 3_600_000)} h ${Math.round((ms % 3_600_000) / 60_000)} min`);

export function workClock(one) {
  const active = one.status === "working" || one.status === "github";
  const since = one.since ?? one.now?.since ?? one.waiting;
  const worked = one.workedMs ?? (one.status === "merged" && since && one.mergedAt
    ? Math.max(0, one.mergedAt - since)
    : active && since ? 0 : (one.steps ?? []).reduce((sum, step) => sum + (step.ms ?? 0), 0));
  return {
    worked,
    since: active ? since : undefined,
    step: active ? (one.status === "github" ? one.waiting : one.now?.since) ?? since : undefined,
    ...(one.status === "github" && one.clockPausedAt !== undefined && { pausedAt: one.clockPausedAt }),
  };
}

function look(one, at) {
  if (one.status === "github") return ["Testing at GitHub", "violet"];
  if (one.status === "working") return at === 2 ? ["Checking", "violet"] : [one.now?.phase ?? "Building", "blue"];
  if (one.status === "merged") return one.version ? [`Live in ${one.version}`, "green"] : [one.held ? "Taken back" : "Merged", one.held ? "amber" : "green"];
  return { idea: ["Waits for your yes", "amber"], queued: ["Queued", ""], stopped: ["Stuck", "red"], dropped: ["Dropped", ""] }[one.status];
}

export function atGithub({ tested }) {
  if (!tested?.total) return "";
  if (tested.state === "green") return "GitHub: all tests passed";
  return tested.state === "red" ? "GitHub: a test failed" : `GitHub: ${tested.done} of ${tested.total} tests`;
}

export function live(one, state) {
  if (one.status === "github") return { what: one.tested?.state === "green" ? "Goes in now" : "Waits for the tests at GitHub", more: [atGithub(one)] };
  if (one.status !== "working") return undefined;
  const computer = state.computers.find(({ id }) => id === one.machine);
  const quiet = one.now?.quiet > 150_000 && `no sign of life for ${minutes(one.now.quiet)}`;
  const who = stage(one) === 2 ? "Checker" : ["Preparing", "Quick checks"].includes(one.now?.phase) ? "Achentic" : "Builder";
  const time = one.now?.since && minutes(Math.max(0, state.now - one.now.since));
  return { what: one.note ?? one.now?.phase ?? STAGES[stage(one)], more: [[who, computer?.name ?? one.machine].filter(Boolean).join(" · "), time && `for ${time}`, quiet, one.pull && atGithub(one)], detail: one.now?.detail };
}

export function board(state, project) {
  const list = state.requests.filter((one) => !project || one.project === project);
  const open = list.filter((one) => ["working", "github"].includes(one.status));
  const byId = new Map(state.requests.map((one) => [one.id, one]));
  const queue = state.queue.map((id) => byId.get(id)).filter((one) => one && (!project || one.project === project));
  for (const one of list.filter(needsYou)) {
    const later = queue.findIndex((other) => other.created > one.created);
    queue.splice(later === -1 ? queue.length : later, 0, one);
  }
  return {
    Queue: queue,
    Building: open.filter((one) => stage(one) === 1),
    Checking: open.filter((one) => stage(one) === 2),
    Merged: list.filter((one) => stage(one) >= 3 && !one.job).sort((a, b) => b.mergedAt - a.mergedAt),
    Dropped: list.filter((one) => one.status === "dropped" && !one.job).sort((a, b) => b.created - a.created),
  };
}

function current(one, state, words) {
  if (needsYou(one)) return "Waits for you";
  if (["queued", "working", "github"].includes(one.status)) {
    if (one.status === "queued") {
      const waits = (one.after ?? []).map((id) => state.requests.find((other) => other.id === id))
        .filter((other) => other && !["merged", "dropped"].includes(other.status));
      if (waits.length > 0) return `Waits for ${waits.map(({ id, title }) => `${id}: ${title}`).join(" · ")}`;
      const ais = state.projects?.find(({ id }) => id === one.project)?.ais ?? [];
      const computers = state.computers.filter(({ id }) => !one.machine || id === one.machine);
      const chatgpt = ais.length === 1 && ais[0] === "codex" || Boolean(one.machine && computers[0]?.ai === "codex");
      if (chatgpt && !computers.some(({ on, ai }) => on && ai === "codex")) return "Waits for a computer with ChatGPT";
      return "Waits for a free worker";
    }
    return live(one, state).what;
  }
  return one.status === "merged" && !one.held && !one.version ? "Waits for the release" : words;
}

export function ticketState(one, state) {
  const at = stage(one);
  const paused = ["queued", "working", "github"].includes(one.status) && (one.paused || state.settings.paused || state.settings.pausedProjects.includes(one.project)
    || (one.status === "queued" && state.projects?.find(({ id }) => id === one.project)?.workers === 0));
  const [words, colour] = paused ? ["Paused", "amber"] : look(one, at);
  return { at, words, colour, what: paused ? words : current(one, state, words) };
}
