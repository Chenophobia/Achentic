import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { activity, sessionSteps, short } from "../lib/transcript.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

function row(type, at, content, extra = {}) {
  return JSON.stringify({ type, timestamp: at, message: { role: type, content, ...extra } });
}

function build() {
  const claudeHome = tempDir("mc-steps-");
  const cwd = "/work/thing";
  const project = join(claudeHome, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));
  const session = "sess-1";
  mkdirSync(join(project, session, "subagents"), { recursive: true });
  const sessionFile = join(project, `${session}.jsonl`);
  writeFileSync(sessionFile, `${[
    row("user", "2026-01-01T00:00:00.000Z", "<command-name>/pstack:poteto-mode</command-name> Implement"),
    row("assistant", "2026-01-01T00:00:01.000Z", [{ type: "tool_use", id: "u1", name: "Read", input: { file_path: "src/app.ts" } }], { model: "m" }),
    row("user", "2026-01-01T00:00:02.000Z", [{ type: "tool_result", tool_use_id: "u1", content: "SECRET_FILE_CONTENTS_zzz that must never surface" }]),
    row("assistant", "2026-01-01T00:00:03.000Z", [{ type: "text", text: "I will now edit the file.\nSecond line that is not shown." }], { model: "m" }),
    row("assistant", "2026-01-01T00:00:04.000Z", [{ type: "tool_use", id: "u2", name: "Bash", input: { command: "npm test" } }], { model: "m" }),
  ].join("\n")}\n`);
  writeFileSync(join(project, session, "subagents", "agent-a1.jsonl"), `${row("assistant", "2026-01-01T00:00:05.000Z", [{ type: "tool_use", id: "h1", name: "Grep", input: { pattern: "needle" } }], { model: "m" })}\n`);
  writeFileSync(join(project, session, "subagents", "agent-a1.meta.json"), JSON.stringify({ description: "Explore the thing", agentType: "Explore" }));
  return { claudeHome, session, sessionFile };
}

test("sessionSteps lists lead tool uses, said-text and subagent steps, oldest first", () => {
  const { claudeHome, session } = build();
  const steps = sessionSteps(claudeHome, session, "builder");
  assert.deepEqual(steps.map((step) => [step.who, step.text]), [
    ["builder", "Read src/app.ts"],
    ["builder", "I will now edit the file."],
    ["builder", "Bash npm test"],
    ["Explore the thing", "Grep needle"],
  ]);
  const ats = steps.map((step) => step.at);
  assert.deepEqual(ats, [...ats].sort());
});

test("a tool's output never appears in any step's text", () => {
  const { claudeHome, session } = build();
  const steps = sessionSteps(claudeHome, session, "builder");
  assert.doesNotMatch(steps.map((step) => step.text).join(" | "), /SECRET_FILE_CONTENTS_zzz/);
  assert.doesNotMatch(steps.map((step) => step.text).join(" | "), /Second line that is not shown/);
});

test("sessionSteps picks up a step appended after an earlier read, and relabels cached steps with a fresh who", () => {
  const { claudeHome, session, sessionFile } = build();
  const before = sessionSteps(claudeHome, session, "builder");
  assert.equal(before.length, 4);
  appendFileSync(sessionFile, `${row("assistant", "2026-01-01T00:00:06.000Z", [{ type: "tool_use", id: "u3", name: "Write", input: { file_path: "src/new.ts" } }], { model: "m" })}\n`);
  const after = sessionSteps(claudeHome, session, "verifier");
  assert.equal(after.length, 5);
  assert.ok(after.some((step) => step.text === "Write src/new.ts"));
  assert.ok(after.filter((step) => step.who === "verifier").length === 4);
});

test("sessionSteps returns undefined when the session file is nowhere", () => {
  const { claudeHome } = build();
  assert.equal(sessionSteps(claudeHome, "no-such-session", "builder"), undefined);
  assert.equal(sessionSteps(claudeHome, undefined, "builder"), undefined);
});

test("short collapses whitespace and caps to the limit with an ellipsis", () => {
  assert.equal(short("a   \n  b", 160), "a b");
  assert.equal(short("x".repeat(200), 160), `${"x".repeat(160)}…`);
});

test("a skill running as an agent of its own is a helper until its call is answered", () => {
  const claudeHome = tempDir("skill-");
  const file = join(claudeHome, "projects/work/session.jsonl");
  const folder = join(file.replace(/\.jsonl$/, ""), "subagents");
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, `${row("assistant", "2026-01-01T00:00:01.000Z", [{ type: "tool_use", id: "s1", name: "Skill", input: { skill: "tidy-up" } }], { model: "m" })}\n`);
  writeFileSync(join(folder, "agent-b1.jsonl"), `${row("assistant", "2026-01-01T00:00:02.000Z", [{ type: "text", text: "on it" }], { model: "m" })}\n`);
  assert.deepEqual(activity(claudeHome, "session").subagents.map((one) => [one.description, one.kind, one.done]), [["tidy-up", "skill", false]]);
  appendFileSync(file, `${row("user", "2026-01-01T00:00:03.000Z", [{ type: "tool_result", tool_use_id: "s1", content: "done" }])}\n`);
  assert.deepEqual(activity(claudeHome, "session").subagents, []);
});
