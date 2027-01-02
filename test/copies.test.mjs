import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
import { createCopies, unsafeData } from "../src/copies.mjs";
import { until, workshop } from "./support.mjs";

async function copyPort() {
  return until(async () => {
    const servers = [];
    const listen = async (port) => {
      const server = createServer();
      servers.push(server);
      await once(server.listen(port, "127.0.0.1"), "listening");
      return server.address().port;
    };
    try {
      const port = await listen(0);
      if (port > 65533) return;
      await listen(port + 1);
      await listen(port + 2);
      return port;
    } catch (error) {
      if (!["EADDRINUSE", "EACCES"].includes(error.code)) throw error;
    } finally {
      await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
    }
  }, "three adjacent test copy ports are available", 5_000);
}

test("the test copy shows the newest merge and keeps the last good one", async (t) => {
  const app = (text) => `require("http").createServer((_, res) => res.end("${text}")).listen(process.env.PORT, process.env.HOST);\n`;
  const shop = workshop(t, { files: { "app.cjs": app("one") } });
  const port = Number(process.env.PORT) || await copyPort();
  const project = { id: "app", name: "App", base: "main", url: shop.origin, copy: { command: "exec node app.cjs", port, data: join(shop.root, "data"), startWithinMinutes: 0.2 } };
  const told = [];
  const copies = createCopies({ home: shop.home, tell: (_, message) => told.push(message) });
  shop.ends.push(() => copies.stop());
  await copies.follow(project);
  const said = async () => (await fetch(`http://127.0.0.1:${port}/`, { headers: { connection: "close" } }).catch((error) => assert.fail(`${error.cause}\n${JSON.stringify([told, copies.states])}`))).text();
  assert.equal(await said(), "one");
  shop.commit("app.cjs", app("two"));
  await copies.follow(project);
  assert.equal(await said(), "two");
  shop.commit("app.cjs", "process.exit(3);\n");
  await copies.follow(project);
  assert.equal(await said(), "two");
  assert.equal(told.length, 1);
  assert.match(unsafeData({ data: "/data/live/test", production: ["/data/live"] }), /overlap/);
});
