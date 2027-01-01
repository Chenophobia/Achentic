import { LOG, VERDICT_FILE, closedText, hasMoved, parseLog } from "../../sensors/lib/log.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { developmentSettings } from "./development.mjs";
import { candidates, pausedBy } from "./order.mjs";
import { TICKETS_END, TICKETS_START, defaultBranchOf, gh, ghFileAt } from "./gh.mjs";
import { namesIn, quietGit, readJson, readText, repoTitle, run } from "./proc.mjs";
import { ownerBrief } from "./yes.mjs";
import { firstSentence, lineValue, oneSentence, ticketNumber, titleOf } from "../../sensors/lib/tickets.mjs";
import { changesBetween, loadLiveConfig, readReleases, releaseRef, ticketsBetween } from "./versions.mjs";

const GH_INTERVAL_MS = 5 * 60_000;
const FIELD_LIMIT = 300;
const DISCORD_FIELD_LIMIT = 1024;
const TITLE_LIMIT = 256;
const SHORT_LIMIT = 40;
const SENTENCE_LIMIT = 200;
const RED = 15026253;
const GREEN = 3187820;
const BLUE = 37119;
const WAITS = "Merged. It waits for the next release.";
const ZWSP = String.fromCharCode(0x200b);

function sha1(text) {
  return createHash("sha1").update(String(text)).digest("hex");
}

