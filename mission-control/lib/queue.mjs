import { join } from "node:path";
import { candidates, heldReason, inOrder, readOrder } from "../../orchestrator/lib/order.mjs";
import { readJson, readText } from "../../orchestrator/lib/proc.mjs";
import { FREE_TO_START, USAGE_LIMIT } from "../../orchestrator/lib/workers.mjs";
import { answersOf, epicsOf, openQuestionOf, ownerBrief, waitsForYes } from "../../orchestrator/lib/yes.mjs";
import { listApps, tickets } from "./data.mjs";

function startOrder(list, up) {
  const left = inOrder(list, up);
  const ahead = new Set(left.map((one) => one.key));
  const done = [];
  const free = (one) => one.needs.every((need) => !ahead.has(`${one.app.name}/${need}`));
  while (left.length > 0) {
    const [next] = left.splice(Math.max(left.findIndex(free), 0), 1);
    ahead.delete(next.key);
    done.push(next);
  }
  return done;
}

const BECAUSE = {
  disagreement: "the foreman and the checker disagree, so you pick",
  rule: "it changes your rules",
  massive: "it is a massive request",
  "not-asked": "you did not ask for it",
};

const talk = (app, subject) => ({ subject, answers: answersOf(app.dir, subject), asking: openQuestionOf(app.dir, subject)?.question });

function epicEntry(app, epic, known) {
  const inside = epic.tickets.map((id) => ({ id, title: known.get(id)?.title ?? id, status: known.get(id)?.status ?? "missing" }));
  const progress = `${epic.done} of ${epic.total} done`;
  return { project: app.name, projectTitle: app.title, id: epic.id, epic: true, title: epic.title, brief: epic.brief, done: epic.done, total: epic.total, progress, finished: epic.done === epic.total, tickets: inside };
}

const working = (crew = []) => crew.filter((member) => member.state === "working" && (member.lead || member.auto)).map(({ name, model }) => ({ name, model }));

function whyWaits({ app, id, epic, needs, ticket, notesAway }, titles) {
  const held = heldReason(app.dir, id, epic);
  if (held !== undefined) return held;
  if (notesAway) return "Waiting for the notes folder";
  if (ticket.neverStarts !== undefined) return ticket.neverStarts;
  if (needs.length > 0) return `Waits for ${needs.map((need) => `${titles.has(need) ? `"${titles.get(need)}" ` : ""}(${need})`).join(" and ")}`;
  if (ticket.status === "paused") return USAGE_LIMIT;
  return ticket.held ?? FREE_TO_START;
}

export function queueBoard(home, claudeHome) {
  const { up, paused } = readOrder(home);
  const apps = listApps(home);
  const yes = [];
  const asks = new Map();
  const epics = [];
  const building = [];
  const waiting = [];
  const titles = new Map();
  for (const app of apps) {
    const states = readJson(join(app.dir, "state.json"))?.tickets ?? {};
    const away = readJson(join(app.dir, "waiting.json"))?.reason === "notes folder";
    const open = new Map(candidates(app.repo, app.name, states).map((one) => [one.id, one]));
    const list = tickets(app, claudeHome);
    titles.set(app.name, new Map(list.map((one) => [one.id, one.title])));
    const known = new Map(list.map((one) => [one.id, one]));
    const found = new Map(epicsOf(app.repo, states).filter((epic) => epic.total > 0).map((epic) => [epic.id, epic]));
    const textOf = (id) => readText(join(app.repo, "tickets/ready", `${id}.md`)) ?? "";
    const ask = (key, entry, open) => asks.set(`${app.name}/${key}`, { ...entry, why: `Waits for your yes: ${open.map(({ why }) => BECAUSE[why]).join(", and ")}`, ask: open[0].why, slots: open.map(({ subject }) => subject), ...talk(app, key) });
    const waitForYes = (item, open, text) => {
      if (open.some((one) => one.answer?.answer === "no")) return;
      const shared = open.find((one) => one.subject.startsWith("epic-"));
      const own = open.filter((one) => one !== shared);
      if (shared) ask(shared.subject, epicEntry(app, found.get(shared.subject.slice(5)), known), [shared]);
      if (own.length > 0) ask(item.id, { ...item, brief: ownerBrief(text), views: own[0].views }, own);
    };
    for (const ticket of list) {
      const item = { project: app.name, projectTitle: app.title, id: ticket.id, title: ticket.title };
      const undecided = ticket.decision === undefined;
      const waitsOnYou = (kind, why) => {
        const slot = `${kind}-${ticket.id}-${Date.parse(states[ticket.id]?.updatedAt) || 0}-${Date.parse(ticket.answer?.at) || 0}`;
        yes.push({ ...item, why, ask: kind, slots: [slot], brief: ownerBrief(textOf(ticket.id)), ...talk(app, slot) });
      };
      if (ticket.status === "proposed") yes.push({ ...item, why: "Waits for your yes" });
      else if (ticket.status === "review" && undecided) waitsOnYou("merge", "Ready to merge, waits for your yes");
      else if (ticket.status === "blocked" && undecided) waitsOnYou("stuck", `Stuck: ${ticket.reason ?? "no reason was saved"}`);
      else if (ticket.status === "building") building.push({ ...item, agents: working(ticket.crew), why: ticket.held });
      else if (["merging", "review", "blocked"].includes(ticket.status)) building.push({ ...item, agents: [], why: "Your yes or its pull request is being carried out" });
      else if (open.has(ticket.id) && ["queued", "paused"].includes(ticket.status)) {
        const one = open.get(ticket.id);
        const notesAway = away && !one.breaking && states[ticket.id] === undefined;
        const wait = states[ticket.id] === undefined ? waitsForYes(app.dir, app.repo, ticket.id, one.text) : undefined;
        if (wait) waitForYes(item, wait, one.text);
        else waiting.push({ ...one, notesAway, app, item, ticket });
      }
    }
    epics.push(...[...found.values()].filter((epic) => !asks.has(`${app.name}/epic-${epic.id}`)).map((epic) => epicEntry(app, epic, known)));
  }
  const next = startOrder(waiting, up).map((one) => ({
    ...one.item,
    why: whyWaits(one, titles.get(one.app.name)),
    needs: one.needs,
    breaking: one.breaking,
    movedUp: up.includes(one.key),
    epic: one.epic,
  }));
  const projects = apps.map(({ name, title }) => ({ name, title, paused: paused.includes("all") || paused.includes(name) }));
  return { yes: [...asks.values(), ...yes], building, next, epics, paused, projects };
}
