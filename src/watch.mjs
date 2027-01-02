import { answers } from "./copies.mjs";
import { createHostWatch } from "./host-watch.mjs";
import { collectNumbers } from "./numbers.mjs";

const TIMES_DOWN = 3;

export function createWatch({ home, hub, releases, alerts, env = process.env, fetcher = fetch, answer = answers, log = () => {}, ownNumbers }) {
  const missed = new Map();
  const state = hub.store.watch ?? { value: {}, save: () => {} };
  const active = (state.value.active ??= {});
  const down = new Set(Object.keys(active).filter((key) => key.startsWith("app:")).map((key) => key.slice(4)));

  async function notice(key, problem, project, message) {
    if (Boolean(active[key]) === problem) return;
    try {
      if (message && (await alerts.send(project, message)) === false && problem) return;
      if (problem) active[key] = true;
      else delete active[key];
      state.save();
    } catch (error) {
      log(error.message);
    }
  }

  const host = home && createHostWatch({ home, state, active, notice });

  async function app(project, blocked) {
    const { id, live } = project;
    if (!live?.url) return;
    const version = live.commit && releases?.liveOf(id);
    const skip = () => blocked.has(id) || releases?.busy.has(id) || (live.commit && (!version || releases?.liveOf(id) !== version));
    if (skip()) return missed.delete(id);
    const headers = id === ownNumbers?.id ? { "x-achentic-refresh": "1" } : undefined;
    const [http, running] = await Promise.all([answer(live.url, 10_000, headers), version ? releases.runs(project, true) : true]);
    if (skip()) return missed.delete(id);

    const key = `app:${id}`;
    if (http && running) {
      missed.delete(id);
      down.delete(id);
      await notice(key, false, project, { title: `Back up: ${project.name}`, text: "Answering again.", colour: "green", links: { "Open the app": live.url } });
      return;
    }
    const before = missed.get(id);
    const counts = {
      version,
      http: http ? 0 : (before?.http ?? 0) + 1,
      running: running ? 0 : (before?.version === version ? before.running : 0) + 1,
    };
    missed.set(id, counts);
    if (counts.http >= TIMES_DOWN || counts.running >= TIMES_DOWN) {
      down.add(id);
      await notice(key, true, project, { title: `Down: ${project.name}`, text: counts.http >= TIMES_DOWN ? `${live.url} does not answer.` : "The live app does not report a running version.", colour: "red" });
    }
  }

  async function live() {
    const projects = Object.keys(hub.store.projects.value).map((id) => hub.project(id));
    const { blocked = new Set(), report } = (await host?.checkDocker(projects)) ?? {};
    const results = await Promise.allSettled([
      report?.(),
      ...projects.map((project) => app(project, blocked)),
    ]);
    for (const result of results) {
      if (result.status === "rejected") {
        log(result.reason.message);
      }
    }
  }

  async function errors() {
    const { ACHENTIC_GLITCHTIP_TOKEN: token, ACHENTIC_GLITCHTIP_URL: url = "http://127.0.0.1:8000" } = env;
    for (const id of token ? Object.keys(hub.store.projects.value) : []) {
      const { glitchtip } = hub.project(id);
      if (!glitchtip) continue;
      const response = await fetcher(new URL(`/api/0/projects/${glitchtip}/issues/?query=is:unresolved`, url), { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error(`GlitchTip answered ${response.status}`);
      for (const issue of await response.json()) {
        const text = `The live app reported an error ${issue.count} times: ${issue.title}\nWhere: ${issue.culprit ?? "unknown"}\nLast seen: ${issue.lastSeen}\n\nFind the cause and repair it.`;
        hub.add({ project: id, by: "error", idea: true, kind: "fixed", title: `Error in the live app: ${issue.title}`.slice(0, 80), text, source: `glitchtip-${issue.id}` });
      }
    }
  }

  return { live, errors, down, disk: host?.disk, numbers: collectNumbers({ hub, env, fetcher, log, ownNumbers }) };
}
