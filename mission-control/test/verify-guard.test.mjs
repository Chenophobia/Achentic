import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const HELPER = readFileSync(join(here, "../../tools/verify/lib/cdp.mjs"), "utf8");

test("evalExpr wraps the expression it sends with the guard before it evaluates", () => {
  assert.match(HELPER, /function __acGuard\(/);
  assert.match(HELPER, /__acGuard\(__acValue, "the returned value"\)/);
});
