import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { scratch, shim, script } from "./scripts-harness.mjs";

const keepRunning = script("keep-running.sh");

const DOCKER = [
  'd="$HOME/.shims"; mkdir -p "$d"; printf "%s\\n" "$*" >> "$d/docker.log"',
  'cmd="$1"; shift',
  'case "$cmd" in',
  '  info) [ -f "$HOME/.docker-down" ] && exit 1; exit 0;;',
  '  inspect) f="$HOME/.docker-state/$3"; [ -f "$f" ] || exit 1; IFS= read -r v < "$f"; printf "%s\\n" "$v"; exit 0;;',
  '  start) [ -f "$HOME/.docker-startfail/$1" ] && exit 1; mkdir -p "$HOME/.docker-state"; printf "true\\n" > "$HOME/.docker-state/$1"; exit 0;;',
  'esac',
  'exit 0',
].join("\n") + "\n";

const OPEN = 'd="$HOME/.shims"; mkdir -p "$d"; printf "%s\\n" "$*" >> "$d/open.log"\nexit 0\n';

function prepare(prefix) {
  const { home, bin, path } = scratch(prefix);
  shim(bin, "docker", DOCKER);
  shim(bin, "open", OPEN);
  writeFileSync(join(home, ".achentic", "keep-running.txt"), "# containers to keep up\nmon1\n");
  return { home, bin, path };
}

function setState(home, name, value) {
  mkdirSync(join(home, ".docker-state"), { recursive: true });
  writeFileSync(join(home, ".docker-state", name), `${value}\n`);
}

function run(home, path) {
  return execFileSync("/bin/sh", [keepRunning], { env: { HOME: home, USER: "t", PATH: path }, encoding: "utf8" });
}

function alertFile(home, name) {
  return join(home, ".achentic", "alerts", `${name}.txt`);
}

test("starts a stopped container and raises no alert", () => {
  const { home, path } = prepare("kr-start");
  setState(home, "mon1", "false");
  run(home, path);
  assert.equal(readFileSync(join(home, ".docker-state", "mon1"), "utf8").trim(), "true");
  assert.ok(readFileSync(join(home, ".shims", "docker.log"), "utf8").includes("start mon1"));
  assert.ok(!existsSync(alertFile(home, "mon1")));
});

test("raises an alert when a container cannot be started, and clears it once it runs", () => {
  const { home, path } = prepare("kr-alert");
  setState(home, "mon1", "false");
  mkdirSync(join(home, ".docker-startfail"), { recursive: true });
  writeFileSync(join(home, ".docker-startfail", "mon1"), "");
  run(home, path);
  const lines = readFileSync(alertFile(home, "mon1"), "utf8").trim().split("\n");
  assert.equal(lines.length, 2);
  rmSync(join(home, ".docker-startfail", "mon1"));
  setState(home, "mon1", "true");
  run(home, path);
  assert.ok(!existsSync(alertFile(home, "mon1")));
});

test("opens Docker and raises a Docker alert when the daemon is down", () => {
  const { home, path } = prepare("kr-down");
  writeFileSync(join(home, ".docker-down"), "");
  run(home, path);
  assert.ok(readFileSync(join(home, ".shims", "open.log"), "utf8").includes("-ga Docker"));
  assert.ok(existsSync(alertFile(home, "Docker")));
  assert.ok(!existsSync(join(home, ".shims", "docker.log")) || !readFileSync(join(home, ".shims", "docker.log"), "utf8").includes("inspect"));
});
