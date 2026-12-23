import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSemver, repoWebUrl } from "../../orchestrator/lib/versions.mjs";
import { LOG, VERDICT_FILE, logAt, verdictPaths } from "../../sensors/lib/log.mjs";
import { oneSentence, titleOf } from "../../sensors/lib/tickets.mjs";
import { git, json, listApps, ticketFiles } from "./data.mjs";

const OLD_VERDICT = /^docs\/verdicts\/verdict-(.+)\.md$/;

function commitOf(line) {
  const [commit, at, ...subject] = line.split("|");
  return { commit, at, subject: subject.join("|") };
}

function landed(app, base, limit) {
  const out = git(app.repo, "log", base, "--first-parent", "-m", "--diff-filter=A", "--name-only", "-n", String(limit), "--format=%x00%H|%cI|%s", "--", "docs/work/*/4-test/verdict.md", "docs/verdicts/verdict-*.md");
  return out.split("\0").filter(Boolean).flatMap((block) => {
    const [head, ...files] = block.trim().split("\n");
    const ids = files.flatMap((file) => (file.match(VERDICT_FILE) ?? file.match(OLD_VERDICT))?.[1] ?? []);
    return ids.map((id) => ({ app, id, ...commitOf(head) }));
  });
}

function arrived(app, base, id) {
  const first = (...args) => git(app.repo, "log", base, "--first-parent", "-m", "--format=%H|%cI|%s", ...args).split("\n").filter(Boolean).at(-1);
  const line = first("--diff-filter=A", "--", ...verdictPaths(id)) ?? first(`-S## ${id}: `, "--", LOG);
  return line === undefined ? [] : [{ app, id, ...commitOf(line) }];
}

function finishedIn(app, limit) {
  const base = json(join(app.dir, "orchestrator.json"), {}).base ?? "main";
  const states = json(join(app.dir, "state.json"), {}).tickets ?? {};
  const log = logAt(app.repo, base);
  const judged = landed(app, base, limit);
  const seen = new Set(judged.map((item) => item.id));
  const onlyLogged = log.slice(0, limit).filter((one) => !seen.has(one.id)).flatMap((one) => arrived(app, base, one.id));
  const logged = new Map(log.map((one) => [one.id, one]));
  const found = [...judged, ...onlyLogged].map((item) => ({ ...item, entry: states[item.id], logged: logged.get(item.id) }));
  const known = new Set(found.map((item) => item.id));
  const onlyInState = Object.entries(states)
    .filter(([id, entry]) => entry.status === "merged" && entry.updatedAt && !known.has(id))
    .map(([id, entry]) => ({ app, id, at: entry.updatedAt, entry }));
  return [...found, ...onlyInState];
}

function versionOf(home, { app, id, commit }) {
  const tag = commit && git(app.repo, "tag", "--points-at", commit).split("\n").find((name) => parseSemver(name));
  if (tag) return tag.replace(/^v/, "");
  const waiting = json(join(home, "alerts.seen.json"), {}).versions?.[app.name]?.waiting ?? [];
  return waiting.find((version) => version.tickets?.some((ticket) => ticket.id === id))?.version;
}

function addressOf({ app, entry, logged, subject = "" }) {
  if (entry?.pr?.url) return entry.pr.url;
  const named = subject.match(/^Merge pull request #(\d+)|\(#(\d+)\)$/);
  const number = logged?.pr ?? named?.[1] ?? named?.[2];
  const origin = git(app.repo, "config", "--get", "remote.origin.url");
  return number && /github\.com[:/]/.test(origin) ? `${repoWebUrl(origin)}/pull/${number}` : undefined;
}

export function finished(home, limit = 10) {
  const newest = listApps(home)
    .flatMap((app) => finishedIn(app, limit))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, limit);
  return newest.map((item) => {
    const file = ticketFiles(item.app.repo)[item.id]?.file;
    const text = file ? readFileSync(file, "utf8") : "";
    const title = item.logged?.title ?? titleOf(text, item.id);
    return { project: item.app.title, id: item.id, title, sentence: item.logged?.sentence ?? (oneSentence(text) || title), at: new Date(item.at).toISOString(), version: versionOf(home, item), url: addressOf(item) };
  });
}
