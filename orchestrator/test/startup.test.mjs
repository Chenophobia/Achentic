import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { scratch, shim, script } from "./scripts-harness.mjs";

const startup = script("startup.sh");

function run(home, path) {
  return execFileSync("/bin/sh", [startup], { env: { HOME: home, USER: "t", PATH: path }, encoding: "utf8", stdio: "pipe" });
}

test("opens Docker and Tailscale", () => {
  const { home, bin, path } = scratch("startup");
  shim(bin, "open", 'd="$HOME/.shims"; mkdir -p "$d"; printf "%s\\n" "$*" >> "$d/open.log"\nexit 0\n');
  run(home, path);
  const log = readFileSync(join(home, ".shims", "open.log"), "utf8");
  assert.ok(log.includes("-ga Docker"));
  assert.ok(log.includes("-ga Tailscale"));
});

test("does not fail when open fails", () => {
  const { home, bin, path } = scratch("startup-fail");
  shim(bin, "open", 'd="$HOME/.shims"; mkdir -p "$d"; printf "%s\\n" "$*" >> "$d/open.log"\nexit 1\n');
  const result = execFileSync("/bin/sh", [startup], { env: { HOME: home, USER: "t", PATH: path }, encoding: "utf8" });
  assert.equal(result, "");
  const log = readFileSync(join(home, ".shims", "open.log"), "utf8");
  assert.ok(log.includes("-ga Docker"));
  assert.ok(log.includes("-ga Tailscale"));
});
