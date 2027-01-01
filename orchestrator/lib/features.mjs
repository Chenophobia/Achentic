import { existsSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ask } from "./agents.mjs";
import { developmentSettings } from "./development.mjs";
import { readJson, readText } from "./proc.mjs";
import { role } from "./roles.mjs";
import { askLiveOften, goodVersions, readReleases, ticketsAt, versionTags } from "./versions.mjs";
import { readLog } from "../../sensors/lib/log.mjs";
import { changeOf, filedRecord, lineValue, namedIn, oneSentence, ticketChange, ticketNumber, titleOf } from "../../sensors/lib/tickets.mjs";

const ACCEPTED = "features.md";
const DRAFT = "features-draft.md";
const UNNAMED = "no feature named";
const TICKET_ID = /^(?:[A-Z][A-Z0-9]*-\d+|\d+-[\w-]+)$/;
const STATES = { planned: "planned", building: "being built", merged: "on the test copy", live: "live" };
const HEADER = [
  "# The first list of features. While this file is named features-draft.md it is a draft, and nothing uses it.",
  "# One feature on each line: - Name (TN-1, TN-4). No ids means it was there before any ticket.",
  "# To accept a draft, correct the names, add or delete lines, then run: orchestrator.mjs features --accept --repo <checkout>",
];

const key = (name) => name.toLowerCase();
const featureName = (name) => (name && key(name) !== UNNAMED ? name : undefined);

function parseList(text = "") {
  return String(text).split("\n").flatMap((line) => {
    const said = line.match(/^\s*-\s+(.+?)\s*$/)?.[1];
    if (said === undefined) return [];
    const [, before, inside = ""] = said.match(/^(.*?)\s*\(([^()]*)\)$/) ?? [];
    const ids = inside.split(",").map((id) => id.trim());
    const listsIds = Boolean(before) && ids.every((id) => TICKET_ID.test(id));
    const name = featureName(namedIn(`Feature: ${listsIds ? before : said}`, "Feature"));
    return name ? [{ name, ids: listsIds ? ids : [] }] : [];
  });
}

function waitingTexts(repo) {
  const dir = join(repo, "tickets/ready");
  const ready = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".md") && ticketNumber(name) !== undefined) : [];
  return new Map([
    ...filedRecord(repo).tickets.map((one) => [one.id, one.text]),
    ...ready.map((name) => [name.slice(0, -3), readText(join(dir, name))]),
  ]);
}

const statesOf = (home) => readJson(join(home, "state.json"))?.tickets ?? {};

function knownTickets(repo, home) {
  const states = statesOf(home);
  const merged = readLog(repo).toReversed().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const known = new Map(merged.map((entry, mergedAs) => [entry.id, {
    mergedAs,
    id: entry.id,
    title: entry.title,
    sentence: entry.sentence,
    feature: featureName(lineValue(entry.more, "Feature")),
    removes: featureName(lineValue(entry.more, "Removes feature")),
    change: changeOf(entry.change, entry.version),
    stage: "merged",
  }]));
  const texts = waitingTexts(repo);
  const mergedHere = Object.keys(states).filter((id) => states[id].status === "merged");
  for (const id of new Set([...texts.keys(), ...mergedHere])) {
    const status = states[id]?.status;
    if (known.has(id) || status === "rejected") continue;
    const text = texts.get(id) ?? "";
    known.set(id, {
      id,
      title: titleOf(text, id),
      sentence: oneSentence(text),
      mergedAs: Infinity,
      feature: featureName(namedIn(text, "Feature")),
      removes: featureName(namedIn(text, "Removes feature")),
      change: ticketChange(text),
      stage: status === "merged" ? "merged" : status === undefined ? "planned" : "building",
    });
  }
  return [...known.values()].sort((a, b) => (ticketNumber(a.id) ?? 0) - (ticketNumber(b.id) ?? 0));
}

async function whereMerged(repo, home, tickets) {
  const records = readReleases(home);
  if (developmentSettings(home) === undefined && records.releases.length === 0) {
    return tickets.map((one) => (one.stage === "merged" ? { ...one, stage: "live" } : one));
  }
  const { commit } = await askLiveOften(repo, home);
  const live = new Set(ticketsAt(repo, commit));
  const versions = commit === undefined ? [] : goodVersions(versionTags(repo, `--merged=${commit}`), records);
  const holding = versions.map((one) => ({ version: one.version, ids: new Set(ticketsAt(repo, one.commit)) }));
  return tickets.map((one) => (one.stage === "merged" && live.has(one.id) ? { ...one, stage: "live", since: holding.findLast(({ ids }) => ids.has(one.id))?.version } : one));
}

const finished = (ticket) => ticket.stage === "merged" || ticket.stage === "live";

const versionsOf = (tickets) => tickets.flatMap((one) => one.since ?? []).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

function standing(wasThere, tickets) {
  if (wasThere) return { state: STATES.live };
  const core = tickets.filter((one) => one.change === "new");
  const live = tickets.filter((one) => one.stage === "live");
  if (core.length === 0 && live.length > 0) return { state: STATES.live, since: versionsOf(live)[0] };
  const judged = core.length > 0 ? core : tickets;
  if (judged.every((one) => one.stage === "live")) return { state: STATES.live, since: versionsOf(judged).at(-1) };
  if (judged.every(finished)) return { state: STATES.merged };
  return { state: judged.some((one) => one.stage !== "planned") ? STATES.building : STATES.planned };
}

