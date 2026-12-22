import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { defaultBranchOf, gh, quietGit } from "./gh.mjs";
import { repoTitle } from "./proc.mjs";

const GH_INTERVAL_MS = 5 * 60_000;
const FIELD_LIMIT = 300;
const TITLE_LIMIT = 256;
const SHORT_LIMIT = 40;
const SENTENCE_LIMIT = 200;
const RED = 15026253;
const GREEN = 3187820;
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

function firstSentence(text) {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  const match = flat.match(/^(.*?[.!?])(\s|$)/);
  return (match ? match[1] : flat).trim();
}

function stripAttribution(text) {
  return String(text ?? "").replace(/^\s*[A-Z][A-Za-z]+(?:\s+on\s+\d{4}-\d{2}-\d{2})?:\s*/, "");
}

function mergedSentence(text) {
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

function wideField(value) {
  return { name: ZWSP, value: clip(value, FIELD_LIMIT), inline: false };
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
  const found = String(pull.title ?? "").match(/\b[A-Z][A-Z0-9]*-\d+\b/g);
  return found ? [...new Set(found)] : [];
}

function mergedTicketInfo(repo, pull, id) {
  const oid = pull.mergeCommit?.oid;
  const text = oid ? quietGit(repo, "show", `${oid}:tickets/ready/${id}.md`) : undefined;
  if (text) return { id, shortName: shortNameOf(text, id), sentence: mergedSentence(text) || shortNameOf(text, id) };
  const fromTitle = String(pull.title ?? "").match(new RegExp(`${id}:\\s*(.+)`));
  const name = fromTitle ? fromTitle[1].trim() : id;
  return { id, shortName: cutWords(name), sentence: name };
}

async function checkMerged(apps, seen, baseline, config, send, log) {
  const byKey = new Map();
  const entries = [
    ...apps.map((app) => ({ repo: app.repo, project: repoTitle(app.repo, app.name) })),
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
      const out = await gh(
        { ghBin: config.ghBin, repo: entry.repo },
        ["pr", "list", "--state", "merged", "--base", branch, "--json", "number,title,headRefName,baseRefName,url,mergedAt,mergeCommit", "--limit", "30"],
      );
      pulls = JSON.parse(out);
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
        tickets: ids.map((id) => mergedTicketInfo(entry.repo, pull, id)),
      });
      if (await send(embed)) seen.merged[mkey] = true;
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

export async function runOnce(config) {
  const now = config.now ?? (() => new Date());
  const log = config.log ?? ((line) => console.log(line));
  const seen = loadSeen(config.seenFile);
  const baseline = seen.initialized !== true;
  const apps = listApps(config.home);
  let posted = 0;
  const send = async (embed) => {
    const ok = await post(config, embed, log);
    if (ok) posted += 1;
    return ok;
  };

  await checkBlocked(apps, seen, now, baseline, config, send);

  const at = now();
  if (seen.ghCheckedAt === undefined || at.getTime() - Date.parse(seen.ghCheckedAt) >= GH_INTERVAL_MS) {
    await checkMerged(apps, seen, baseline, config, send, log);
    seen.ghCheckedAt = at.toISOString();
  }

  await checkUptime(apps, seen, now, baseline, config, send, log);
  await checkAlertFiles(apps, seen, now, baseline, config, send);

  if (baseline) seen.initialized = true;
  saveSeen(config.seenFile, seen);
  return `posted ${posted}, checked ${apps.length} apps`;
}
