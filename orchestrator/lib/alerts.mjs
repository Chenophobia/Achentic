import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { VERDICT_FILE, defaultBranchOf, gh, ghFileAt, quietGit } from "./gh.mjs";
import { repoTitle, run } from "./proc.mjs";
import { isJudged, ticketNumber } from "../../sensors/lib/tickets.mjs";
import {
  biggestLevel,
  bumpSemver,
  compareCommits,
  compareSemver,
  createRelease,
  formatSemver,
  highestSemver,
  listReleases,
  loadLiveConfig,
  repoWebUrl,
  runningCommit,
  typeLabel,
  versionLevelOf,
} from "./versions.mjs";

const GH_INTERVAL_MS = 5 * 60_000;
const FIELD_LIMIT = 300;
const TITLE_LIMIT = 256;
const SHORT_LIMIT = 40;
const SENTENCE_LIMIT = 200;
const RED = 15026253;
const GREEN = 3187820;
const BLUE = 37119;
const HELPERS = fileURLToPath(new URL("../helpers.mjs", import.meta.url));
const BUILT = ["review", "merging", "merged", "rejected", "blocked"];
const ZWSP = String.fromCharCode(0x200b);

function sha1(text) {
  return createHash("sha1").update(String(text)).digest("hex");
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

function loadSeen(file) {
  const seen = readJson(file) ?? {};
  seen.blockedPending ??= {};
  seen.blockedPosted ??= {};
  seen.merged ??= {};
  seen.uptime ??= {};
  seen.alertFiles ??= {};
  seen.versions ??= {};
  return seen;
}

function saveSeen(file, seen) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(seen, null, 2)}\n`);
}

function listApps(home) {
  if (!existsSync(home)) return [];
  return readdirSync(home, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(home, entry.name, "repo")))
    .map((entry) => {
      const dir = join(home, entry.name);
      return { name: entry.name, dir, repo: readFileSync(join(dir, "repo"), "utf8").trim() };
    })
    .filter((app) => existsSync(app.repo));
}

function repoKey(repo) {
  const url = quietGit(repo, "config", "--get", "remote.origin.url");
  if (!url) return repo;
  return url
    .replace(/\.git$/, "")
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
    .replace(/^git@/, "")
    .replace(/^[^/:]+[:/]/, "")
    .toLowerCase();
}

function readText(file) {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

function headingOf(text) {
  return text.split("\n").find((line) => line.startsWith("# "))?.slice(2).trim();
}

function lineValue(text, label) {
  if (!text) return undefined;
  const prefix = `${label}:`;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith(prefix)) return line.slice(prefix.length).trim();
  }
  return undefined;
}

function clip(text, limit) {
  const flat = String(text ?? "");
  return flat.length > limit ? `${flat.slice(0, limit - 1)}…` : flat;
}

function cutWords(text) {
  const flat = String(text ?? "").trim();
  if (flat.length <= SHORT_LIMIT) return flat;
  const slice = flat.slice(0, SHORT_LIMIT - 1);
  const trimmed = slice.replace(/\s+\S*$/, "").trimEnd();
  return `${trimmed || slice.trimEnd()}…`;
}

function shortNameOf(text, fallback) {
  const line = lineValue(text, "Short name");
  if (line) return clip(line, TITLE_LIMIT);
  const heading = text ? headingOf(text) : undefined;
  return heading ? cutWords(heading) : fallback;
}

function goalSection(text) {
  const match = String(text ?? "").match(/^##\s+Goal\s*\n([\s\S]*?)(?=\n##\s|$)/m);
  return match ? match[1].trim() : "";
}

export function firstSentence(text) {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  const match = flat.match(/^(.*?[.!?])(\s|$)/);
  return (match ? match[1] : flat).trim();
}

function stripAttribution(text) {
  return String(text ?? "").replace(/^\s*[A-Z][A-Za-z]+(?:\s+on\s+\d{4}-\d{2}-\d{2})?:\s*/, "");
}

export function mergedSentence(text) {
  const line = lineValue(text, "In one sentence");
  if (line) return clip(line, SENTENCE_LIMIT);
  return clip(firstSentence(stripAttribution(goalSection(text))), SENTENCE_LIMIT);
}

function blockSentence(reason) {
  const stripped = String(reason ?? "")
    .replace(/`[^`]*`/g, " ")
    .replace(/\S*\/\S*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clip(firstSentence(stripped), SENTENCE_LIMIT);
}

