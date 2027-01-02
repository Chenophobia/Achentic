import { DEFAULTS, textOf } from "./agents.mjs";

function provider({ ai, model = "" }) {
  if (Object.hasOwn(DEFAULTS, ai)) return ai;
  if (/^claude/i.test(model)) return "claude";
  if (/^(gpt|codex|o[134](?:-|$))/i.test(model)) return "codex";
  if (/^grok/i.test(model)) return "grok";
  return "unknown";
}

function totals(tickets, since, now) {
  const times = [];
  const usage = {};
  for (const one of tickets) {
    if (!one.job && one.status === "merged" && one.mergedAt >= since && one.mergedAt <= now) times.push(one.mergedAt - one.created);
    for (const step of one.steps ?? []) {
      if (step.at < since || step.at > now || (!Number.isFinite(step.cost) && !Number.isFinite(step.tokens))) continue;
      const ai = provider(step);
      const total = (usage[ai] ??= {});
      for (const what of ["cost", "tokens"]) {
        if (Number.isFinite(step[what])) total[what] = (total[what] ?? 0) + step[what];
      }
    }
  }
  times.sort((a, b) => a - b);
  const middle = Math.floor(times.length / 2);
  const typical = times.length ? (times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2 : undefined;
  return { finished: times.length, typical, usage };
}

export function settingsDetails(tickets, projects, now) {
  const at = new Date(now);
  const date = (day) => new Date(at.getFullYear(), at.getMonth(), day).getTime();
  const periods = [["Today", date(at.getDate())], ["7 days", date(at.getDate() - 6)], ["This month", date(1)], ["All time", -Infinity]];
  const groups = Map.groupBy(tickets, (one) => one.project);
  return {
    figures: periods.map(([name, since]) => ({
      name, total: totals(tickets, since, now),
      projects: Object.fromEntries(projects.map(({ id }) => [id, totals(groups.get(id) ?? [], since, now)])),
    })),
    agents: Object.fromEntries(Object.entries(DEFAULTS).map(([ai, { builder, checker, effort }]) => [ai, { builder, checker, effort }])),
    instructions: Object.fromEntries(["builder", "checker", "rules"].map((name) => [name, textOf(name)])),
    recent: tickets.flatMap(({ id, project, title, steps = [] }) => steps.map(({ what, who, at }) => ({ id, project, title, what, who, at })))
      .sort((a, b) => b.at - a.at).slice(0, 20),
  };
}
