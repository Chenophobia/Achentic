#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { waitKey } from "../../../orchestrator/lib/waits.mjs";
import { withEntries } from "../../../sensors/lib/log.mjs";
import { needsFrom } from "../../../sensors/lib/tickets.mjs";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function put(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function ago(ms) {
  return new Date(Date.now() - ms).toISOString();
}

function ticketText(title, extra = "") {
  return `# ${title}\n\n## Goal\n${title}, for the person using the app.\n\n## Done-check (must be able to pass or fail)\nSeen working on the running app.\n${extra}`;
}

function row(type, at, content, extra = {}) {
  return JSON.stringify({ type, timestamp: at, message: { role: type, content, ...extra } });
}

function use(at, name, input, id) {
  return row("assistant", at, [{ type: "tool_use", id, name, input }], { model: "claude-sonnet-5" });
}

function result(at, id) {
  return row("user", at, [{ type: "tool_result", tool_use_id: id, content: "done" }]);
}

function transcript(claudeHome, cwd, session, rows, helpers = []) {
  const project = join(claudeHome, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));
  put(join(project, `${session}.jsonl`), `${rows.join("\n")}\n`);
  helpers.forEach((helper, index) => {
    put(join(project, session, "subagents", `agent-a${index + 1}.jsonl`), `${helper.rows.join("\n")}\n`);
    put(join(project, session, "subagents", `agent-a${index + 1}.meta.json`), JSON.stringify({ description: helper.description, agentType: helper.kind }));
  });
}

function initRepo(repo) {
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "demo");
  git(repo, "config", "user.email", "demo@localhost");
  git(repo, "config", "commit.gpgsign", "false");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
}

function branchWith(repo, id, files) {
  git(repo, "switch", "-q", "-c", `agent/${id}`);
  for (const [path, text] of Object.entries(files)) put(join(repo, "docs/work", id, path), text);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", `${id} work`);
  git(repo, "switch", "-q", "main");
}

function decisionLog(merged) {
  const days = { "LJA-1": 6, "LJA-3": 5, "LJA-4": 3, "LJA-6": 2, "LJA-15": 1, "LJA-16": 8 };
  return withEntries(undefined, Object.entries(merged).map(([id, title]) => ({
    id,
    title,
    date: ago(days[id] * DAY).slice(0, 10),
    change: id === "LJA-1" ? "new" : "fixed",
    pr: id === "LJA-1" ? 12 : undefined,
    sentence: `${title} now works in the app, for the person using it.`,
    decided: id === "LJA-1" ? ["A round runs against the clock.", "Every missed character is named at the end.", "Closing the app keeps the round."] : ["It passed its review."],
  })));
}

function releasedAt(repo, tag, log) {
  put(join(repo, "docs/ADR.md"), log);
  git(repo, "add", "docs/ADR.md");
  git(repo, "tag", tag, git(repo, "commit-tree", git(repo, "write-tree"), "-m", tag));
  git(repo, "reset", "-q", "--hard");
}

const AUDIO_WAITS = `
Depends on: LJA-7, LJA-10
Needs from LJA-7: the cards of an imported deck, because the sound files come with them.
Needs from LJA-10: the colours of the dark screen, for the play button.
Not waiting for LJA-9: the furigana setting and the play button are two separate parts of a card.
`;

