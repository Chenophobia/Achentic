import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const plugin = () => process.argv[process.argv.indexOf("--plugin-dir") + 1];

function hear(agent) {
  const { hooks } = JSON.parse(readFileSync(join(plugin(), "hooks/hooks.json"), "utf8"));
  const input = JSON.stringify({ hook_event_name: "PostToolUseFailure", tool_name: "Bash", agent_id: agent });
  return hooks.PostToolUseFailure.filter(({ matcher }) => matcher === undefined || new RegExp(matcher).test("Bash"))
    .flatMap((entry) => entry.hooks)
    .map(({ command }) => spawnSync("/bin/sh", ["-c", command], { input, encoding: "utf8", env: { ...process.env, CLAUDE_PLUGIN_ROOT: plugin() } }).stdout)
    .join("");
}

export async function hungry(commands) {
  const own = Buffer.alloc(300 << 20, 1);
  for (const command of commands) {
    const started = Date.now();
    const signal = await new Promise((resolve) => spawn("/bin/sh", ["-c", command], { detached: true, stdio: "ignore" }).once("exit", (_, killedBy) => resolve(killedBy)));
    const said = { signal, ms: Date.now() - started, first: hear(), again: hear(), helper: hear("helper-1"), own: own.length };
    appendFileSync(`${process.env.FAKE_PLAN}.hungry`, `${JSON.stringify(said)}\n`);
  }
}