function fieldStamp(iso, now) {
  const unix = Math.floor(Date.parse(iso) / 1000);
  const d = new Date(iso);
  const sameDay =
    d.getUTCFullYear() === now.getUTCFullYear() && d.getUTCMonth() === now.getUTCMonth() && d.getUTCDate() === now.getUTCDate();
  return `<t:${unix}:${sameDay ? "t" : "f"}>`;
}

function toUtcIso(time) {
  const s = String(time).trim();
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s)) return new Date(s).toISOString();
  return new Date(`${s.replace(" ", "T")}Z`).toISOString();
}

function duration(fromIso, now) {
  const from = Date.parse(fromIso);
  if (Number.isNaN(from)) return "under a minute";
  const ms = Math.max(0, now.getTime() - from);
  return ms < 60_000 ? "under a minute" : `${Math.round(ms / 60_000)} min`;
}

function inlineField(name, value) {
  return { name, value: clip(value, FIELD_LIMIT), inline: true };
}

function wideField(value, limit = FIELD_LIMIT) {
  return { name: ZWSP, value: clip(value, limit), inline: false };
}

function blockedEmbed(b, now) {
  const fields = [
    inlineField("Project", b.project),
    inlineField("Ticket", b.id),
    inlineField("Tries", `${b.attempts} of ${b.maxAttempts}`),
    inlineField("Stuck since", fieldStamp(b.since, now)),
  ];
  const sentence = blockSentence(b.reason);
  if (sentence) fields.push(wideField(sentence));
  if (b.mcUrl) fields.push(wideField(`[Open ticket](${b.mcUrl}/#${b.folder})`));
  return { color: RED, title: clip(`Blocked: ${b.shortName}`, TITLE_LIMIT), fields, timestamp: b.since };
}

function multiLines(tickets) {
  const lines = tickets.slice(0, 10).map((ticket) => ticket.shortName);
  if (tickets.length > 10) lines.push(`and ${tickets.length - 10} more`);
  return lines.join("\n");
}

const SENTENCES_BUDGET = 1000;
const SENTENCES_CAP = 10;

function multiSentences(tickets) {
  const lines = [];
  let total = 0;
  for (const ticket of tickets.slice(0, SENTENCES_CAP)) {
    const line = ticket.sentence || ticket.id;
    const extra = line.length + (lines.length > 0 ? 1 : 0);
    if (total + extra > SENTENCES_BUDGET) break;
    lines.push(line);
    total += extra;
  }
  const left = tickets.length - lines.length;
  if (left > 0) lines.push(`and ${left} more`);
  return lines.join("\n");
}

function versionUpEmbed(batch, { live, before, now }) {
  const newest = batch[batch.length - 1];
  const tickets = batch.flatMap((entry) => entry.tickets ?? []);
  const fields = [
    inlineField("Type", typeLabel(biggestLevel(batch.map((entry) => entry.level)))),
    inlineField("Before", before),
    inlineField("Ticket", tickets.map((ticket) => ticket.id).join(", ")),
    wideField(multiSentences(tickets), SENTENCES_BUDGET),
    wideField(`[Open the app](${live.url}) · [All that changed](${newest.releaseUrl})`),
  ];
  return { color: BLUE, title: clip(`New version: ${live.name} ${newest.version}`, TITLE_LIMIT), fields, timestamp: now.toISOString() };
}

