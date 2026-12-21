import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

function alertPath(state, key) {
  return join(dirname(state.dir), "alerts", `${key}.txt`);
}

export function writeAlert(state, key, summary, detail = "") {
  const file = alertPath(state, key);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${summary}\n${detail}`);
  state.log(`alert: ${key}: ${summary}`);
}

export function clearAlert(state, key) {
  const file = alertPath(state, key);
  if (!existsSync(file)) return;
  rmSync(file, { force: true });
  state.log(`alert: ${key}: cleared`);
}