function learnJapanese(root, home, claudeHome) {
  const repo = join(root, "work/learn-japanese");
  const dir = join(home, "learn-japanese");
  const merged = { "LJA-1": "Kana drill", "LJA-3": "Card editor", "LJA-4": "Daily goal", "LJA-6": "Keyboard shortcuts", "LJA-15": "Export deck as PDF", "LJA-16": "Offline review mode" };
  const ready = {
    "LJA-2": "Review queue with FSRS",
    "LJA-5": "Daily streak stats",
    "LJA-7": "Deck import from Anki (.apkg)",
    "LJA-8": "Kanji stroke order view with a per-radical breakdown so beginners can trace every stroke correctly",
    "LJA-9": "Furigana toggle on review cards",
    "LJA-10": "Dark mode",
    "LJA-14": "Search across decks",
  };
  put(join(repo, "docs/ADR.md"), decisionLog(merged));
  put(join(repo, "scripts/docs-standard.json"), JSON.stringify({ pages: [], ignore: ["docs/ADR.md"] }));
  for (const [id, title] of Object.entries(ready)) put(join(repo, "tickets/ready", `${id}.md`), ticketText(title));
  const audio = ticketText("Audio for vocabulary cards", AUDIO_WAITS);
  const key = (on) => waitKey(audio, ticketText(ready[on]), needsFrom(audio)[on]);
  put(join(repo, "tickets/ready/LJA-11.md"), audio);
  put(join(dir, "waits.json"), JSON.stringify({
    "LJA-11>LJA-7": { key: key("LJA-7"), answer: "needed", reason: "Without an imported deck there is no sound to play." },
    "LJA-11>LJA-10": { key: key("LJA-10"), answer: "part", part: "the names of the colours", reason: "The button only has to know what the colours are called." },
  }));
  put(join(repo, "tickets/rejected/LJA-12.md"), ticketText("Leaderboard"));
  put(join(repo, "tickets/LJA-13.md"), ticketText("First prototype"));
  initRepo(repo);
  branchWith(repo, "LJA-2", {
    "2-design/design.md": "Chose ts-fsrs behind a thin scheduler module; card state stays in the existing schema.\n",
    "3-build/report.md": "Added the scheduler and wired the review queue to it. 14 files touched.\n",
    "4-test/gates.txt": "$ sh scripts/gates.sh\ngate: typecheck (strict)\ngate: lint and format\ngate: no comments\ngate: unused files, exports and dependencies\ngate: duplication\ngate: tests\n212 tests passed\ngates: ok\n\nexit 0\n",
    "4-test/check.txt": "$ node tools/verify/drive.mjs all\n[auth] PASS\n[review] PASS\ndrive: 2 flow(s) passed\n\nexit 0\n",
    "4-test/verdict.md": "Due cards come back on schedule. Two minor notes: the empty state is plain, and the due count lags one refresh.\n\nCHECK done-check 1: PASS - a card rated Good came back on its due day\nCHECK done-check 2: N/A - the empty queue could not be reached with a fresh user\nCHECK typing: PASS - no assertion or any added\nCHECK comments: PASS - none added\nCHECK subtract: PASS - the hand-rolled interval table was deleted\nCHECK lean: PASS - nothing repeats the old scheduler\nCHECK notes: PASS - the report matches the diff\nVERDICT: PASS+NOTES\n",
  });
  branchWith(repo, "LJA-5", {
    "2-design/design.md":
      "Streak is derived from the review log, no new table.\n\nFound: the review log already carries one row per session, with its date and whether the day's goal was met; a streak is just the longest run of met days ending today or yesterday.\n\nShapes considered: a stored counter updated on each review (fast to read, drifts if a day is edited or backfilled later); a derived value recomputed from the log each time it is shown (always correct, cheap enough at this log size, no migration).\n\nChosen: derived, for the reason above.\n\nFiles expected to touch: src/shared/streak.ts, src/pages/Stats.tsx.\n\nRisks: a user who reviews past midnight in their own timezone could see a day's streak drop a day early; out of scope for this ticket.\n\nNothing else changes.\n",
    "3-build/report.md": "Stats page shows the streak.\n",
    "4-test/gates.txt": "$ sh scripts/gates.sh\ngate: typecheck (strict)\ngate: lint and format\ngate: no comments\ngate: unused files, exports and dependencies\ngate: duplication\ngate: tests\nknip: unused export streakFor in src/shared/streak.ts\n\nexit 1\n",
    "4-test/check.txt": "$ node tools/verify/drive.mjs all\n[loading-1440] PASS\n[arrival-1440] PASS\n[tabs-1440] PASS\n[done-1440] PASS\n[overview-1440] PASS\n[ticket-1440] PASS\n[idea-1440] PASS\n[run-state-1440] PASS\n[live-log-1440] PASS\n[merging-1440] PASS\ndrive: 10 flow(s) passed\n\nexit 0\n",
    "4-test/verdict.md": [
      "Everything in the ticket's own list was checked against the running app, card by card.",
      "",
      "CHECK done-check 1: PASS - kana drill opens from the practice menu and starts a timed round",
      "CHECK done-check 2: PASS - a correct answer advances to the next card within one frame",
      "CHECK done-check 3: PASS - a wrong answer shows the right reading before moving on",
      "CHECK done-check 4: PASS - the round ends with a score screen naming every missed kana",
      "CHECK done-check 5: PASS - closing mid-round and reopening resumes the same deck",
      "CHECK done-check 6: N/A - no offline mode exists yet for this ticket to touch",
      "CHECK done-check 7: PASS - the longest-running check: a fresh account with no history starts its first drill, misses six of the forty kana offered across two full passes of the deck, sees each missed character highlighted with its correct reading directly beneath the prompt, and on a third pass answers every one of those six correctly before the round is allowed to end and the score screen appears",
      "CHECK done-check 8: PASS - the score screen's share button copies a plain-text summary",
      "CHECK done-check 9: PASS - a screen reader announces the correct or incorrect state",
      "CHECK done-check 10: PASS - the deck switch preserves kana-only filtering",
      "CHECK typing: PASS - no new any, every prop typed",
      "CHECK comments: PASS - none added",
      "CHECK subtract: PASS - the old flashcard timer util was deleted, this reuses the shared one",
      "CHECK lean: PASS - no duplicate state between the drill and the score screen",
      "CHECK notes: PASS - the report matches the diff",
      "CHECK docs: N/A - no public API changed",
      "VERDICT: FAIL",
      "",
    ].join("\n"),
  });
  branchWith(repo, "LJA-9", { "2-design/design.md": "One setting, read by the card face; no schema change.\n" });
  const { "LJA-6": _, "LJA-15": __, ...released } = merged;
  releasedAt(repo, "v1.2.0", decisionLog(released));
  releasedAt(repo, "v1.3.0", decisionLog({ ...released, "LJA-6": merged["LJA-6"] }));
  put(join(dir, "releases.json"), JSON.stringify({ releases: [{ version: "1.3.0", status: "failed", changes: ["LJA-6"] }] }));
  put(join(dir, "live.json"), JSON.stringify({ name: "Learn Japanese", commit: ["false"], url: "http://127.0.0.1:9/", deploy: ["false"] }));
  git(repo, "remote", "add", "origin", "git@github.com:demo/Learn-Japanese-Anki.git");

  put(join(dir, "repo"), repo);
  put(join(dir, "descriptions/LJA-1.md"), ticketText("Kana drill"));
  put(join(dir, "lock/pid"), String(process.pid));
  put(join(dir, "orchestrator.json"), JSON.stringify({ base: "main", gates: "npm run gates" }));
  put(join(dir, "state.json"), JSON.stringify({
    tickets: {
      "LJA-1": { status: "merged", pr: { number: 12, url: "https://github.com/demo/Learn-Japanese-Anki/pull/12" } },
      "LJA-2": { status: "review", branch: "agent/LJA-2", verdict: "PASS+NOTES", attempts: 1 },
      "LJA-5": { status: "blocked", branch: "agent/LJA-5", attempts: 3, reason: "Gates failed three times: knip found an unused export\nknip: unused export streakFor in src/shared/streak.ts" },
      "LJA-12": { status: "rejected" },
    },
    days: {},
  }));
  put(join(dir, "inbox", `${Date.now() - 20 * MIN}-export-progress-as-csv.md`), ticketText("Export progress as CSV", "\nDepends on: LJA-11\nNeeds from LJA-11: the number of times a card's sound was played, for the last column.\n"));

  const runs = [];
  const run = (msAgo, ticket, role, attempt, costUsd, extra = {}) => runs.push({ at: ago(msAgo), ticket, role, attempt, model: role === "verifier" ? "opus" : "sonnet", effort: "medium", ok: true, costUsd, wallMs: 14 * MIN, ...extra });
  run(6 * DAY, "LJA-1", "builder", 1, 3.1);
  run(6 * DAY - HOUR, "LJA-1", "verifier", 1, 1.2, { verdict: "PASS" });
  run(5 * DAY, "LJA-3", "builder", 1, 5.4);
  run(5 * DAY - HOUR, "LJA-3", "verifier", 1, 1.6, { verdict: "PASS" });
  run(3 * DAY, "LJA-4", "builder", 1, 2.2);
  run(3 * DAY - HOUR, "LJA-4", "verifier", 1, 0.9, { verdict: "PASS" });
  run(2 * DAY, "LJA-6", "builder", 1, 4.4);
  run(2 * DAY - HOUR, "LJA-6", "verifier", 1, 1.3, { verdict: "PASS" });
  run(5 * HOUR, "LJA-5", "builder", 1, 4.9);
  run(4 * HOUR, "LJA-5", "builder", 2, 4.6);
  run(3 * HOUR, "LJA-5", "builder", 3, 4.8, { ok: false });
  run(100 * MIN, "LJA-2", "builder", 1, 7.5, { wallMs: 21 * MIN });
  run(70 * MIN, "LJA-2", "verifier", 1, 2.81, { verdict: "PASS+NOTES", wallMs: 11 * MIN });
  run(40 * MIN, "LJA-8", "builder", 1, 7.89, { cwd: join(dir, "worktrees/LJA-8") });
  run(50 * MIN, "LJA-14", "builder", 1, 3.6, { cwd: join(dir, "worktrees/LJA-14") });
  run(1 * DAY, "LJA-15", "builder", 1, 4.0);
  run(1 * DAY - HOUR, "LJA-15", "verifier", 1, 1.1, { verdict: "PASS" });
  run(8 * DAY, "LJA-16", "builder", 1, 3.3);
  run(8 * DAY - HOUR, "LJA-16", "verifier", 1, 1.0, { verdict: "PASS" });
  put(join(dir, "runs.jsonl"), `${runs.map((one) => JSON.stringify(one)).join("\n")}\n`);

  const log = [];
  const say = (msAgo, text) => log.push(`${ago(msAgo)} ${text}`);
  for (const [id, days] of [["LJA-1", 6], ["LJA-3", 5], ["LJA-4", 3], ["LJA-6", 2], ["LJA-16", 8], ["LJA-15", 1]]) {
    say(days * DAY, `${id} ${merged[id]}: started: Branch agent/${id}`);
    say(days * DAY - 2 * HOUR, `${id} ${merged[id]}: merged (PASS)`);
  }
  say(5 * HOUR, "LJA-5 Daily streak stats: started: Branch agent/LJA-5");
  say(5 * HOUR - 20 * MIN, "LJA-5 Daily streak stats: attempt 1 · gates failed, sent back to the builder");
  say(4 * HOUR - 20 * MIN, "LJA-5 Daily streak stats: attempt 2 · gates failed, sent back to the builder");
  say(3 * HOUR - 20 * MIN, "LJA-5 Daily streak stats: attempt 3 · gates failed");
  say(3 * HOUR - 21 * MIN, "LJA-5 Daily streak stats: blocked: Gates failed three times: knip found an unused export");
  say(2 * HOUR, "LJA-2 Review queue with FSRS: started: Branch agent/LJA-2");
  say(95 * MIN, "LJA-2 Review queue with FSRS: attempt 1 · branch checks passed");
  say(90 * MIN, "LJA-2 Review queue with FSRS: attempt 1 · gates passed");
  say(85 * MIN, "LJA-2 Review queue with FSRS: attempt 1 · check passed");
  say(70 * MIN, "LJA-2 Review queue with FSRS: ready to merge (PASS+NOTES)");
  say(65 * MIN, "sensor: ok");
  say(60 * MIN, "LJA-14 Search across decks: started: Branch agent/LJA-14");
  say(48 * MIN, "LJA-8 Kanji stroke order view with a per-radical breakdown so beginners can trace every stroke correctly: started: Branch agent/LJA-8");
  say(22 * MIN, "LJA-9 Furigana toggle on review cards: started: Branch agent/LJA-9");
  say(14 * MIN, "LJA-7 Deck import from Anki (.apkg): started: Branch agent/LJA-7");
  say(12 * MIN, "LJA-14 Search across decks: attempt 1 · branch checks passed");
  say(11 * MIN, "LJA-14 Search across decks: attempt 1 · gates passed");
  say(9 * MIN, "LJA-14 Search across decks: attempt 1 · check passed");
  say(6 * MIN, "sensor errors: ok");
  say(3 * MIN, "LJA-8 Kanji stroke order view with a per-radical breakdown so beginners can trace every stroke correctly: attempt 1 · branch checks passed");
  put(join(dir, "orchestrator.log"), `${log.join("\n")}\n`);

  put(join(dir, "logs/LJA-1-builder-1.json"), JSON.stringify({ modelUsage: { "claude-opus-5-6[1m]": { costUSD: 2.4 }, "claude-sonnet-5-6": { costUSD: 0.7 } } }));
  put(join(dir, "logs/LJA-1-verifier-1.json"), JSON.stringify({ modelUsage: { "claude-opus-5-6": { costUSD: 1.2 } } }));
  put(join(dir, "logs/LJA-2-builder-1.json"), JSON.stringify({ result: "Added the scheduler and wired the review queue to it.", session_id: "lja2-build" }));
  put(join(dir, "logs/LJA-2-verifier-1.json"), JSON.stringify({ result: "Due cards come back on schedule.\n\nVERDICT: PASS+NOTES", session_id: "lja2-verify" }));
  put(join(dir, "logs/LJA-8-builder-1.json"), JSON.stringify({ result: "Stroke order view built.", session_id: "lja8-build" }));
  put(join(dir, "logs/LJA-14-builder-1.json"), JSON.stringify({ result: "Search built.", session_id: "lja14-build" }));
  const twoModels = JSON.stringify({ modelUsage: { "claude-opus-5-6[1m]": { costUSD: 2.4 }, "claude-sonnet-5-6": { costUSD: 0.7 } } });
  for (const attempt of [1, 2, 3]) put(join(dir, `logs/LJA-5-builder-${attempt}.json`), twoModels);
  put(join(dir, "logs/LJA-5-gates.txt"), "knip: unused export streakFor in src/shared/streak.ts\n");

  const then = ago(100 * MIN);
  transcript(claudeHome, repo, "lja2-build", [
    row("user", then, "<command-name>/pstack:poteto-mode</command-name> Implement the ticket"),
    use(then, "Read", { file_path: "/x/pstack/1.0/skills/poteto-mode/playbooks/feature.md" }),
    use(then, "Skill", { skill: "architect" }),
    use(then, "Agent", { description: "Explore the review queue", subagent_type: "Explore", model: "haiku" }, "t1"),
    result(then, "t1"),
    use(then, "Edit", { file_path: `${repo}/src/server/scheduler.ts` }),
    use(then, "Edit", { file_path: `${repo}/src/server/routes/review.ts` }),
    use(then, "Bash", { command: "npm test -- scheduler" }),
    use(then, "Bash", { command: "npm run gates" }),
  ], [{ description: "Explore the review queue", kind: "Explore", rows: [use(then, "Grep", { pattern: "dueAt" })] }]);
  transcript(claudeHome, repo, "lja2-verify", [row("user", ago(80 * MIN), "Judge the branch"), use(ago(80 * MIN), "Skill", { skill: "interrogate" }), use(ago(75 * MIN), "Bash", { command: "node tools/verify/drive.mjs all" })]);
  transcript(claudeHome, repo, "lja8-build", [row("user", ago(45 * MIN), "Implement the ticket"), use(ago(40 * MIN), "Edit", { file_path: `${join(dir, "worktrees/LJA-8")}/src/client/components/StrokeOrder.tsx` }), use(ago(38 * MIN), "Bash", { command: "npm run gates" })]);
  transcript(claudeHome, repo, "lja14-build", [row("user", ago(55 * MIN), "Implement the ticket"), use(ago(50 * MIN), "Edit", { file_path: `${join(dir, "worktrees/LJA-14")}/src/server/routes/search.ts` })]);

  const now = ago(20_000);
  const live = (id, session, rows, helpers) => {
    const tree = join(dir, "worktrees", id);
    mkdirSync(tree, { recursive: true });
    transcript(claudeHome, tree, session, rows, helpers);
    return tree;
  };
  const tree7 = live("LJA-7", "lja7-live", [
    row("user", now, "<command-name>/pstack:poteto-mode</command-name> Implement the ticket"),
    use(now, "Agent", { description: "Explore how decks are stored", subagent_type: "Explore" }, "a1"),
    use(now, "Agent", { description: "Plan the importer", subagent_type: "Plan" }, "a2"),
    use(now, "Read", { file_path: "docs/react-rebuild/feature-inventory.md" }, "a3"),
    row("user", now, [{ type: "tool_result", tool_use_id: "a3", content: "FILE BODY: export const DECK_SCHEMA = 'LEAK-CANARY-7 this tool output must never surface in a step';" }]),
  ], [
    { description: "Explore how decks are stored", kind: "Explore", rows: [use(now, "Grep", { pattern: "decks" })] },
    { description: "Plan the importer", kind: "Plan", rows: [use(now, "Read", { file_path: "src/server/db/schema.ts" })] },
  ]);
  const tree9 = live("LJA-9", "lja9-live", [
    row("user", now, "Implement the ticket"),
    use(now, "Agent", { description: "Build the toggle component", subagent_type: "general-purpose" }, "b1"),
    use(now, "Agent", { description: "Write tests for the setting", subagent_type: "general-purpose" }, "b2"),
    use(now, "Edit", { file_path: "PLACEHOLDER/src/server/routes/settings.ts" }),
    use(now, "Bash", { command: "npm test -- settings" }),
  ], [
    { description: "Build the toggle component", kind: "general-purpose", rows: [use(now, "Edit", { file_path: "PLACEHOLDER/src/client/components/FuriganaToggle.tsx" })] },
    { description: "Write tests for the setting", kind: "general-purpose", rows: [use(now, "Write", { file_path: "PLACEHOLDER/test/server/settings.test.ts" })] },
  ]);
  const fix = (file) => writeFileSync(file, readText(file).replaceAll("PLACEHOLDER", tree9));
  walk(join(claudeHome, "projects", tree9.replace(/[^a-zA-Z0-9]/g, "-"))).forEach(fix);
  live("LJA-8", "lja8-live", [row("user", ago(4 * MIN), "wait")]);
  live("LJA-14", "lja14-verify", [row("user", now, "Judge the branch"), use(now, "Bash", { command: "node tools/verify/drive.mjs review" })]);
  return { repo, dir, trees: [tree7, tree9] };
}

