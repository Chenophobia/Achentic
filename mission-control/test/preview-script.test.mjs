import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, test } from "node:test";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
let child;

function freePort() {
  return new Promise((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function until(check, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return undefined;
}

after(() => {
  if (child) child.kill("SIGKILL");
});

test("scripts/preview.sh serves mission control from a throwaway home and leaves a real one untouched", async () => {
  const port = await freePort();
  const fakeHome = mkdtempSync(join(tmpdir(), "preview-home-"));
  let out = "";
  child = spawn("sh", ["scripts/preview.sh"], {
    cwd: repoRoot,
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(port), HOME: fakeHome },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => { out += chunk; });
  child.stderr.on("data", (chunk) => { out += chunk; });

  const res = await until(async () => {
    try {
      const got = await fetch(`http://127.0.0.1:${port}/`);
      return got.status === 200 ? got : undefined;
    } catch {
      return undefined;
    }
  });
  assert.ok(res, `the preview answers on GET / (process output: ${out})`);
  assert.match(res.headers.get("content-type") || "", /text\/html/);
  assert.match(await res.text(), /<html/i);

  await new Promise((resolve) => setTimeout(resolve, 600));
  const achentic = join(fakeHome, ".achentic");
  const touched = existsSync(achentic) && readdirSync(achentic).length > 0;
  assert.equal(touched, false, "the preview never reads or writes a real-looking Achentic home reachable through HOME");
});
