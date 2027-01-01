import { cpSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const PROJECT = join(here, "fixtures/project");
export const STANDARD_HOME = join(here, "../standard");

export function newProject(repo) {
  for (const from of [PROJECT, STANDARD_HOME]) cpSync(from, repo, { recursive: true });
}
