import { join } from "node:path";

export const MODEL_DEFAULTS = {
  ANTHROPIC_DEFAULT_SONNET_MODEL: "claude-sonnet-5-6",
  ANTHROPIC_DEFAULT_OPUS_MODEL: "claude-opus-5-6",
};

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
