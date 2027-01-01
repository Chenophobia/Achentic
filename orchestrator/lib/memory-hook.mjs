import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const notes = process.env.ACHENTIC_MEMORY_NOTES;

function unread(who) {
  return readdirSync(notes).filter((name) => name.endsWith(".note")).filter((name) => {
    try {
      writeFileSync(join(notes, `${name}.${who}`), "", { flag: "wx" });
      return true;
    } catch {
      return false;
    }
  });
}

try {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const said = unread(input.agent_id ?? "main").map((name) => readFileSync(join(notes, name), "utf8"));
  if (said.length > 0) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: said.join("\n") } }));
} catch (error) {
  console.error(error.message);
}
