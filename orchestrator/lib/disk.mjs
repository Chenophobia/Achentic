import { existsSync, statfsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";

const DEFAULT_MIN_FREE_GB = 10;

function freeGbOf(path) {
  const { bavail, bsize } = statfsSync(path);
  return (bavail * bsize) / 1e9;
}

function readings(home, freeGb = freeGbOf) {
  const disks = { "home folder": existsSync(home) ? home : homedir(), "temporary folder": tmpdir() };
  return Object.entries(disks).map(([name, path]) => ({ name, free: Math.floor(freeGb(path) * 10) / 10 }));
}

export function minFreeGb(env = process.env) {
  const value = Number(env.ACHENTIC_MIN_FREE_GB);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_MIN_FREE_GB;
}

export function shortage(home, config) {
  const [least] = readings(home, config.freeGb).filter(({ free }) => free < config.minFreeGb).sort((a, b) => a.free - b.free);
  if (least === undefined) return undefined;
  return `Only ${least.free} GB is free on the disk of the ${least.name}, under the limit of ${config.minFreeGb} GB. No ticket starts until there is room.`;
}

export function freeOf(home, config) {
  return Math.min(...readings(home, config.freeGb).map(({ free }) => free));
}

export function diskLines(home, limit) {
  return readings(home).map(({ name, free }) => `${name}: ${free} GB free${free < limit ? `   UNDER THE LIMIT of ${limit} GB` : ""}`);
}
