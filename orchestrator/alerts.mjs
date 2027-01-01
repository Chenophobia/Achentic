#!/usr/bin/env node
import { homedir } from "node:os";
import { join } from "node:path";
import { runOnce } from "./lib/alerts.mjs";

const EVERY_MS = 60_000;

function number(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function configFromEnv() {
  const env = process.env;
  const home = env.ACHENTIC_HOME ?? join(homedir(), ".achentic");
  return {
    home,
    env,
    discordUrl: env.ACHENTIC_DISCORD_WEBHOOK_URL,
    mcUrl: env.ACHENTIC_MC_PUBLIC_URL,
    extraRepos: (env.ACHENTIC_NOTIFY_REPOS ?? "").split(":").filter(Boolean),
    blockGraceMs: number("ACHENTIC_ALERT_BLOCK_GRACE", 600) * 1000,
    seenFile: env.ACHENTIC_NOTIFY_SEEN ?? join(home, "alerts.seen.json"),
    ghBin: env.ACHENTIC_GH_BIN ?? "gh",
    maxAttempts: number("ACHENTIC_MAX_ATTEMPTS", 3),
  };
}

async function main() {
  const config = configFromEnv();
  if (process.argv.includes("--once")) {
    console.log(await runOnce(config));
    return;
  }
  for (;;) {
    try {
      console.log(await runOnce(config));
    } catch (error) {
      console.log(`alerts: pass failed: ${error.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, EVERY_MS));
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