function readText(file) {
  return readFileSync(file, "utf8");
}

function walk(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(folder, entry.name)) : [join(folder, entry.name)]));
}

function achentic(root, home) {
  const repo = join(root, "work/achentic-tools");
  const dir = join(home, "achentic-tools");
  put(join(repo, "tickets/ready/AT-1.md"), ticketText("Declare agent roles in the orchestrator"));
  put(join(repo, "tickets/ready/AT-2.md"), ticketText("Mission control redesign"));
  put(join(repo, "tickets/ready/AT-3.md"), ticketText("Add project cost totals to mission control"));
  put(join(repo, "tickets/ready/AT-4.md"), ticketText("Retry a failed pull request check automatically"));
  put(join(repo, "docs/work/AT-1/4-test/verdict.md"), "Fine.\n\nVERDICT: PASS\n");
  put(join(repo, "docs/work/AT-3/4-test/verdict.md"), "Fine.\n\nVERDICT: PASS\n");
  initRepo(repo);
  put(join(dir, "repo"), repo);
  put(join(dir, "orchestrator.json"), JSON.stringify({ base: "main", gates: "npm run gates", merge: "pr" }));
  put(join(dir, "state.json"), JSON.stringify({
    tickets: {
      "AT-4": { status: "merging", branch: "agent/AT-4", attempts: 1, pr: { number: 42, url: "https://github.com/demo/achentic-tools/pull/42" } },
    },
    days: {},
  }));
  put(join(dir, "runs.jsonl"), `${[
    { at: ago(4 * DAY), ticket: "AT-1", role: "builder", attempt: 1, model: "sonnet", effort: "medium", ok: true, costUsd: 6.2, wallMs: 30 * MIN },
    { at: ago(4 * DAY - HOUR), ticket: "AT-1", role: "verifier", attempt: 1, model: "opus", effort: "medium", ok: true, costUsd: 3.05, verdict: "PASS" },
    { at: ago(1 * DAY), ticket: "AT-3", role: "builder", attempt: 1, model: "sonnet", effort: "medium", ok: true, costUsd: 5.1, wallMs: 25 * MIN },
    { at: ago(1 * DAY - HOUR), ticket: "AT-3", role: "verifier", attempt: 1, model: "opus", effort: "medium", ok: true, costUsd: 2.4, verdict: "PASS" },
  ].map((one) => JSON.stringify(one)).join("\n")}\n`);
  put(join(dir, "orchestrator.log"), `${ago(4 * DAY)} AT-1 Declare agent roles in the orchestrator: started: Branch agent/AT-1\n${ago(4 * DAY - 2 * HOUR)} AT-1 Declare agent roles in the orchestrator: merged (PASS)\n${ago(1 * DAY)} AT-3 Add project cost totals to mission control: started: Branch agent/AT-3\n${ago(1 * DAY - 2 * HOUR)} AT-3 Add project cost totals to mission control: merged (PASS)\n`);
}

