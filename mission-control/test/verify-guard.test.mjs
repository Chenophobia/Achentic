import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const COPIES = {
  "tools/verify/lib/cdp.mjs": join(here, "../../tools/verify/lib/cdp.mjs"),
  "examples/tiny-notes/tools/verify/lib/cdp.mjs": join(here, "../../examples/tiny-notes/tools/verify/lib/cdp.mjs"),
  "examples/tiny-notes-ts/tools/verify/lib/cdp.mjs": join(here, "../../examples/tiny-notes-ts/tools/verify/lib/cdp.mjs"),
};

function guardSource(path) {
  const text = readFileSync(path, "utf8");
  const match = text.match(/function __acGuard\([\s\S]*?\n}\n/);
  return match ? match[0] : null;
}

test("all three copies of the page helper refuse the page's own objects with the same words", () => {
  const entries = Object.entries(COPIES);
  const [baselineName, baselinePath] = entries[0];
  const baseline = guardSource(baselinePath);
  assert.ok(baseline, `${baselineName} is missing the __acGuard guard`);
  for (const [name, path] of entries.slice(1)) {
    const source = guardSource(path);
    assert.ok(source, `${name} is missing the __acGuard guard`);
    assert.equal(source, baseline, `${name} words the refusal differently from ${baselineName}`);
  }
});

test("evalExpr wraps the expression it sends with the guard before it evaluates", () => {
  for (const [name, path] of Object.entries(COPIES)) {
    const text = readFileSync(path, "utf8");
    assert.match(text, /__acGuard\(__acValue, "the returned value"\)/, `${name}'s evalExpr does not guard its result`);
  }
});