function notUpYetEmbed(entry, { live, announced, project, now }) {
  const fields = [
    inlineField("Project", project),
    inlineField("Merged", fieldStamp(entry.mergedAt, now)),
    inlineField("Still running", announced),
    wideField("It was merged, but the app has not picked it up."),
    wideField(`[See the change](${entry.releaseUrl})`),
  ];
  return { color: RED, title: clip(`Not up yet: ${live.name} ${entry.version}`, TITLE_LIMIT), fields, timestamp: now.toISOString() };
}

function mergedEmbed(m) {
  const multi = m.tickets.length > 1;
  const title = multi ? `Merged: ${m.tickets.length} tickets` : `Merged: ${m.tickets[0].shortName}`;
  const sentence = multi ? multiLines(m.tickets) : m.tickets[0].sentence || m.tickets[0].shortName;
  const fields = [
    inlineField("Project", m.project),
    inlineField("Ticket", m.tickets.map((ticket) => ticket.id).join(", ")),
    inlineField("Pull request", `#${m.prNumber}`),
    wideField(sentence),
    wideField(`[See the change](${m.url})`),
  ];
  return { color: GREEN, title: clip(title, TITLE_LIMIT), fields, timestamp: m.mergedAt };
}

function downEmbed(d, now) {
  const fields = [inlineField("Project", d.project), inlineField("Since", fieldStamp(d.since, now))];
  fields.push(wideField(d.sentence || "Not answering."));
  if (d.statusLink) fields.push(wideField(`[Status page](${d.statusLink})`));
  return { color: RED, title: clip(`Down: ${d.subject}`, TITLE_LIMIT), fields, timestamp: d.since };
}

function backUpEmbed(b, now) {
  const fields = [
    inlineField("Project", b.project),
    inlineField("Down for", duration(b.downSince, now)),
    inlineField("Since", fieldStamp(b.downSince, now)),
    wideField("Answering again."),
  ];
  if (b.statusLink) fields.push(wideField(`[Status page](${b.statusLink})`));
  return { color: GREEN, title: clip(`Back up: ${b.subject}`, TITLE_LIMIT), fields, timestamp: b.nowIso };
}

async function post(config, embed, log) {
  const body = { username: "Achentic", content: "", embeds: [embed], allowed_mentions: { parse: [] } };
  if (config.discordUrl === undefined || config.discordUrl === "") {
    log(`would post: ${embed.title}`);
    return true;
  }
  try {
    const response = await fetch(config.discordUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      log(`post failed: Discord answered ${response.status}`);
      return false;
    }
    log(`posted: ${embed.title}`);
    return true;
  } catch (error) {
    log(`post failed: ${error.message}`);
    return false;
  }
}

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

function ticketText(repo, id) {
  return readText(join(repo, "tickets", "ready", `${id}.md`));
}

function checkBlocked(apps, seen, now, baseline, config, send, events) {
  const active = new Set();
  const work = [];
  for (const app of apps) {
    const state = readJson(join(app.dir, "state.json"));
    if (!state?.tickets) continue;
    const project = repoTitle(app.repo, app.name);
    for (const [id, entry] of Object.entries(state.tickets)) {
      if (entry.status !== "blocked") continue;
      const key = `${app.name}:${id}`;
      active.add(key);
      const reasonHash = sha1(entry.reason ?? "");
      const postedKey = `${key}:${reasonHash}`;
      const event = { woke: "blocked", app: app.name, id };
      if (events.first) events.add(`blocked:${postedKey}`, event);
      if (baseline) {
        seen.blockedPosted[postedKey] = true;
        continue;
      }
      const pending = seen.blockedPending[key];
      if (pending === undefined || pending.reason !== reasonHash) {
        seen.blockedPending[key] = { reason: reasonHash, since: now().toISOString() };
      }
      if (now().getTime() - Date.parse(seen.blockedPending[key].since) < config.blockGraceMs) continue;
      events.add(`blocked:${postedKey}`, event);
      if (seen.blockedPosted[postedKey]) continue;
      work.push({
        postedKey,
        embed: blockedEmbed(
          {
            id,
            shortName: shortNameOf(ticketText(app.repo, id), id),
            project,
            folder: app.name,
            since: seen.blockedPending[key].since,
            attempts: entry.attempts ?? config.maxAttempts,
            maxAttempts: config.maxAttempts,
            reason: entry.reason ?? "",
            mcUrl: config.mcUrl,
          },
          now(),
        ),
      });
    }
  }
  for (const key of Object.keys(seen.blockedPending)) {
    if (!active.has(key)) delete seen.blockedPending[key];
  }
  return Promise.all(
    work.map(async (item) => {
      if (await send(item.embed)) seen.blockedPosted[item.postedKey] = true;
    }),
  );
}

