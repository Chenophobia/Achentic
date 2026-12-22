import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { scratch, script } from "./scripts-harness.mjs";

const withEnv = script("with-env.sh");

function run(home) {
  return execFileSync("/bin/sh", [withEnv, "/bin/sh", "-c", 'printf "%s|%s" "${FOO:-none}" "${BAZ:-none}"'], {
    env: { HOME: home, USER: "t", PATH: process.env.PATH },
    encoding: "utf8",
  });
}

test("hands the settings file's values to the command it runs", () => {
  const { home } = scratch("withenv");
  writeFileSync(join(home, ".achentic", "env"), 'FOO=bar\nBAZ="two words"\n');
  assert.equal(run(home), "bar|two words");
});

test("still runs the command when no settings file exists", () => {
  const { home } = scratch("withenv-none");
  assert.equal(run(home), "none|none");
});
