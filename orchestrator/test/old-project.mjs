import { cpSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const OLD_PAGES = join(here, "fixtures/old-pages");

export function oldShape(repo) {
  rmSync(join(repo, "AGENTS.md"), { force: true });
  cpSync(OLD_PAGES, repo, { recursive: true });
}