function ticketIds(pull) {
  const head = String(pull.headRefName ?? "").match(/^agent\/([A-Z][A-Z0-9]*-\d+)$/);
  if (head) return [head[1]];
  const ids = [...new Set((pull.files ?? []).flatMap((file) => String(file.path ?? "").match(VERDICT_FILE)?.[1] ?? []))];
  return ids.sort((a, b) => (ticketNumber(a) ?? 0) - (ticketNumber(b) ?? 0));
}

async function ticketTextAt(config, repo, pull, id) {
  const oid = pull.mergeCommit?.oid;
  if (!oid) return undefined;
  return (await ghFileAt({ ghBin: config.ghBin, repo }, `tickets/ready/${id}.md`, oid)).trim();
}

function ticketInfoFrom(text, pull, id) {
  if (text) return { id, shortName: shortNameOf(text, id), sentence: mergedSentence(text) || shortNameOf(text, id) };
  const fromTitle = String(pull.title ?? "").match(new RegExp(`${id}:\\s*(.+)`));
  const name = fromTitle ? fromTitle[1].trim() : id;
  return { id, shortName: cutWords(name), sentence: name };
}

async function mergedTicketInfo(config, repo, pull, id) {
  let text;
  try {
    text = await ticketTextAt(config, repo, pull, id);
  } catch {
    text = undefined;
  }
  return ticketInfoFrom(text, pull, id);
}

async function versionTicketInfo(config, repo, pull, id) {
  const text = await ticketTextAt(config, repo, pull, id);
  return { id, sentence: ticketInfoFrom(text, pull, id).sentence, level: versionLevelOf(text) };
}

async function mergedPulls(config, repo, project, branch, events) {
  const out = await gh({ ghBin: config.ghBin, repo }, ["pr", "list", "--state", "merged", "--base", branch, "--json", "number,title,headRefName,baseRefName,url,mergedAt,mergeCommit,files", "--limit", "30"]);
  const pulls = JSON.parse(out);
  for (const pull of pulls) {
    const tickets = ticketIds(pull).map((id) => ({ project, id, title: ticketInfoFrom(undefined, pull, id).sentence }));
    if (tickets.length > 0 && Date.parse(pull.mergedAt) > Date.parse(events.since)) events.add(`merged:${repoKey(repo)}:${pull.number}`, { woke: "merged", tickets });
  }
  return pulls;
}

async function checkMerged(apps, seen, liveByApp, baseline, config, send, log, events) {
  const byKey = new Map();
  const entries = [
    ...apps.filter((app) => !liveByApp.get(app.name)).map((app) => ({ repo: app.repo, project: repoTitle(app.repo, app.name) })),
    ...config.extraRepos.map((repo) => ({ repo, project: repoTitle(repo, basename(repo)) })),
  ];
  for (const entry of entries) {
    const key = repoKey(entry.repo);
    if (!byKey.has(key)) byKey.set(key, entry);
  }
  for (const [key, entry] of byKey) {
    if (!quietGit(entry.repo, "config", "--get", "remote.origin.url")) {
      log(`merged: no GitHub remote for ${key}`);
      continue;
    }
    const branch = defaultBranchOf({ repo: entry.repo });
    if (!branch) {
      log(`merged: no default branch for ${key}`);
      continue;
    }
    let pulls;
    try {
      pulls = await mergedPulls(config, entry.repo, entry.project, branch, events);
    } catch (error) {
      log(`merged: gh failed for ${key}: ${error.message}`);
      continue;
    }
    for (const pull of pulls) {
      const mkey = `${key}:${pull.number}`;
      if (seen.merged[mkey]) continue;
      if (baseline) {
        seen.merged[mkey] = true;
        continue;
      }
      const ids = ticketIds(pull);
      if (ids.length === 0) {
        seen.merged[mkey] = true;
        continue;
      }
      const embed = mergedEmbed({
        project: entry.project,
        prNumber: pull.number,
        url: pull.url,
        mergedAt: pull.mergedAt,
        tickets: await Promise.all(ids.map((id) => mergedTicketInfo(config, entry.repo, pull, id))),
      });
      if (await send(embed)) seen.merged[mkey] = true;
    }
  }
}

