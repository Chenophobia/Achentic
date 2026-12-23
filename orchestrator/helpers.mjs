#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { findTicket } from "./lib/helper-message.mjs";
import { SPEAKS, answersOf, findHelper, helpersConfig, loadHelpers, runHelper, syncAll, wake } from "./lib/helpers.mjs";

const USAGE = [
  "node orchestrator/helpers.mjs list",
  'node orchestrator/helpers.mjs ask <name> "<question>" [--ticket <app>:<id>]',
  "node orchestrator/helpers.mjs sync",
].join("\n");

function list(config) {
  const helpers = loadHelpers(config.helpersDir);
  const working = helpers.filter((helper) => !helper.refused).map((helper) => {
    const last = answersOf(config, helper).findLast((row) => !row.failed);
    return `${helper.slug}: ${helper.description}\n  speaks ${SPEAKS[helper.wakes]}, last answered ${last ? new Date(last.at).toLocaleString("sv-SE") : "never"}`;
  });
  return [...working, ...helpers.filter((helper) => helper.refused).map((helper) => `${helper.slug}.md is refused: ${helper.refused}`)].join("\n");
}

async function ask(config, name, question, ticket) {
  const helper = findHelper(config, name);
  if (!helper) {
    const names = loadHelpers(config.helpersDir).filter((item) => !item.refused).map((item) => item.slug);
    throw new Error(`There is no helper "${name}". There are: ${names.join(", ")}`);
  }
  if (!question) throw new Error(`Ask ${helper.name} something:\n${USAGE}`);
  const about = ticket && findTicket(config.home, ticket);
  if (ticket && !about) throw new Error(`There is no ticket "${ticket}". Name it as <app>:<id>.`);
  const row = await runHelper(config, helper, { question, about });
  if (row.failed) throw new Error(`${helper.name} failed. ${row.failed} It cost $${row.costUsd.toFixed(2)}.`);
  return row.text || row.headline;
}

export async function main(args, config = helpersConfig()) {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: { ticket: { type: "string" } } });
  const [command, name = "", ...words] = positionals;
  if (command === "list") return list(config);
  if (command === "ask") return ask(config, name, words.join(" ").trim(), values.ticket);
  if (command === "sync") return `${await syncAll(config)} helpers are up to date.`;
  if (command === "wake") return wake(config, JSON.parse(name));
  throw new Error(USAGE);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const said = await main(process.argv.slice(2));
    if (said) console.log(said);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
