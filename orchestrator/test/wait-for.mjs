import assert from "node:assert/strict";

export async function waitFor(seen, label, ms = 30_000) {
  const end = Date.now() + ms;
  while (!seen()) {
    assert.ok(Date.now() < end, `never saw ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