async function seedVersions(state, live, releases, config, app, runCmd, log) {
  const commit = await runningCommit(live, runCmd);
  if (commit === undefined) return;
  const sorted = [...releases].sort((a, b) => compareSemver(b.version, a.version));
  const waiting = [];
  for (const release of sorted) {
    let status;
    try {
      status = await compareCommits(config, app.repo, release.commit, commit);
    } catch (error) {
      log(`versions: ${app.name} compare failed: ${error.message}`);
      continue;
    }
    if (status === "identical" || status === "ahead") {
      state.announced = formatSemver(release.version);
      break;
    }
    waiting.push({ tag: release.tag, version: formatSemver(release.version), commit: release.commit, latePosted: true });
  }
  state.waiting = waiting.reverse();
}

function buildNotes(tickets, pull, baseTag, tag, originUrl) {
  const lines = tickets.map((ticket) => `- ${ticket.sentence} (${ticket.id}, #${pull.number})`);
  return `${lines.join("\n")}\n\n[All changes since the version before](${repoWebUrl(originUrl)}/compare/${baseTag}...${tag})`;
}

async function createVersions(state, live, latest, config, app, log, events) {
  const branch = defaultBranchOf({ repo: app.repo });
  if (!branch) {
    log(`versions: no default branch for ${app.name}`);
    return;
  }
  let pulls;
  try {
    pulls = await mergedPulls(config, app.repo, repoTitle(app.repo, app.name), branch, events);
  } catch (error) {
    log(`versions: ${app.name} pr list failed: ${error.message}`);
    return;
  }
  const originUrl = quietGit(app.repo, "config", "--get", "remote.origin.url");
  const carried = pulls
    .filter((pull) => ticketIds(pull).length > 0 && pull.mergeCommit?.oid)
    .sort((a, b) => Date.parse(a.mergedAt) - Date.parse(b.mergedAt));
  let current = latest;
  for (const pull of carried) {
    let status;
    try {
      status = await compareCommits(config, app.repo, current.commit, pull.mergeCommit.oid);
    } catch (error) {
      log(`versions: ${app.name} compare failed: ${error.message}`);
      break;
    }
    if (status === "identical" || status === "behind") continue;
    if (status === "diverged") {
      log(`versions: ${app.name} history diverged at #${pull.number}`);
      break;
    }
    let tickets;
    try {
      tickets = await Promise.all(ticketIds(pull).map((id) => versionTicketInfo(config, app.repo, pull, id)));
    } catch (error) {
      log(`versions: ${app.name} ticket text for #${pull.number} failed: ${error.message}`);
      break;
    }
    const level = biggestLevel(tickets.map((ticket) => ticket.level));
    const nextVersion = bumpSemver(current.version, level);
    const tag = `v${formatSemver(nextVersion)}`;
    let releaseUrl;
    try {
      releaseUrl = await createRelease(
        config,
        app.repo,
        tag,
        pull.mergeCommit.oid,
        `${live.name} ${formatSemver(nextVersion)}`,
        buildNotes(tickets, pull, current.tag, tag, originUrl),
      );
    } catch (error) {
      log(`versions: ${app.name} release ${tag} failed: ${error.message}`);
      break;
    }
    current = { tag, version: nextVersion, commit: pull.mergeCommit.oid };
    state.waiting.push({
      tag,
      version: formatSemver(nextVersion),
      commit: pull.mergeCommit.oid,
      mergedAt: pull.mergedAt,
      prNumber: pull.number,
      level,
      tickets: tickets.map(({ id, sentence }) => ({ id, sentence })),
      releaseUrl,
      latePosted: false,
    });
  }
}

