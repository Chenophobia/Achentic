import { readFileSync } from "node:fs";
import { minFreeGb, shortage } from "./disk.mjs";
import { forks } from "./skills.mjs";
import { freeHelper, helperLaunched, takeHelper } from "./workers.mjs";

const { ACHENTIC_SEAT: seat, ACHENTIC_SEAT_ROOT: root, ACHENTIC_ADDED_DIR: added, ACHENTIC_HELPERS: helpers, CLAUDE_PROJECT_DIR: project } = process.env;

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

const RANKS = ["haiku", "sonnet", "opus", "fable"];
const rankOf = (model) => RANKS.findIndex((rank) => String(model).includes(rank));
const ARENA_SKILL = /(^|[:/])arena$/;
const ARENA_FILE = /\/skills\/arena\//;

function refusal({ tool_name: tool, tool_input: input = {}, cwd }) {
  if (tool === "Read") return ARENA_FILE.test(String(input.file_path ?? "")) ? "The arena of pstack is not for this agent." : undefined;
  if (tool === "Skill") {
    const skill = String(input.skill ?? "");
    return ARENA_SKILL.test(skill) || forks(skill, [cwd, project, added]) ? `The skill ${skill} starts agents of its own, which this agent may not.` : undefined;
  }
  const allowed = JSON.parse(helpers);
  const names = Object.entries(allowed).map(([name, model]) => `${name} (${model})`).join(" or ");
  const model = allowed[input.subagent_type];
  if (model === undefined) return `Start only ${names} as a helper.`;
  const asked = input.model === undefined ? 0 : rankOf(input.model);
  return asked === -1 || asked > rankOf(model) ? `A helper may not run on a larger model. Start ${names}, without naming a model.` : undefined;
}

function guarded(input) {
  if (!helpers || input.hook_event_name !== "PreToolUse") return false;
  const reason = refusal(input);
  if (reason !== undefined) deny(reason);
  return reason !== undefined;
}

const counted = seat !== undefined && root !== undefined;

if (helpers || counted) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, "utf8"));
    if (!guarded(input) && counted && input.tool_name !== "Read") ON[input.hook_event_name]?.(input);
  } catch (error) {
    if (input.hook_event_name === "PreToolUse") deny(`The count of workers could not be read (${error.message}). Do this work yourself.`);
    else console.error(error.message);
  }
}