export function buildDemoHome(root) {
  const home = join(root, "home");
  const claudeHome = join(root, "claude");
  const made = learnJapanese(root, home, claudeHome);
  achentic(root, home);
  return { home, claudeHome, lockDir: join(made.dir, "lock"), monitoringFile: join(made.dir, "monitoring.json") };
}

export function demoMachineReport() {
  const at = new Date().toISOString();
  return {
    platform: "win32",
    sessions: [
      { id: "s1", project: "space-game", title: "Add a jump to the player ship", model: "claude-opus-5-5", state: "working", lastAt: at, last: { at, tool: "Bash", text: "UnrealEditor-Cmd.exe Game.uproject -run=tests" }, helpers: [{ description: "Model the ship", kind: "general-purpose", state: "working", lastAt: at, last: { at, tool: "Bash", text: "blender.exe --background --python ship.py" } }] },
      { id: "s2", project: "learn-japanese", title: "Look at why the import is slow", model: "claude-sonnet-5", state: "working", lastAt: at, last: { at, tool: "Read", text: "src/server/routes/import.ts" }, helpers: [] },
      { id: "s3", project: "notes", title: "What does this function do?", model: "claude-sonnet-5", state: "idle", lastAt: at, helpers: [] },
    ],
  };
}

export function keepFresh(claudeHome) {
  const touch = () => {
    const at = new Date();
    for (const file of walk(join(claudeHome, "projects")).filter((name) => /-live|-verify/.test(name) && name.endsWith(".jsonl") && Date.now() - statSync(name).mtimeMs < 15 * MIN)) utimesSync(file, at, at);
  };
  return setInterval(touch, MIN);
}

