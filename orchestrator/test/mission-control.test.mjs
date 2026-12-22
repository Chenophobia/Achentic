import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { calls, nodeShim, repoRoot, scratch, shim, script } from "./scripts-harness.mjs";

const missionControl = script("mission-control.sh");

const NC = [
  'd="$HOME/.shims"; mkdir -p "$d"; printf "x\\n" >> "$d/nc.log"',
  'c="$HOME/.nc-count"; n=0; [ -f "$c" ] && IFS= read -r n < "$c"; n=$((n + 1)); printf "%s" "$n" > "$c"',
  '[ "$n" -ge 3 ] && exit 1',
  "exit 0",
].join("\n") + "\n";

test("waits while the port answers, then starts the server once it is free", () => {
  const { home, bin, path } = scratch("mc");
  nodeShim(bin);
  shim(bin, "nc", NC);
  execFileSync("/bin/sh", [missionControl], { env: { HOME: home, USER: "t", PATH: path, POLL_SECONDS: "0" }, encoding: "utf8" });
  const started = calls(home).find((call) => call.script.endsWith("mission-control/server.mjs"));
  assert.ok(started);
  assert.equal(realpathSync(started.cwd), realpathSync(repoRoot));
  const polls = readFileSync(join(home, ".shims", "nc.log"), "utf8").trim().split("\n");
  assert.equal(polls.length, 3);
});
