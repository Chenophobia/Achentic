import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { redact } from "./keys.mjs";
import { portEnv, run } from "./proc.mjs";
import { inScratch } from "./scratch.mjs";
import { programStarted } from "./workers.mjs";

export const CHECK_FAILURE_LABEL = "Check";

export function checkLine(config) {
  if (config.checkRaw === "off") return undefined;
  if (config.checkRaw !== undefined) return config.checkRaw;
  if (existsSync(join(config.repo, "scripts/check.sh"))) return "sh scripts/check.sh";
  if (existsSync(join(config.repo, "tools/verify/drive.mjs"))) return "node tools/verify/drive.mjs all";
  return undefined;
}

export function setupLine(config) {
  return config.treeSetup ?? (existsSync(join(config.repo, "package-lock.json")) ? "npm ci" : "");
}

export async function runLine(config, line, signal) {
  const [bin, ...args] = line.split(" ");
  const outcome = await inScratch(config, (dir, onSpawn) => {
    const spawned = (pid) => {
      onSpawn(pid);
      if (config.home !== undefined && config.ticket !== undefined) programStarted(dirname(config.home), basename(config.home), config.ticket, pid);
    };
    return run(bin, args, { cwd: config.repo, timeoutMs: config.gatesTimeoutMs, env: { ...portEnv(config), ACHENTIC_MC_TOKEN: undefined, ACHENTIC_ASK: undefined, TMPDIR: dir }, signal: AbortSignal.any([signal, config.signal].filter(Boolean)), onSpawn: spawned });
  });
  return { ...outcome, stdout: redact(outcome.stdout), stderr: redact(outcome.stderr) };
}