function row(name, tickets, stands) {
  return {
    name,
    ...stands,
    finished: tickets.filter(finished).length,
    total: tickets.length,
    tickets: tickets.map(({ id, title, stage, since }) => ({ id, title, state: STATES[stage], since })),
  };
}

const same = (a, b) => a !== undefined && b !== undefined && key(a) === key(b);

function standsAt(ticket, listed) {
  const brought = same(ticket.feature, ticket.removes) ? undefined : ticket.feature;
  const own = brought ?? ticket.removes;
  const naming = listed.filter((entry) => entry.ids.includes(ticket.id) && !(brought && same(entry.name, ticket.removes))).map((entry) => entry.name);
  const owns = own !== undefined && (naming.length === 0 || listed.some((entry) => same(entry.name, own)));
  return [...new Map([...naming, ...(owns ? [own] : [])].map((name) => [key(name), name])).values()];
}

function featureRows(listed, tickets, cancelled) {
  const known = new Set([...tickets.map((one) => one.id), ...cancelled]);
  const wasThere = (entry) => entry !== undefined && (entry.ids.length === 0 || entry.ids.some((id) => !known.has(id)));
  const removals = tickets.filter((one) => one.removes && finished(one)).sort((a, b) => a.mergedAs - b.mergedAs);
  const removed = new Map(removals.map((one) => [key(one.removes), one.mergedAs]));
  const groups = new Map(listed.filter((entry) => !removed.has(key(entry.name))).map((entry) => [key(entry.name), { name: entry.name, entry, tickets: [] }]));
  const unnamed = [];
  for (const one of tickets) {
    const names = standsAt(one, listed);
    if (names.length === 0) unnamed.push(one);
    for (const name of names) {
      const of = key(name);
      if (finished(one) && one.mergedAs <= removed.get(of)) continue;
      if (!groups.has(of)) groups.set(of, { name, tickets: [] });
      groups.get(of).tickets.push(one);
    }
  }
  const rows = [...groups.values()]
    .filter((group) => group.tickets.length > 0 || wasThere(group.entry))
    .map((group) => {
      const judged = group.tickets.filter((one) => finished(one) || !same(one.removes, group.name));
      return row(group.name, group.tickets, standing(wasThere(group.entry), judged));
    });
  return unnamed.length > 0 ? [...rows, row(UNNAMED, unnamed)] : rows;
}

export async function featureBoard(repo, home) {
  const draft = join(home, DRAFT);
  const tickets = await whereMerged(repo, home, knownTickets(repo, home));
  const cancelled = Object.entries(statesOf(home)).filter(([, entry]) => entry.status === "rejected").map(([id]) => id);
  return { draft: existsSync(draft) ? draft : null, features: featureRows(parseList(readText(join(home, ACCEPTED))), tickets, cancelled) };
}

export function boardLines({ draft, features }) {
  const lines = features.map(({ name, state, since, finished: done, total, tickets }) => {
    const parts = [since ? `${state} since ${since}` : state, total > 0 && `${done} of ${total} finished`, tickets.map((one) => one.id).join(", ")];
    return `${name}: ${parts.filter(Boolean).join(" · ")}`;
  });
  if (lines.length === 0) lines.push("No features yet. Write the first list with: orchestrator.mjs features --draft --repo <checkout>");
  if (draft) lines.push(`A draft waits in ${draft}. Correct it, then run: orchestrator.mjs features --accept --repo <checkout>`);
  return lines;
}

function refuseToReplace(file) {
  if (existsSync(file)) throw new Error(`${file} already exists. Correct it by hand, or move or delete it to write a new one.`);
}

export async function draftList(config) {
  const draft = join(config.home, DRAFT);
  refuseToReplace(draft);
  refuseToReplace(join(config.home, ACCEPTED));
  const agent = role("feature-lister");
  const tickets = knownTickets(config.repo, config.home).map((one) => `${one.id}: ${one.title}. ${one.sentence ?? ""}`);
  const result = await ask(config, {
    agent: "feature lister",
    prompt: `${agent.body}\n\n## Old and waiting tickets\n\n${tickets.join("\n") || "none"}`,
    model: agent.model,
    effort: agent.effort,
    mode: "default",
    tools: agent.tools,
    maxUsd: agent.maxUsd,
    timeoutMs: agent.minutes * 60_000,
  });
  if (!result.ok) throw new Error(`No draft was written: the feature lister failed (${result.error || "no answer"}).`);
  const listed = parseList(result.text);
  if (listed.length === 0) throw new Error("No draft was written: the feature lister's answer holds no feature lines.");
  const lines = listed.map(({ name, ids }) => `- ${name}${ids.length > 0 ? ` (${ids.join(", ")})` : ""}`);
  writeFileSync(draft, `${[...HEADER, "", ...lines].join("\n")}\n`, { flag: "wx" });
  return draft;
}

export function acceptList(home) {
  const draft = join(home, DRAFT);
  if (parseList(readText(draft)).length === 0) throw new Error(`There is no draft with features to accept in ${draft}. Write one with features --draft.`);
  const accepted = join(home, ACCEPTED);
  refuseToReplace(accepted);
  renameSync(draft, accepted);
  return accepted;
}
