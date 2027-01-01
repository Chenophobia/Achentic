import { readFileSync } from "node:fs";
import { minFreeGb, shortage } from "./disk.mjs";
import { forks } from "./skills.mjs";
import { freeHelper, helperLaunched, takeHelper } from "./workers.mjs";

const { ACHENTIC_SEAT: seat, ACHENTIC_SEAT_ROOT: root, ACHENTIC_ADDED_DIR: added, CLAUDE_PROJECT_DIR: project } = process.env;

function deny(reason) {
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } }));
}

function asked(input) {
  if (input.tool_name === "Skill" && !forks(String(input.tool_input?.skill ?? ""), [input.cwd, project, added])) return;
  const full = shortage(root, { minFreeGb: minFreeGb() });
  if (full !== undefined) return deny(`No helper starts while the disk is this full. ${full} Do this work yourself.`);
  const { granted, total, paused } = takeHelper(root, seat, input.tool_use_id);
  if (granted) return;
  const why = paused ? "the owner paused this project (its cap is 0)" : `the owner's total of ${total} is used up`;
  deny(`No worker is free for a helper: ${why}. Do not wait and do not try again; do this work yourself.`);
}

const ON = {
  PreToolUse: asked,
  PostToolUse(input) {
    const reply = input.tool_response;
    if (reply?.status === "async_launched" && reply.agentId !== undefined) return helperLaunched(root, seat, input.tool_use_id, reply.agentId);
    return freeHelper(root, seat, { call: input.tool_use_id });
  },
  PostToolUseFailure: (input) => freeHelper(root, seat, { call: input.tool_use_id }),
  SubagentStop: (input) => freeHelper(root, seat, { agent: input.agent_id }),
};

if (seat !== undefined && root !== undefined) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, "utf8"));
    ON[input.hook_event_name]?.(input);
  } catch (error) {
    if (input.hook_event_name === "PreToolUse") deny(`The count of workers could not be read (${error.message}). Do this work yourself.`);
    else console.error(error.message);
  }
}
