import assert from "node:assert/strict";
import { createServer } from "node:net";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { findFreePort } from "../../tools/verify/lib/harness.mjs";
import { claimLoopback, createMissionControl } from "../server.mjs";

const servers = [];

after(() => {
  for (const made of servers) made.close();
});

function home() {
  return mkdtempSync(join(tmpdir(), "mc-loopback-"));
}

test("starting on 0.0.0.0 also claims 127.0.0.1, so a second process asking for it there gets address in use, and the first still answers", async () => {
  const port = await findFreePort();
  const server = createMissionControl({ home: home(), claudeHome: "", token: "" });
  servers.push(server);
  await new Promise((resolve) => server.listen(port, "0.0.0.0", resolve));
  try {
    servers.push(await claimLoopback(server, "0.0.0.0", port));
  } catch (error) {
    assert.equal(error.code, "EADDRINUSE");
  }

  const shadow = createServer();
  const failure = await new Promise((resolve) => {
    shadow.once("error", resolve);
    shadow.listen(port, "127.0.0.1");
  });
  assert.equal(failure.code, "EADDRINUSE");

  const response = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(response.status, 200);
});

test("if 127.0.0.1 is already taken when mission control starts on 0.0.0.0, claiming it fails and the main server never starts", async () => {
  const port = await findFreePort();
  const holder = createServer();
  servers.push({ close: () => holder.close() });
  await new Promise((resolve) => holder.listen(port, "127.0.0.1", resolve));

  const server = createMissionControl({ home: home(), claudeHome: "", token: "" });
  await assert.rejects(claimLoopback(server, "0.0.0.0", port), (error) => error.code === "EADDRINUSE");
  assert.equal(server.listening, false);
});

test("claiming loopback for a plain, non-wildcard host does nothing", async () => {
  const server = createMissionControl({ home: home(), claudeHome: "", token: "" });
  servers.push(server);
  assert.equal(await claimLoopback(server, "127.0.0.1", 0), undefined);
});
