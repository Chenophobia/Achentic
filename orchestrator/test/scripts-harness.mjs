import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = join(here, "../..");
export const setupBin = join(repoRoot, "setup/bin");
export const fakeNode = join(here, "fake-node.mjs");

export function script(name) {
  return join(setupBin, name);
}

export function scratch(prefix) {
  const home = mkdtempSync(join(tmpdir(), `${prefix}-`));
  const bin = join(home, "bin");
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(home, ".achentic"), { recursive: true });
  const path = `${bin}:${process.env.PATH}`;
  return { home, bin, path };
}

export function shim(bin, name, body) {
  const file = join(bin, name);
  writeFileSync(file, `#!/bin/sh\n${body}`);
  chmodSync(file, 0o755);
  return file;
}

export function nodeShim(bin) {
  return shim(bin, "node", `exec "${process.execPath}" "${fakeNode}" "$@"\n`);
}

export function state(home, value) {
  const dir = join(home, ".fake-node");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "state.json"), JSON.stringify(value));
}

export function calls(home) {
  const file = join(home, ".fake-node", "calls");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
}