function reply(res, status, body, type = "application/json") {
  res.writeHead(status, { "content-type": type });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
}

function kuma(req, res) {
  const stamp = (msAgo) => new Date(Date.now() - msAgo).toISOString().replace("T", " ").replace("Z", "");
  const beats = Array.from({ length: 60 }, (_, index) => ({ status: index === 17 ? 0 : 1, time: stamp((60 - index) * MIN), msg: "", ping: 20 + (index % 7) * 9 }));
  const pages = {
    "/api/status-page/learn": { publicGroupList: [{ name: "Apps", monitorList: [{ id: 1, name: "learn-japanese public" }] }] },
    "/api/status-page/heartbeat/learn": { heartbeatList: { 1: beats }, uptimeList: { "1_24": 0.9931 } },
  };
  if (pages[req.url]) return reply(res, 200, pages[req.url]);
  const badge = req.url.match(/^\/api\/badge\/1\/uptime\/(\d+)$/)?.[1];
  if (badge) return reply(res, 200, `<svg><title>Uptime (${badge}h): ${badge === "168" ? "99.94" : "99.90"}%</title></svg>`, "image/svg+xml");
  return reply(res, 404, { ok: false });
}

function glitchtip(req, res) {
  if (!req.url.startsWith("/api/0/projects/demo/learn/issues/")) return reply(res, 404, { detail: "no" });
  return reply(res, 200, [
    { id: "31", shortId: "LEARN-7", title: "SQLITE_BUSY on /api/import", culprit: "POST /api/import", count: "3", firstSeen: ago(3 * HOUR), lastSeen: ago(41 * MIN), status: "unresolved", level: "error" },
    { id: "30", shortId: "LEARN-6", title: "TypeError: card is undefined", culprit: "GET /review", count: "12", firstSeen: ago(3 * DAY), lastSeen: ago(2 * DAY), status: "resolved", level: "error" },
  ]);
}

