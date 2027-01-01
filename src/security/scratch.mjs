import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeAll } from "../files.mjs";

export async function inScratch(_config, work) {
  const dir = mkdtempSync(join(tmpdir(), "achentic-"));
  try {
    return await work(dir, () => {});
  } finally {
    removeAll(dir);
  }
}