async function checkVersions(apps, seen, liveByApp, baseline, config, log, events) {
  const runCmd = config.runCommit ?? run;
  for (const app of apps) {
    const live = liveByApp.get(app.name);
    if (!live) continue;
    const state = (seen.versions[app.name] ??= { waiting: [] });
    let releases;
    try {
      releases = await listReleases(config, app.repo);
    } catch (error) {
      log(`versions: ${app.name} release list failed: ${error.message}`);
      continue;
    }
    const latest = highestSemver(releases);
    if (latest === undefined) {
      if (baseline) continue;
      const commit = await runningCommit(live, runCmd);
      if (commit === undefined) continue;
      try {
        await createRelease(config, app.repo, "v1.0.0", commit, `${live.name} 1.0.0`, "Initial version.");
        state.announced = "1.0.0";
      } catch (error) {
        log(`versions: ${app.name} initial release failed: ${error.message}`);
      }
      continue;
    }
    if (baseline) await seedVersions(state, live, releases, config, app, runCmd, log);
    else await createVersions(state, live, latest, config, app, log, events);
  }
}

async function checkVersionsUp(apps, seen, liveByApp, now, config, send, log) {
  const runCmd = config.runCommit ?? run;
  for (const app of apps) {
    const live = liveByApp.get(app.name);
    if (!live) continue;
    const state = seen.versions[app.name];
    if (!state?.waiting?.length) continue;
    const commit = await runningCommit(live, runCmd);
    if (commit === undefined) continue;
    const cache = (state.comparedPairs ??= {});
    let found = -1;
    for (let i = state.waiting.length - 1; i >= 0; i -= 1) {
      const key = `${commit}:${state.waiting[i].commit}`;
      let status = cache[key];
      if (status === undefined) {
        try {
          status = await compareCommits(config, app.repo, state.waiting[i].commit, commit);
          cache[key] = status;
        } catch (error) {
          log(`versions: ${app.name} up-check compare failed: ${error.message}`);
          status = "behind";
        }
      }
      if (status === "identical" || status === "ahead") {
        found = i;
        break;
      }
    }
    if (found >= 0) {
      const batch = state.waiting.slice(0, found + 1);
      if (await send(versionUpEmbed(batch, { live, before: state.announced, now: now() }))) {
        state.announced = batch[batch.length - 1].version;
        state.waiting = state.waiting.slice(found + 1);
      }
    }
    for (const entry of state.waiting) {
      if (live.liveWithinMinutes === undefined || entry.mergedAt === undefined || entry.latePosted) continue;
      if (now().getTime() - Date.parse(entry.mergedAt) <= live.liveWithinMinutes * 60_000) continue;
      const embed = notUpYetEmbed(entry, { live, announced: state.announced, project: repoTitle(app.repo, app.name), now: now() });
      if (await send(embed)) entry.latePosted = true;
    }
  }
}

function downSinceFrom(beats, fallback) {
  let since = fallback;
  for (let index = beats.length - 1; index >= 0; index -= 1) {
    if (beats[index].status === 1) break;
    if (beats[index].time) since = toUtcIso(beats[index].time);
  }
  return since;
}

