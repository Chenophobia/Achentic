import { existsSync } from "node:fs";
import { join } from "node:path";
import { cleanEnv, shell, tail } from "./run.mjs";
import { readJson } from "./files.mjs";
import { securityCheck } from "./security/security.mjs";

const LIMIT_MS = 15 * 60_000;

function guessed(tree) {
  if (readJson(join(tree, "package.json"), {}).scripts?.gates) return "npm run gates";
  return existsSync(join(tree, "scripts/gates.sh")) ? "sh scripts/gates.sh" : undefined;
}

export const setupLine = (tree, project) => project.setup ?? (existsSync(join(tree, "package-lock.json")) ? "npm ci --prefer-offline --no-audit --no-fund" : undefined);

export const rulesLine = (tree, project) => project.gates ?? guessed(tree);

export async function quickChecks(tree, base, project, { signal, watch, env, history, home, failsAnyway = async () => false } = {}) {
  const line = rulesLine(tree, project);
  const [safe, rules] = await Promise.all([
    securityCheck({ repo: tree, base, history, home }),
    line ? shell(line, { cwd: tree, signal, watch, timeoutMs: LIMIT_MS, env: cleanEnv(env) }) : { code: 0 },
  ]);
  if (rules.stopped) return { stopped: true };
  const found = [];
  const anyway = rules.code !== 0 && !rules.timedOut && (await failsAnyway(line));
  if (rules.code !== 0 && !anyway) found.push(`The project's code checks (${line}) ${rules.timedOut ? "took too long" : "failed"}:\n${tail(`${rules.stdout}\n${rules.stderr}`, 60)}`);
  if (safe.count > 0) found.push(`The search for keys and unsafe code and for local paths found ${safe.count}:\n${safe.text}`);
  return { anyway, problem: found.join("\n\n") || undefined, broken: safe.problems.length > 0 ? `The search for keys and unsafe code could not run: ${safe.problems.join("; ")}` : undefined };
}
