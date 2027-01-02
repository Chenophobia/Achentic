import { ticketSummary, ticketTitle } from "./tickets.mjs";

export const RELEASE_KINDS = [["new", "New", "green"], ["improved", "Improved", "blue"], ["fixed", "Fixed", "amber"], ["removed", "Removed", "red"]];
export const isReleaseKind = (kind) => RELEASE_KINDS.some(([key]) => key === kind);

function historyWords(text) {
  return text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<https?:\/\/[^>]+>|https?:\/\/\S+/gi, "")
    .replace(/\(\s*(?:(?:[A-Z]+-\d+|#\d+)[\s,]*)+\)/g, "")
    .replace(/^\x60?[0-9a-f]{7,40}\x60?\s+/i, "")
    .replace(/\b[A-Z]+-\d+:\s*|#\d+\b/g, "")
    .replace(/\s+([.,;:])/g, "$1").replace(/\s{2,}/g, " ").trim();
}

function fromNotes(notes, groups) {
  let items = groups.get("");
  for (const raw of notes.split("\n")) {
    const line = raw.trim();
    const heading = /^#{1,6}\s+(.+?)\s*#*$/.exec(line)?.[1];
    if (heading) {
      items = groups.get(heading.toLowerCase().replace(/^what.s (new)$/, "$1"));
      continue;
    }
    if (!items || /^(?:\*\*)?(?:full changelog|all changes|merge pull request)\b/i.test(line)
        || /\bby @\S+ in\s+(?:https?:\/\/|#\d+)/i.test(line)) continue;
    const body = line.replace(/^(?:[-*+] |\d+\. )/, "");
    if (/^\[[^\]]+\]\(https?:\/\/github\.com\/[^/]+\/[^/]+\/(?:pull|commit)\/[^)]+\)(?:\s*\([^)]*\))?$/i.test(body)) continue;
    const words = historyWords(body);
    if (/^(?:\*\*)?(?:all changes|full changelog)\b/i.test(words)
        || /^(?:\*\*)?these notes cover everything since v?\d+\./i.test(words)
        || /^(?:bump|update|upgrade)\s+.+\s+from\s+`?v?\d+\.\S+\s+to\s+`?v?\d+\./i.test(words)) continue;
    if (!words || /^(?:small changes\.?$|(?:bump|update|upgrade|fix)\b.*\b(?:dependencies|dependabot|devdependencies|build tooling)\b|(?:build|chore|ci|docs|refactor|style|test)(?:\([^)]*\))?!?:|(?:merge|revert)\b.*\b(?:branch|commit|pull request)\b)/i.test(words)) continue;
    const [title, summary] = words.split(/ — (.*)/s);
    if (title) items.push({ title, summary });
  }
}

export function versionDetails(version, requests) {
  const groups = new Map([...RELEASE_KINDS.map(([kind]) => [kind, []]), ["", []]]);
  if (version.requests?.length) {
    const tickets = new Map(requests.map((one) => [one.id, one]));
    for (const id of version.requests) {
      const one = tickets.get(id);
      if (!one) continue;
      const title = historyWords(ticketTitle(one));
      const summary = historyWords(ticketSummary(one));
      if (title) groups.get(isReleaseKind(one.kind) ? one.kind : "").push({ title, summary });
      if (one.removed && one.kind !== "removed") {
        const removed = historyWords(one.removed);
        if (removed) groups.get("removed").push({ title: title || "App change", summary: removed });
      }
    }
  } else if (!Array.isArray(version.requests) && version.notes && version.notes !== "Installed version.") {
    fromNotes(version.notes, groups);
  }
  const entries = [...groups].filter(([, items]) => items.length);
  const noNotes = !version.notes?.trim() || version.notes === "Installed version.";
  return {
    entries,
    empty: entries.length ? undefined : noNotes && !version.requests?.length
      ? "No description from that time."
      : "Small changes inside. Nothing you would notice.",
  };
}
