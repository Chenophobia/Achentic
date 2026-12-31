import assert from "node:assert/strict";

export async function waitFor(seen, label) {
  const end = Date.now() + 30_000;
  while (!seen()) {
    assert.ok(Date.now() < end, `never saw ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
