import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = realpathSync(mkdtempSync(join(tmpdir(), "t-")));
process.env.TMPDIR = root;
process.on("exit", () => rmSync(root, { recursive: true, force: true }));

export const tempDir = (prefix) => mkdtempSync(join(root, prefix));
