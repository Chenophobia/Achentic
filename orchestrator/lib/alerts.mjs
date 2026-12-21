import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { defaultBranchOf, gh, quietGit } from "./gh.mjs";
import { repoTitle } from "./proc.mjs";

const GH_INTERVAL_MS = 5 * 60_000;
const TITLE_LIMIT = 80;
const MESSAGE_LIMIT = 1900;
const REASON_LINES = 3;
const REASON_CHARS = 300;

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

function headingOf(text) {
  return text.split("\n").find((line) => line.startsWith("# "))?.slice(2).trim();
}

function ticketTitle(repo, id) {
  const text = readJsonText(join(repo, "tickets", "ready", `${id}.md`));
  return (text && headingOf(text)) || id;
}

function readJsonText(file) {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

function truncate(text, limit) {
  const flat = String(text ?? "");
  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

function stamp(iso) {
  return `<t:${Math.floor(Date.parse(iso) / 1000)}:t>`;
}

function duration(fromIso, now) {
  const from = Date.parse(fromIso);
  if (Number.isNaN(from)) return "under a minute";
  const ms = Math.max(0, now.getTime() - from);
  return ms < 60_000 ? "under a minute" : `${Math.round(ms / 60_000)} min`;
}

function quote(text) {
  const capped = String(text ?? "").slice(0, REASON_CHARS);
  return capped
    .split("\n")
    .slice(0, REASON_LINES)
    .map((line) => `> ${line}`)
    .join("\n");
}

function cap(text) {
  return text.length > MESSAGE_LIMIT ? `${text.slice(0, MESSAGE_LIMIT)}…` : text;
}

function blockedMessage(config, b) {
  const lines = [
    `⛔ **Blocked · ${b.id}** ${truncate(b.title, TITLE_LIMIT)}`,
    `${b.project} · since ${stamp(b.since)} · attempt ${b.attempts} of ${config.maxAttempts}`,
  ];
  if (b.reason) lines.push(quote(b.reason));
  if (config.mcUrl) lines.push(`-# [Open in mission control](${config.mcUrl}/#${b.project})`);
  return cap(lines.join("\n"));
}

function mergedMessage(config, m) {
  const lines = [`✅ **Merged · ${m.project} #${m.prNumber}** into ${m.baseBranch}`];
  for (const ticket of m.tickets.slice(0, 10)) lines.push(`${ticket.id} ${truncate(ticket.title, TITLE_LIMIT)}`);
  if (m.tickets.length > 10) lines.push(`and ${m.tickets.length - 10} more`);
  const mc = config.mcUrl ? ` · [Mission control](${config.mcUrl}/#${m.project})` : "";
  lines.push(`-# [Pull request](${m.url})${mc}`);
  return cap(lines.join("\n"));
}

function downMessage(d) {
  const lines = [`🔴 **Down · ${d.subject}** ${d.shortTitle}`, `${d.project} · since ${stamp(d.since)}`];
  if (d.error) lines.push(quote(d.error));
  if (d.statusLink) lines.push(`-# [Status page](${d.statusLink})`);
  return cap(lines.join("\n"));
}

function backUpMessage(b) {
  return cap([`🟢 **Back up · ${b.subject}**`, `${b.project} · down for ${duration(b.downSince, b.now)}`].join("\n"));
}

async function post(config, content, log) {
  if (config.discordUrl === undefined || config.discordUrl === "") {
    log(`would post:\n${content}`);
    return true;
  }
  try {
    const response = await fetch(config.discordUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "Achentic", content, allowed_mentions: { parse: [] }, flags: 4 }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      log(`post failed: Discord answered ${response.status}`);
      return false;
    }
    log(`posted: ${content.split("\n")[0]}`);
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
        content: blockedMessage(config, {
          id,
          title: ticketTitle(app.repo, id),
          project,
          since: seen.blockedPending[key].since,
          attempts: entry.attempts ?? config.maxAttempts,
          reason: entry.reason ?? "",
        }),
      });
    }
  }
  for (const key of Object.keys(seen.blockedPending)) {
    if (!active.has(key)) delete seen.blockedPending[key];
  }
  return Promise.all(work.map(async (item) => {
    if (await send(item.content)) seen.blockedPosted[item.postedKey] = true;
  }));
}

function ticketIds(pull) {
  const head = String(pull.headRefName ?? "").match(/^agent\/([A-Z][A-Z0-9]*-\d+)$/);
  if (head) return [head[1]];
  const found = String(pull.title ?? "").match(/\b[A-Z][A-Z0-9]*-\d+\b/g);
  return found ? [...new Set(found)] : [];
}

function mergedTitle(repo, pull, id) {
  const oid = pull.mergeCommit?.oid;
  if (oid) {
    const text = quietGit(repo, "show", `${oid}:tickets/ready/${id}.md`);
    const heading = text && headingOf(text);
    if (heading) return heading;
  }
  const fromTitle = String(pull.title ?? "").match(new RegExp(`${id}:\\s*(.+)`));
  return fromTitle ? fromTitle[1].trim() : id;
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
      const content = mergedMessage(config, {
        project: entry.project,
        prNumber: pull.number,
        baseBranch: pull.baseRefName ?? branch,
        url: pull.url,
        tickets: ids.map((id) => ({ id, title: mergedTitle(entry.repo, pull, id) })),
      });
      if (await send(content)) seen.merged[mkey] = true;
    }
  }
}

function downSinceFrom(beats, fallback) {
  let since = fallback;
  for (let index = beats.length - 1; index >= 0; index -= 1) {
    if (beats[index].status === 1) break;
    if (beats[index].time) since = new Date(beats[index].time).toISOString();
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
          const content = downMessage({ subject: name, shortTitle: "not answering", project, since: downSince, error: latest.msg ?? "", statusLink: `${base}/status/${slug}` });
          if (await send(content)) {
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
          if (await send(backUpMessage({ subject: name, project, downSince: entry.downSince, now: now() }))) seen.uptime[key] = { fails: 0 };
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
    const content = readJsonText(join(dir, file));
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
      const app = matchApp(apps, key);
      const subject = app ? repoTitle(app.repo, app.name) : key;
      const since = now().toISOString();
      if (await send(downMessage({ subject, shortTitle: summary, project: subject, since, error: detail }))) {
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
    const app = matchApp(apps, key);
    const subject = app ? repoTitle(app.repo, app.name) : key;
    if (await send(backUpMessage({ subject, project: subject, downSince: entry.downSince, now: now() }))) {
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
  const send = async (content) => {
    const ok = await post(config, content, log);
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
