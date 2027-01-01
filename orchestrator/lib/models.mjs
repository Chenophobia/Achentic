import { join } from "node:path";
import { EFFORTS, role } from "./roles.mjs";

export { EFFORTS };

export const MODEL_DEFAULTS = {
  ANTHROPIC_DEFAULT_SONNET_MODEL: "claude-sonnet-5-6",
  ANTHROPIC_DEFAULT_OPUS_MODEL: "claude-opus-5-6",
  ANTHROPIC_DEFAULT_HAIKU_MODEL: "claude-haiku-5-5",
};

const EFFORT_DEFAULTS = { judge: "xhigh", router: "low" };
const ROLE_FILES = { builder: "builder", verifier: "judge", docs: "docs-writer", arena: "researcher" };
const ROLE_WORDS = { builder: "builder", verifier: "reviewer", docs: "documentation writer", arena: "researchers", judge: "arena judge", router: "routing call" };
const effortSetting = (role) => `ACHENTIC_${role.toUpperCase()}_EFFORT`;

export function notALevel(where, word, way) {
  return `${where} "${word}", which is not a level. Use ${EFFORTS.slice(0, -1).join(", ")} or ${EFFORTS.at(-1)}, or ${way}.`;
}

export function roleEfforts(env) {
  return {
    builder: env.ACHENTIC_BUILDER_EFFORT,
    verifier: env.ACHENTIC_VERIFIER_EFFORT,
    docs: env.ACHENTIC_DOCS_EFFORT,
    arena: env.ACHENTIC_ARENA_EFFORT,
    judge: env.ACHENTIC_JUDGE_EFFORT,
    router: env.ACHENTIC_ROUTER_EFFORT,
  };
}

export function effortProblem(env) {
  const bad = Object.entries(roleEfforts(env)).find(([, level]) => level && !EFFORTS.includes(level));
  return bad && notALevel(`${effortSetting(bad[0])} is`, bad[1], "take the setting out");
}

export function effortFor(config, who, ticketLevel, own = EFFORT_DEFAULTS[who]) {
  return (who !== "docs" && ticketLevel) || config.effort?.[who] || own;
}

export function chosen(config, ticket, who, agent, ticketLevel) {
  const model = agent.ownModel === undefined ? config[`${who}Model`] : undefined;
  const level = (who === "docs" || !ticketLevel) && config.effort?.[who];
  for (const [what, set, filed] of [["model", model, agent.model], ["effort", level, agent.effort]]) {
    if (set) config.log?.(`${ticket}: ${ROLE_WORDS[who]} run uses ${what} ${set} from this machine (ACHENTIC_${who.toUpperCase()}_${what.toUpperCase()}), not ${filed} from ${agent.key}.md`);
  }
  return { model: model || agent.model, effort: effortFor(config, who, ticketLevel, agent.effort) };
}

export function effortLines(env) {
  const set = roleEfforts(env);
  return Object.entries(ROLE_WORDS).map(([who, words]) => {
    const level = ROLE_FILES[who] === undefined ? EFFORT_DEFAULTS[who] : role(ROLE_FILES[who]).effort;
    return `${words}: ${set[who] || level} (from ${set[who] ? `this machine, ${effortSetting(who)}` : "the repository"})`;
  });
}

const KNOWN_NAME = /^claude-(sonnet|opus|haiku|fable)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/;

export function isModel(name) {
  return Boolean(name) && name !== "<synthetic>";
}

export function modelsOf(modelUsage) {
  const cost = (name) => modelUsage[name].costUSD ?? 0;
  return Object.keys(modelUsage ?? {}).sort((a, b) => cost(b) - cost(a));
}

const unmarked = (name) => name.replace(/\[1m\]$/, "");

function isAsked(name, asked) {
  const wanted = unmarked(asked);
  return unmarked(name) === wanted || unmarked(name).match(KNOWN_NAME)?.[1] === wanted;
}

function wordsFor(name) {
  const plain = unmarked(name);
  const [, family, major, minor] = plain.match(KNOWN_NAME) ?? [];
  if (family === undefined) return plain;
  return `${family[0].toUpperCase()}${family.slice(1)} ${[major, minor].filter(Boolean).join(".")}`;
}

export function modelWords(names = [], asked = "") {
  const billed = names.filter(isModel);
  const own = billed.find((name) => isAsked(name, asked));
  const [first, ...helpers] = new Set((own === undefined ? billed : [own, ...billed]).map(wordsFor));
  return helpers.length > 0 ? `${first}, helpers on ${helpers.join(", ")}` : first;
}

export function outputFile(dir, run) {
  return join(dir, "logs", run.log ?? `${run.ticket}-${run.role}-${run.attempt}.json`);
}

export function billedOn(run, output) {
  return modelWords(run.models ?? modelsOf(output.modelUsage), run.model) ?? run.model;
}

export function modelEnv(env) {
  return Object.fromEntries(Object.entries(MODEL_DEFAULTS).map(([name, model]) => [name, env[name] || model]));
}

export function shortNames(env) {
  return Object.entries(modelEnv(env)).map(([name, model]) => `${name.split("_")[2].toLowerCase()}: ${model} (from ${env[name] ? "this machine" : "the repository"})`);
}
