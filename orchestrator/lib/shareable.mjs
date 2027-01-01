import { appendFileSync, existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { redact } from "./keys.mjs";
import { git } from "./proc.mjs";

const ANY_WORKTREE = "/worktrees/[\\w-]+(?:\\.[\\w-]+)*";
const NAME_ENDS = "(?![\\w-]|\\.\\w)";

function spellings(folder) {
  if (folder === undefined) return [];
  const escaped = (path) => path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...(existsSync(folder) ? [escaped(realpathSync(folder))] : []), escaped(folder)];
}

export function shareable(config, text) {
  const checkouts = [...spellings(config.home).map((home) => home + ANY_WORKTREE), ...spellings(config.repo)];
  const relative = checkouts.reduce((out, folder) => out.replace(new RegExp(`${folder}(?:/(?=[\\w.@-])|${NAME_ENDS})`, "g"), (match) => (match.endsWith("/") ? "" : ".")), text);
  return redact(spellings(homedir()).reduce((out, folder) => out.replace(new RegExp(folder + NAME_ENDS, "g"), "~"), relative));
}

export function writeShared(config, path, text) {
  const file = join(config.repo, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${shareable(config, text).trimEnd()}\n`);
}

export function appendNote(config, path, heading, note, message) {
  appendFileSync(join(config.repo, path), shareable(config, `\n## ${heading}\n${note}\n`));
  git(config.repo, "add", path);
  git(config.repo, "commit", "-q", "-m", message);
}
