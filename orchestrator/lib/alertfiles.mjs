import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

function alertPath(state, key) {
  return join(dirname(state.dir), "alerts", `${key}.txt`);
}

export function writeAlert(state, key, summary, detail = "") {
  const file = alertPath(state, key);
  const text = `${summary}\n${detail}`;
  if (existsSync(file) && readFileSync(file, "utf8") === text) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  state.log(`alert: ${key}: ${summary}`);
}

export function clearAlert(state, key) {
  const file = alertPath(state, key);
  if (!existsSync(file)) return;
  rmSync(file, { force: true });
  state.log(`alert: ${key}: cleared`);
}
