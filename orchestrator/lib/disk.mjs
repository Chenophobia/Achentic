import { existsSync, statfsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";

const DEFAULT_MIN_FREE_GB = 10;
const DEFAULT_WARN_FREE_GB = 25;

function freeGbOf(path) {
  const { bavail, bsize } = statfsSync(path);
  return (bavail * bsize) / 1e9;
}

function readings(home, freeGb = freeGbOf) {
  const disks = { "home folder": existsSync(home) ? home : homedir(), "temporary folder": tmpdir() };
  return Object.entries(disks).map(([name, path]) => ({ name, free: Math.floor(freeGb(path) * 10) / 10 }));
}

function limit(word, fallback) {
  const value = Number(word);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export const minFreeGb = (env = process.env) => limit(env.ACHENTIC_MIN_FREE_GB, DEFAULT_MIN_FREE_GB);
export const warnFreeGb = (env = process.env) => limit(env.ACHENTIC_WARN_FREE_GB, DEFAULT_WARN_FREE_GB);

function tightest(home, config, under) {
  return readings(home, config.freeGb).filter(({ free }) => free < under).sort((a, b) => a.free - b.free)[0];
}

export function shortage(home, config) {
  const least = tightest(home, config, config.minFreeGb);
  if (least === undefined) return undefined;
  return `Only ${least.free} GB is free on the disk of the ${least.name}, under the limit of ${config.minFreeGb} GB. No ticket starts until there is room.`;
}

export function lowSpace(home, config) {
  const least = tightest(home, config, config.warnFreeGb);
  if (least === undefined) return undefined;
  return `Only ${least.free} GB is free on the disk of the ${least.name}, under ${config.warnFreeGb} GB. Below ${config.minFreeGb} GB no ticket starts.`;
}

export function freeOf(home, config) {
  return Math.min(...readings(home, config.freeGb).map(({ free }) => free));
}

function mark(free, least, warn) {
  if (free < least) return `   UNDER THE LIMIT of ${least} GB`;
  return free < warn ? `   LOW, under ${warn} GB` : "";
}

export function diskLines(home, least, warn = warnFreeGb()) {
  return readings(home).map(({ name, free }) => `${name}: ${free} GB free${mark(free, least, warn)}`);
}
