import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "../../orchestrator/orchestrator.mjs");

function orchestrate(config, app, ...args) {
  const env = { ...process.env, ACHENTIC_HOME: config.home };
  delete env.ACHENTIC_BASE;
  delete env.ACHENTIC_GATES;
  spawn(process.execPath, [SCRIPT, ...args, "--repo", app.repo], { env, detached: true, stdio: "ignore" }).unref();
}

export function applySoon(config, app) {
  if (existsSync(join(app.dir, "lock"))) return false;
  orchestrate(config, app, "decide");
  return true;
}

export const askSoon = (config, app, subject) => orchestrate(config, app, "answer", subject);
