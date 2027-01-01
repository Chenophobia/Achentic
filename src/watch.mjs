import { answers } from "./copies.mjs";
import { collectNumbers } from "./numbers.mjs";

const TIMES_DOWN = 3;

export function createWatch({ hub, alerts, env = process.env, fetcher = fetch, answer = answers, log = () => {} }) {
  const missed = new Map();
  const down = new Set();
  const say = (project, message) => alerts.send(project, message).catch((error) => log(error.message));

  async function live() {
    for (const id of Object.keys(hub.store.projects.value)) {
      const project = hub.project(id);
      if (!project.live?.url) continue;
      if (await answer(project.live.url, 10_000)) {
        if (down.delete(id)) await say(project, { title: `Back up: ${project.name}`, text: "Answering again.", colour: "green", links: { "Open the app": project.live.url } });
        missed.delete(id);
        continue;
      }
      missed.set(id, (missed.get(id) ?? 0) + 1);
      if (missed.get(id) !== TIMES_DOWN) continue;
      down.add(id);
      await say(project, { title: `Down: ${project.name}`, text: `${project.live.url} does not answer.`, colour: "red" });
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

  return { live, errors, down, numbers: collectNumbers({ hub, env, fetcher }) };
}
