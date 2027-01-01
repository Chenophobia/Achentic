import { join } from "node:path";
import { readText } from "../../orchestrator/lib/proc.mjs";
import { goodVersions, readReleases, versionTags } from "../../orchestrator/lib/versions.mjs";
import { LOG, VERDICT_FILE, hasMoved, logAt, verdictPaths } from "../../sensors/lib/log.mjs";
import { oneSentence, titleOf } from "../../sensors/lib/tickets.mjs";
import { closedLine, entriesOf, git, json, listApps, prOf, ticketFiles } from "./data.mjs";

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
  const line = first("--diff-filter=A", "--", ...verdictPaths(id)) ?? (hasMoved(app.repo) ? closedLine(app, base, id) : first(`-S## ${id}: `, "--", LOG));
  return line === undefined ? [] : [{ app, id, ...commitOf(line) }];
}

function finishedIn(app, limit) {
  const base = json(join(app.dir, "orchestrator.json"), {}).base ?? "main";
  const states = json(join(app.dir, "state.json"), {}).tickets ?? {};
  const log = entriesOf(app, logAt(app.repo, base));
  const judged = landed(app, base, limit);
  const seen = new Set(judged.map((item) => item.id));
  const onlyLogged = log.slice(0, limit).filter((one) => !seen.has(one.id)).flatMap((one) => arrived(app, base, one.id));
  const logged = new Map(log.map((one) => [one.id, one]));
  const found = [...judged, ...onlyLogged].map((item) => ({ ...item, entry: states[item.id], logged: logged.get(item.id) }));
  const known = new Set(found.map((item) => item.id));
  const onlyInState = Object.entries(states)
    .filter(([id, entry]) => entry.status === "merged" && entry.updatedAt && !known.has(id))
    .map(([id, entry]) => ({ app, id, entry }));
  return [...found, ...onlyInState].map((item) => ({ ...item, at: item.entry?.mergedAt ?? item.at ?? item.entry.updatedAt }));
}

function versionOf({ app, id, commit }) {
  const records = readReleases(app.dir);
  const recorded = records.releases.find((one) => (one.status === "live" || one.status === "released") && one.changes.includes(id));
  if (recorded || !commit) return recorded?.version;
  const holding = new Set(git(app.repo, "tag", "--contains", commit).split("\n"));
  return goodVersions(versionTags(app.repo), records).findLast((one) => holding.has(one.tag))?.version;
}

export function finished(home, limit = 10) {
  const newest = listApps(home)
    .flatMap((app) => finishedIn(app, limit))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, limit);
  return newest.map((item) => {
    const file = ticketFiles(item.app.repo)[item.id]?.file;
    const text = file ? (readText(file) ?? "") : "";
    const title = item.logged?.title ?? titleOf(text, item.id);
    return { project: item.app.title, id: item.id, title, sentence: item.logged?.sentence ?? (oneSentence(text) || title), at: new Date(item.at).toISOString(), version: versionOf(item), url: prOf(item.app, item.entry, item.logged, item.subject)?.url };
  });
}
