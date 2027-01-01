import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "../../orchestrator/orchestrator.mjs");

export function applySoon(config, app) {
  if (existsSync(join(app.dir, "lock"))) return false;
  const env = { ...process.env, ACHENTIC_HOME: config.home };
  delete env.ACHENTIC_BASE;
  delete env.ACHENTIC_GATES;
  spawn(process.execPath, [SCRIPT, "decide", "--repo", app.repo], { env, detached: true, stdio: "ignore" }).unref();
  return true;
}
