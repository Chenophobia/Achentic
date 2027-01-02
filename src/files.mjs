import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

export const homeOf = (env = process.env) => env.ACHENTIC_HUB_HOME ?? join(homedir(), ".achentic", "hub");
export const LEAST_DISK_GB = 10;

export function diskSpace(home) {
  let folder = resolve(home);
  while (!existsSync(folder) && dirname(folder) !== folder) folder = dirname(folder);
  const { bavail, blocks, bsize } = statfsSync(folder);
  return { disk: Math.floor((bavail * bsize) / 1e9), totalDisk: (blocks * bsize) / 1e9 };
}

export const freeDiskGb = (home) => diskSpace(home).disk;

export function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw new Error(`${file} cannot be read: ${error.message}`);
  }
}

export function writeWhole(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.part`, text, { mode: 0o600 });
  renameSync(`${file}.part`, file);
}

export const writeJson = (file, value) => writeWhole(file, `${JSON.stringify(value, null, 2)}\n`);

export const removeAll = (path) => rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