async function checkUptime(apps, seen, now, baseline, config, send, log) {
  for (const app of apps) {
    const mon = readJson(join(app.dir, "monitoring.json"))?.uptime;
    if (!mon?.url || !mon?.statusPage) continue;
    const base = String(mon.url).replace(/\/+$/, "");
    const slug = mon.statusPage;
    const project = repoTitle(app.repo, app.name);
    const statusLink = `${base}/status/${slug}`;
    let page;
    let heartbeats;
    try {
      page = await fetchJson(`${base}/api/status-page/${slug}`);
      heartbeats = await fetchJson(`${base}/api/status-page/heartbeat/${slug}`);
    } catch (error) {
      log(`uptime: ${app.name} status page unreadable: ${error.message}`);
      continue;
    }
    const names = {};
    for (const group of page.publicGroupList ?? []) {
      for (const monitor of group.monitorList ?? []) names[monitor.id] = monitor.name;
    }
    for (const [monitorId, beats] of Object.entries(heartbeats.heartbeatList ?? {})) {
      if (!Array.isArray(beats) || beats.length === 0) continue;
      const latest = beats[beats.length - 1];
      const key = `${app.name}:${monitorId}`;
      const name = names[monitorId] ?? `monitor ${monitorId}`;
      if (latest.status !== 1) {
        if (baseline) {
          seen.uptime[key] = { fails: 2, downSince: now().toISOString(), posted: true };
          continue;
        }
        const entry = seen.uptime[key] ?? { fails: 0 };
        entry.fails = (entry.fails ?? 0) + 1;
        if (entry.fails >= 2 && !entry.posted) {
          const downSince = downSinceFrom(beats, now().toISOString());
          const sentence = (latest.msg ?? "").trim() || "Not answering.";
          const embed = downEmbed({ subject: name, project, since: downSince, sentence, statusLink }, now());
          if (await send(embed)) {
            entry.posted = true;
            entry.downSince = downSince;
          }
        }
        seen.uptime[key] = entry;
      } else {
        if (baseline) {
          delete seen.uptime[key];
          continue;
        }
        const entry = seen.uptime[key];
        if (entry?.posted) {
          const embed = backUpEmbed({ subject: name, project, downSince: entry.downSince, statusLink, nowIso: now().toISOString() }, now());
          if (await send(embed)) seen.uptime[key] = { fails: 0 };
        } else {
          seen.uptime[key] = { fails: 0 };
        }
      }
    }
  }
}

function matchApp(apps, key) {
  return apps.find((app) => key === app.name || key.startsWith(`${app.name}-`));
}

function titleCase(words) {
  const flat = String(words).replace(/-+/g, " ").trim();
  return flat ? flat.charAt(0).toUpperCase() + flat.slice(1) : flat;
}

function alertSubject(apps, key) {
  const app = matchApp(apps, key);
  if (app) {
    const rest = key.slice(app.name.length).replace(/^-+/, "");
    return { project: repoTitle(app.repo, app.name), subject: titleCase(rest || key) };
  }
  return { project: "Mac mini", subject: titleCase(key) };
}

async function checkAlertFiles(apps, seen, now, baseline, config, send) {
  const dir = join(config.home, "alerts");
  const present = new Set();
  let files = [];
  try {
    files = readdirSync(dir).filter((name) => name.endsWith(".txt"));
  } catch {}
  for (const file of files) {
    const key = file.replace(/\.txt$/, "");
    present.add(key);
    const content = readText(join(dir, file));
    if (content === undefined) continue;
    const [summary, ...rest] = content.split("\n");
    const detail = rest.join("\n").trim();
    if (baseline) {
      seen.alertFiles[key] = { passes: 2, downSince: now().toISOString(), posted: true };
      continue;
    }
    const entry = seen.alertFiles[key];
    if (entry === undefined) {
      seen.alertFiles[key] = { passes: 1, posted: false };
      continue;
    }
    entry.passes = (entry.passes ?? 1) + 1;
    if (entry.passes >= 2 && !entry.posted) {
      const { project, subject } = alertSubject(apps, key);
      const since = now().toISOString();
      const head = summary.trim();
      const sentence = detail ? `${head}\n${detail}`.trim() : head;
      if (await send(downEmbed({ subject, project, since, sentence }, now()))) {
        entry.posted = true;
        entry.downSince = since;
      }
    }
    seen.alertFiles[key] = entry;
  }
  for (const key of Object.keys(seen.alertFiles)) {
    if (present.has(key)) continue;
    const entry = seen.alertFiles[key];
    if (baseline || !entry.posted) {
      delete seen.alertFiles[key];
      continue;
    }
    const { project, subject } = alertSubject(apps, key);
    if (await send(backUpEmbed({ subject, project, downSince: entry.downSince, nowIso: now().toISOString() }, now()))) {
      delete seen.alertFiles[key];
    }
  }
}

