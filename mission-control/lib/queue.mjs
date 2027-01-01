import { basename, join } from "node:path";
import { gitKept } from "../../orchestrator/lib/kept.mjs";
import { candidates, heldReason, inOrder, readOrder } from "../../orchestrator/lib/order.mjs";
import { readJson } from "../../orchestrator/lib/proc.mjs";
import { FREE_TO_START, USAGE_LIMIT } from "../../orchestrator/lib/workers.mjs";
import { git, listApps, tickets } from "./data.mjs";

function filedTimes(repo) {
  return gitKept(repo, "filed", () => {
    const times = new Map();
    let at;
    for (const line of git(repo, "log", "--diff-filter=A", "--format=%ct", "--name-only", "--", "tickets/ready").split("\n")) {
      if (/^\d+$/.test(line)) at = Number(line);
      else if (line !== "") times.set(basename(line, ".md"), at);
    }
    return times;
  });
}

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
  const building = [];
  const waiting = [];
  const titles = new Map();
  for (const app of apps) {
    const states = readJson(join(app.dir, "state.json"))?.tickets ?? {};
    const away = readJson(join(app.dir, "waiting.json"))?.reason === "notes folder";
    const open = new Map(candidates(app.repo, app.name, states).map((one) => [one.id, one]));
    const filed = filedTimes(app.repo);
    const list = tickets(app, claudeHome);
    titles.set(app.name, new Map(list.map((one) => [one.id, one.title])));
    for (const ticket of list) {
      const item = { project: app.name, projectTitle: app.title, id: ticket.id, title: ticket.title };
      const undecided = ticket.decision === undefined;
      if (ticket.status === "proposed") yes.push({ ...item, why: "Waits for your yes" });
      else if (ticket.status === "review" && undecided) yes.push({ ...item, why: "Ready to merge, waits for your yes" });
      else if (ticket.status === "blocked" && undecided) yes.push({ ...item, why: `Stuck: ${ticket.reason ?? "no reason was saved"}` });
      else if (ticket.status === "building") building.push({ ...item, agents: working(ticket.crew), why: ticket.held });
      else if (["merging", "review", "blocked"].includes(ticket.status)) building.push({ ...item, agents: [], why: "Your yes or its pull request is being carried out" });
      else if (open.has(ticket.id) && ["queued", "paused"].includes(ticket.status)) {
        const one = open.get(ticket.id);
        const notesAway = away && !one.breaking && states[ticket.id] === undefined;
        waiting.push({ ...one, notesAway, filedAt: filed.get(ticket.id) ?? Number.MAX_SAFE_INTEGER, app, item, ticket });
      }
    }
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
  return { yes, building, next, paused, projects };
}
