import { existsSync } from "node:fs";
import { join } from "node:path";

export const CHECK_FAILURE_LABEL = "Check";

export function checkLine(config) {
  if (config.checkRaw === "off") return undefined;
  if (config.checkRaw !== undefined) return config.checkRaw;
  if (existsSync(join(config.repo, "scripts/check.sh"))) return "sh scripts/check.sh";
  if (existsSync(join(config.repo, "tools/verify/drive.mjs"))) return "node tools/verify/drive.mjs all";
  return undefined;
}
