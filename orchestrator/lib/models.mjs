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

function wordsFor(name) {
  const plain = name.replace(/\[1m\]$/, "");
  const [, family, major, minor] = plain.match(KNOWN_NAME) ?? [];
  if (family === undefined) return plain;
  return `${family[0].toUpperCase()}${family.slice(1)} ${[major, minor].filter(Boolean).join(".")}`;
}

export function modelWords(names = []) {
  const [first, ...helpers] = new Set(names.filter(isModel).map(wordsFor));
  return helpers.length > 0 ? `${first}, helpers on ${helpers.join(", ")}` : first;
}

export function outputFile(dir, run) {
  return join(dir, "logs", run.log ?? `${run.ticket}-${run.role}-${run.attempt}.json`);
}

export function billedOn(run, output) {
  return modelWords(run.models ?? modelsOf(output.modelUsage)) ?? run.model;
}

export function shortNames(env) {
  return Object.entries(MODEL_DEFAULTS).map(([name, model]) => {
    const short = name.split("_")[2].toLowerCase();
    return env[name] === undefined ? `${short}: ${model} (from the repository)` : `${short}: ${env[name]} (from this machine)`;
  });
}