function loadSeen(file) {
  const seen = readJson(file) ?? {};
  seen.blockedPending ??= {};
  seen.blockedPosted ??= {};
  seen.merged ??= {};
  seen.uptime ??= {};
  seen.alertFiles ??= {};
  seen.released ??= {};
  seen.logged ??= {};
  seen.heldBugs ??= {};
  delete seen.versions;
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
  return cutWords(titleOf(text ?? "", fallback));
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

function changeFields(release) {
  return [inlineField("Before", release.before ?? "none"), inlineField("Changes", String(release.changes.length + (release.direct?.length ?? 0)))];
}

function releasedEmbed(release, now) {
  const notes = release.notesUrl ? `[Release notes](${release.notesUrl})` : "The release notes are on the build machine.";
  const direct = release.direct?.length > 0 ? [wideField(release.direct.join("\n"))] : [];
  const fields = [...changeFields(release), ...direct, wideField(`[Open the app](${release.url}) · ${notes}`)];
  return { color: BLUE, title: clip(`New version: ${release.name} ${release.version}`, TITLE_LIMIT), fields, timestamp: now.toISOString() };
}

function notLiveWhy(reason) {
  const said = "It was released, but it did not go live";
  if (!reason) return `${said}.`;
  const room = DISCORD_FIELD_LIMIT - said.length - 2;
  return `${said}: ${reason.length > room ? `…${reason.slice(1 - room)}` : reason}`;
}

function notLiveEmbed(release, { project, now }) {
  const fields = [inlineField("Project", project), ...changeFields(release), wideField(notLiveWhy(release.reason), DISCORD_FIELD_LIMIT)];
  if (release.notesUrl) fields.push(wideField(`[Why, in the release notes](${release.notesUrl})`));
  return { color: RED, title: clip(`Not up yet: ${release.name} ${release.version}`, TITLE_LIMIT), fields, timestamp: now.toISOString() };
}

function mergedEmbed(m) {
  const multi = m.tickets.length > 1;
  const title = multi ? `Merged: ${m.tickets.length} tickets` : `Merged: ${m.tickets[0].shortName}`;
  const sentence = multi ? multiLines(m.tickets) : m.tickets[0].sentence || m.tickets[0].shortName;
  const fields = [
    inlineField("Project", m.project),
    inlineField("Ticket", m.tickets.map((ticket) => ticket.id).join(", ")),
    ...(m.prNumber ? [inlineField("Pull request", `#${m.prNumber}`)] : []),
    wideField(sentence),
    wideField(m.development ? `${WAITS} You can try it on the [development copy](${m.development}).` : WAITS),
    ...(m.url ? [wideField(`[See the change](${m.url})`)] : []),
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

function channelFor(config, folder) {
  const setting = "ACHENTIC_DISCORD_WEBHOOK_URL";
  const own = folder && `${setting}_${folder.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}`;
  return own && config.env?.[own] ? { setting: own, url: config.env[own] } : { setting, url: config.discordUrl };
}

async function post(config, folder, embed, log) {
  const { setting, url } = channelFor(config, folder);
  const body = { content: "",embeds: [embed], allowed_mentions: { parse: [] } };
  if (!url) {
    log(`would post: ${embed.title}`);
    return true;
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      log(`post failed: ${setting}: Discord answered ${response.status}`);
      return false;
    }
    log(`posted: ${embed.title}`);
    return true;
  } catch (error) {
    log(`post failed: ${setting}: no answer (${error.name})`);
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

function checkBlocked(apps, seen, now, baseline, config, send) {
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
      if (baseline) {
        seen.blockedPosted[postedKey] = true;
        continue;
      }
      const pending = seen.blockedPending[key];
      if (pending === undefined || pending.reason !== reasonHash) {
        seen.blockedPending[key] = { reason: reasonHash, since: now().toISOString() };
      }
      if (seen.blockedPosted[postedKey]) continue;
      if (now().getTime() - Date.parse(seen.blockedPending[key].since) < config.blockGraceMs) continue;
      work.push({
        postedKey,
        folder: app.name,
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
      if (await send(item.folder, item.embed)) seen.blockedPosted[item.postedKey] = true;
    }),
  );
}

function breakingEmbed(b, title, now, more = []) {
  const fields = [inlineField("Project", b.project), inlineField("Ticket", b.id), wideField(b.brief, DISCORD_FIELD_LIMIT), ...more];
  return { color: RED, title: clip(`${title}: ${b.shortName}`, TITLE_LIMIT), fields, timestamp: now.toISOString() };
}

async function checkBreakingStarts(apps, now, baseline, send) {
  for (const app of apps) {
    const dir = join(app.dir, "tell");
    for (const name of namesIn(dir)) {
      const file = join(dir, name);
      const told = readJson(file);
      const id = name.replace(/\.json$/, "");
      const bug = { id, shortName: shortNameOf(ticketText(app.repo, id), told?.title ?? id), project: repoTitle(app.repo, app.name), brief: told?.brief ?? "" };
      if (baseline || (await send(app.name, breakingEmbed(bug, "Breaking fix started", now())))) rmSync(file, { force: true });
    }
  }
}

async function checkHeldBugs(apps, seen, now, baseline, config, send) {
  const held = new Set();
  for (const app of apps) {
    const states = readJson(join(app.dir, "state.json"))?.tickets ?? {};
    for (const one of candidates(app.repo, app.name, states)) {
      const waiting = [undefined, "resume"].includes(states[one.id]?.status);
      if (!one.breaking || !waiting || pausedBy(config.home, app.name, one.id, one.epic) === undefined) continue;
      held.add(one.key);
      if (seen.heldBugs[one.key]) continue;
      const bug = { id: one.id, shortName: shortNameOf(ticketText(app.repo, one.id), one.id), project: repoTitle(app.repo, app.name), brief: ownerBrief(ticketText(app.repo, one.id) ?? "") };
      const waits = wideField("It waits because of a pause. Press Resume to let the fix go on.");
      if (baseline || (await send(app.name, breakingEmbed(bug, "Breaking bug waits", now(), [waits])))) seen.heldBugs[one.key] = true;
    }
  }
  for (const key of Object.keys(seen.heldBugs)) if (!held.has(key)) delete seen.heldBugs[key];
}

function ticketIds(pull) {
  if (pull.headRefName === "agent/decision-log") return [];
  const block = String(pull.body ?? "").split(TICKETS_START)[1]?.split(TICKETS_END)[0] ?? "";
  const listed = [...block.matchAll(/^- ([A-Z][A-Z0-9]*-\d+): /gm)].map((match) => match[1]);
  const head = String(pull.headRefName ?? "").match(/^agent\/([A-Z][A-Z0-9]*-\d+)$/);
  if (head) return [head[1]];
  if (listed.length > 0) return listed;
  const ids = [...new Set((pull.files ?? []).flatMap((file) => String(file.path ?? "").match(VERDICT_FILE)?.[1] ?? []))];
  return ids.sort((a, b) => (ticketNumber(a) ?? 0) - (ticketNumber(b) ?? 0));
}

async function ticketTextAt(config, repo, pull, id) {
  const oid = pull.mergeCommit?.oid;
  if (!oid) return undefined;
  return (await ghFileAt({ ghBin: config.ghBin, repo }, `tickets/ready/${id}.md`, oid)).trim();
}

function ticketInfoFrom(text, pull, id) {
  if (text) return { id, shortName: shortNameOf(text, id), sentence: clip(oneSentence(text), SENTENCE_LIMIT) || shortNameOf(text, id) };
  const fromTitle = String(pull.title ?? "").match(new RegExp(`${id}:\\s*(.+)`));
  const name = fromTitle ? fromTitle[1].trim() : id;
  return { id, shortName: cutWords(name), sentence: name };
}

async function loggedInfo(config, repo, pull, id) {
  const oid = pull.mergeCommit?.oid;
  if (!oid) return undefined;
  let entry;
  try {
    entry = parseLog(await ghFileAt({ ghBin: config.ghBin, repo }, LOG, oid)).entries.find((one) => one.id === id);
  } catch {
    return undefined;
  }
  return entry && { id, shortName: entry.shortName ? clip(entry.shortName, TITLE_LIMIT) : cutWords(entry.title), sentence: clip(entry.sentence, SENTENCE_LIMIT) };
}

async function mergedTicketInfo(config, repo, pull, id) {
  const moved = hasMoved(repo);
  const logged = moved ? undefined : await loggedInfo(config, repo, pull, id);
  if (logged) return logged;
  let text;
  try {
    text = await ticketTextAt(config, repo, pull, id);
  } catch {
    text = undefined;
  }
  return ticketInfoFrom(text || (moved ? closedText(repo, pull.mergeCommit?.oid, id) : undefined), pull, id);
}

const baseOf = (app) => readJson(join(app.dir, "orchestrator.json"))?.base ?? "main";

function onGitHub(app) {
  return releaseRef(app.repo, loadLiveConfig(app.dir), baseOf(app)) !== baseOf(app);
}

async function checkClones(apps, seen, now, baseline, send) {
  for (const app of apps.filter((one) => !onGitHub(one))) {
    const ids = ticketsBetween(app.repo, undefined, baseOf(app));
    const known = seen.logged[app.name];
    if (known === undefined || baseline) {
      seen.logged[app.name] = ids;
      continue;
    }
    const fresh = ids.filter((id) => !known.includes(id));
    if (fresh.length === 0) continue;
    for (const change of changesBetween(app.repo, undefined, baseOf(app)).filter((one) => fresh.includes(one.id))) {
      const ticket = { id: change.id, shortName: clip(change.name, TITLE_LIMIT), sentence: clip(change.sentence, SENTENCE_LIMIT) };
      if (await send(app.name, mergedEmbed({ project: repoTitle(app.repo, app.name), development: developmentSettings(app.dir)?.url, mergedAt: now().toISOString(), tickets: [ticket] }))) known.push(change.id);
    }
  }
}

async function checkMerged(apps, seen, baseline, config, send, log) {
  const byKey = new Map();
  const entries = [
    ...apps.filter(onGitHub).map((app) => ({ repo: app.repo, folder: app.name, project: repoTitle(app.repo, app.name), development: developmentSettings(app.dir)?.url })),
    ...config.extraRepos.map((repo) => ({ repo, folder: apps.find((app) => repoKey(app.repo) === repoKey(repo))?.name, project: repoTitle(repo, basename(repo)) })),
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
    const branch = await defaultBranchOf({ repo: entry.repo });
    if (!branch) {
      log(`merged: no default branch for ${key}`);
      continue;
    }
    let pulls;
    try {
      const out = await gh(
        { ghBin: config.ghBin, repo: entry.repo },
        ["pr", "list", "--state", "merged", "--base", branch, "--json", "number,title,body,headRefName,baseRefName,url,mergedAt,mergeCommit,files", "--limit", "30"],
      );
      pulls = JSON.parse(out);
    } catch (error) {
      log(`merged: gh failed for ${key}: ${error.message}`);
      continue;
    }
    for (const pull of pulls) {
      const mkey = `${key}:${pull.number}`;
      if (seen.merged[mkey]) continue;
      if (baseline || Date.parse(pull.mergedAt) < Date.parse(seen.since)) {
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
        development: entry.development,
        prNumber: pull.number,
        url: pull.url,
        mergedAt: pull.mergedAt,
        tickets: await Promise.all(ids.map((id) => mergedTicketInfo(config, entry.repo, pull, id))),
      });
      if (await send(entry.folder, embed)) seen.merged[mkey] = true;
    }
  }
}

async function checkReleases(apps, seen, now, baseline, send) {
  for (const app of apps) {
    for (const release of readReleases(app.dir).releases) {
      const key = `${app.name}:${release.version}:${release.at}`;
      if (seen.released[key] || release.status === "deploying") continue;
      if (baseline || release.status === "released") {
        seen.released[key] = true;
        continue;
      }
      const embed = release.status === "live" ? releasedEmbed(release, now()) : notLiveEmbed(release, { project: repoTitle(app.repo, app.name), now: now() });
      if (await send(app.name, embed)) seen.released[key] = true;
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
          if (await send(app.name, embed)) {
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
          if (await send(app.name, embed)) seen.uptime[key] = { fails: 0 };
        } else {
          seen.uptime[key] = { fails: 0 };
        }
      }
    }
  }
}

function matchApp(apps, key) {
  return apps.filter((app) => key === app.name || key.startsWith(`${app.name}-`)).sort((a, b) => b.name.length - a.name.length)[0];
}

function titleCase(words) {
  const flat = String(words).replace(/-+/g, " ").trim();
  return flat ? flat.charAt(0).toUpperCase() + flat.slice(1) : flat;
}

function alertSubject(apps, key) {
  const app = matchApp(apps, key);
  if (app) {
    const rest = key.slice(app.name.length).replace(/^-+/, "");
    return { folder: app.name, project: repoTitle(app.repo, app.name), subject: titleCase(rest || key) };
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
      const { folder, project, subject } = alertSubject(apps, key);
      const since = now().toISOString();
      const head = summary.trim();
      const sentence = detail ? `${head}\n${detail}`.trim() : head;
      if (await send(folder, downEmbed({ subject, project, since, sentence }, now()))) {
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
    const { folder, project, subject } = alertSubject(apps, key);
    if (await send(folder, backUpEmbed({ subject, project, downSince: entry.downSince, nowIso: now().toISOString() }, now()))) {
      delete seen.alertFiles[key];
    }
  }
}

export async function runOnce(config) {
  const now = config.now ?? (() => new Date());
  const log = config.log ?? ((line) => console.log(line));
  const seen = loadSeen(config.seenFile);
  const baseline = seen.initialized !== true;
  const apps = listApps(config.home);
  for (const app of apps) {
    const { problem } = loadLiveConfig(app.dir);
    if (problem) log(`alerts: ${problem}`);
  }
  seen.since ??= now().toISOString();
  let posted = 0;
  const send = async (folder, embed) => {
    const ok = await post(config, folder, embed, log);
    if (ok) posted += 1;
    return ok;
  };

  await checkBlocked(apps, seen, now, baseline, config, send);
  await checkHeldBugs(apps, seen, now, baseline, config, send);
  await checkBreakingStarts(apps, now, baseline, send);

  const at = now();
  if (seen.ghCheckedAt === undefined || at.getTime() - Date.parse(seen.ghCheckedAt) >= GH_INTERVAL_MS) {
    await checkMerged(apps, seen, baseline, config, send, log);
    seen.ghCheckedAt = at.toISOString();
  }

  await checkClones(apps, seen, now, baseline, send);
  await checkReleases(apps, seen, now, baseline, send);
  await checkUptime(apps, seen, now, baseline, config, send, log);
  await checkAlertFiles(apps, seen, now, baseline, config, send);

  if (baseline) seen.initialized = true;
  saveSeen(config.seenFile, seen);
  return `posted ${posted}, checked ${apps.length} apps`;
}