function newEvents(seen, now) {
  const first = seen.woke === undefined;
  seen.woke ??= {};
  seen.wokeSince ??= now().toISOString();
  const found = [];
  return {
    first,
    since: seen.wokeSince,
    found,
    knows: (key) => seen.woke[key] === true,
    add(key, event) {
      if (event !== undefined && !first && !seen.woke[key]) found.push(event);
      seen.woke[key] = true;
    },
  };
}

function checkFiled(apps, events, log) {
  for (const app of apps) {
    try {
      if (!existsSync(app.repo)) continue;
      const folder = join(app.repo, "tickets", "ready");
      const states = readJson(join(app.dir, "state.json"))?.tickets ?? {};
      const known = events.knows(`project:${app.name}`);
      for (const name of existsSync(folder) ? readdirSync(folder).filter((file) => ticketNumber(file) !== undefined) : []) {
        const id = basename(name, ".md");
        const waiting = !BUILT.includes(states[id]?.status) && !isJudged(app.repo, id);
        events.add(`filed:${app.name}:${id}`, known && waiting ? { woke: "filed", app: app.name, id } : undefined);
      }
      events.add(`project:${app.name}`);
    } catch (error) {
      log(`helpers: the tickets of ${app.name} were not read: ${error.message}`);
    }
  }
}

function startHelpers(config, events) {
  const child = spawn(process.execPath, [HELPERS, "wake", JSON.stringify(events)], { env: { ...process.env, ACHENTIC_HOME: config.home }, detached: true, stdio: "ignore" });
  child.on("error", () => {});
  child.unref();
}

function wakeHelpers(config, found, log) {
  const tickets = found.filter((event) => event.woke === "merged").flatMap((event) => event.tickets);
  const events = [...(tickets.length > 0 ? [{ woke: "merged", tickets }] : []), ...found.filter((event) => event.woke !== "merged")];
  if (events.length === 0) return;
  try {
    (config.wake ?? startHelpers)(config, events);
  } catch (error) {
    log(`helpers: not woken: ${error.message}`);
  }
}

export async function runOnce(config) {
  const now = config.now ?? (() => new Date());
  const log = config.log ?? ((line) => console.log(line));
  const seen = loadSeen(config.seenFile);
  const baseline = seen.initialized !== true;
  const apps = listApps(config.home);
  const liveByApp = new Map(apps.map((app) => [app.name, loadLiveConfig(app.dir, log)]));
  const events = newEvents(seen, now);
  let posted = 0;
  const send = async (embed) => {
    const ok = await post(config, embed, log);
    if (ok) posted += 1;
    return ok;
  };

  await checkBlocked(apps, seen, now, baseline, config, send, events);

  const at = now();
  if (seen.ghCheckedAt === undefined || at.getTime() - Date.parse(seen.ghCheckedAt) >= GH_INTERVAL_MS) {
    await checkMerged(apps, seen, liveByApp, baseline, config, send, log, events);
    await checkVersions(apps, seen, liveByApp, baseline, config, log, events);
    seen.ghCheckedAt = at.toISOString();
  }

  await checkVersionsUp(apps, seen, liveByApp, now, config, send, log);
  await checkUptime(apps, seen, now, baseline, config, send, log);
  await checkAlertFiles(apps, seen, now, baseline, config, send);
  checkFiled(apps, events, log);

  if (baseline) seen.initialized = true;
  saveSeen(config.seenFile, seen);
  wakeHelpers(config, events.found, log);
  return `posted ${posted}, checked ${apps.length} apps`;
}
