import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");
const script = join(repoRoot, "setup", "bin", "install-services.sh");
const labels = ["com.achentic.mission-control", "com.achentic.notify-tickets", "com.achentic.development", "com.achentic.keep-running", "com.achentic.startup"];
const hasPlutil = (() => {
  try {
    execFileSync("plutil", ["-help"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

function setup() {
  const root = tempDir("services-");
  const home = join(root, "home");
  const dest = join(root, "agents");
  const fakeBin = join(root, "bin");
  mkdirSync(home, { recursive: true });
  mkdirSync(fakeBin, { recursive: true });
  const launchctlLog = join(root, "launchctl.calls");
  const launchctl = join(fakeBin, "launchctl");
  writeFileSync(launchctl, `#!/bin/sh\nprintf '%s\\n' "$*" >> "${launchctlLog}"\n`);
  chmodSync(launchctl, 0o755);
  return { root, home, dest, fakeBin, launchctlLog };
}

function run({ home, dest, fakeBin }, args = []) {
  return execFileSync("sh", [script, ...args], {
    encoding: "utf8",
    env: { ...process.env, HOME: home, DEST: dest, PATH: `${fakeBin}:${process.env.PATH}` },
  });
}

function plistPath(dest, label) {
  return join(dest, `${label}.plist`);
}

function read(dest, label) {
  return readFileSync(plistPath(dest, label), "utf8");
}

test("a fresh install writes all five plists with every placeholder substituted and prints the launchctl commands", () => {
  const ctx = setup();
  const out = run(ctx);

  for (const label of labels) {
    const body = read(ctx.dest, label);
    assert.doesNotMatch(body, /NODE_BIN|NODE_DIR|ACHENTIC_DIR|HOME_DIR/, `${label} still holds a placeholder`);
    assert.match(body, new RegExp(`<string>${label}</string>`));
    assert.ok(body.includes(repoRoot), `${label} should point at this repository`);
    assert.ok(body.includes(ctx.home), `${label} should carry the install-time HOME`);
    assert.ok(!body.includes("ACHENTIC_MC_PUBLIC_URL") && !body.includes("WEBHOOK"), `${label} must not bake an address in`);
    assert.doesNotMatch(body, /https?:\/\/(?!www\.apple\.com)/, `${label} must not bake an address in`);
  }

  const mc = read(ctx.dest, "com.achentic.mission-control");
  assert.match(mc, /mission-control\.sh/);
  assert.match(mc, /<key>KeepAlive<\/key>\s*<true\/>/);
  assert.match(mc, /Library\/Logs\/achentic-mission-control\.log/);

  const notify = read(ctx.dest, "com.achentic.notify-tickets");
  assert.match(notify, /setup\/bin\/with-env\.sh/);
  assert.match(notify, /orchestrator\/alerts\.mjs/);
  assert.match(notify, /<key>KeepAlive<\/key>\s*<true\/>/);
  assert.match(notify, /Library\/Logs\/achentic-notify-tickets\.log/);

  const development = read(ctx.dest, "com.achentic.development");
  assert.match(development, /setup\/bin\/with-env\.sh/);
  assert.match(development, /orchestrator\/development\.mjs/);
  assert.match(development, /<key>KeepAlive<\/key>\s*<true\/>/);
  assert.match(development, /<key>RunAtLoad<\/key>\s*<true\/>/);
  assert.match(development, /Library\/Logs\/achentic-development\.log/);

  const keep = read(ctx.dest, "com.achentic.keep-running");
  assert.match(keep, /keep-running\.sh/);
  assert.match(keep, /<key>StartInterval<\/key>\s*<integer>300<\/integer>/);
  assert.doesNotMatch(keep, /KeepAlive/);
  assert.match(keep, /\.achentic\/achentic-keep-running\.log/);

  const startup = read(ctx.dest, "com.achentic.startup");
  assert.match(startup, /startup\.sh/);
  assert.match(startup, /<key>RunAtLoad<\/key>\s*<true\/>/);
  assert.doesNotMatch(startup, /StartInterval/);
  assert.doesNotMatch(startup, /KeepAlive/);
  assert.match(startup, /\.achentic\/achentic-startup\.log/);

  const bootstraps = out.split("\n").filter((line) => line.includes("launchctl bootstrap gui/"));
  assert.equal(bootstraps.length, 5);
  for (const label of labels) assert.ok(out.includes(`bootout gui/`) && out.includes(`/${label}`), `missing launchctl lines for ${label}`);

  if (hasPlutil) {
    for (const label of labels) execFileSync("plutil", ["-lint", plistPath(ctx.dest, label)], { stdio: "ignore" });
  }
});

test("running again with nothing to change is idempotent: it says so and does not rewrite or reprint bootstrap lines", () => {
  const ctx = setup();
  run(ctx);
  const before = labels.map((label) => ({ body: read(ctx.dest, label), mtime: statSync(plistPath(ctx.dest, label)).mtimeMs }));

  const out = run(ctx);
  assert.equal(out.split("\n").filter((line) => line.includes("launchctl bootstrap gui/")).length, 0);
  assert.equal((out.match(/is already up to date/g) || []).length, 5);
  labels.forEach((label, i) => {
    assert.equal(read(ctx.dest, label), before[i].body, `${label} content changed`);
    assert.equal(statSync(plistPath(ctx.dest, label)).mtimeMs, before[i].mtime, `${label} was rewritten`);
  });
});

test("an existing plist that differs is left alone without --replace, and no dated copy is made", () => {
  const ctx = setup();
  run(ctx);
  const target = plistPath(ctx.dest, "com.achentic.startup");
  const altered = "<?xml version=\"1.0\"?>\n<plist><dict></dict></plist>\n";
  writeFileSync(target, altered);

  const out = run(ctx);
  assert.match(out, /com\.achentic\.startup\.plist exists and differs/);
  assert.equal(readFileSync(target, "utf8"), altered);
  const backups = readdirSync(ctx.dest).filter((name) => name.includes(".plist.") && name.endsWith(".bak"));
  assert.equal(backups.length, 0);
});

test("with --replace, the differing plist is kept as a dated copy and the new one is written", () => {
  const ctx = setup();
  run(ctx);
  const target = plistPath(ctx.dest, "com.achentic.startup");
  const fresh = readFileSync(target, "utf8");
  const altered = "<?xml version=\"1.0\"?>\n<plist><dict></dict></plist>\n";
  writeFileSync(target, altered);

  const out = run(ctx, ["--replace"]);
  assert.match(out, /wrote .*com\.achentic\.startup\.plist/);
  assert.equal(readFileSync(target, "utf8"), fresh);
  const backups = readdirSync(ctx.dest).filter((name) => name.startsWith("com.achentic.startup.plist.") && name.endsWith(".bak"));
  assert.equal(backups.length, 1);
  assert.equal(readFileSync(join(ctx.dest, backups[0]), "utf8"), altered);
});