async function serve(handler) {
  const made = createServer(handler);
  await new Promise((done) => made.listen(0, "127.0.0.1", done));
  return { made, url: `http://127.0.0.1:${made.address().port}` };
}

export async function startDemoTrackers(monitoringFile) {
  const up = await serve(kuma);
  const errors = await serve(glitchtip);
  put(monitoringFile, JSON.stringify({ uptime: { url: up.url, statusPage: "learn" }, errors: { url: errors.url, org: "demo", project: "learn" } }, null, 2));
  return { close: () => [up.made, errors.made].forEach((one) => one.close()) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = args.find((arg) => !arg.startsWith("--"));
  if (root === undefined) {
    console.error("usage: node mission-control/test/support/demo-home.mjs <empty folder> [--live]");
    process.exit(2);
  }
  const made = buildDemoHome(resolve(root));
  console.log(`demo home built. Start mission control on it:\n  ACHENTIC_HOME=${made.home} CLAUDE_CONFIG_DIR=${made.claudeHome} ACHENTIC_MC_PORT=4410 node mission-control/server.mjs`);
  if (args.includes("--live")) {
    await startDemoTrackers(made.monitoringFile);
    keepFresh(made.claudeHome);
    console.log("--live: made-up uptime and error trackers are answering and the four tickets stay in progress while this keeps running. Stop it with Ctrl-C.\nThe error list needs any non-empty ACHENTIC_GLITCHTIP_TOKEN in mission control's environment; the made-up tracker does not check it.");
  } else {
    console.log("The four tickets show as in progress while this process id is alive, which it is not once this command returns: pass --live to keep them running and to add made-up uptime and error trackers.");
    writeFileSync(join(made.lockDir, "pid"), "0");
  }
}
