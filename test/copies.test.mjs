import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { createCopies, unsafeData } from "../src/copies.mjs";
import { workshop } from "./support.mjs";

test("the test copy shows the newest merge and keeps the last good one", async (t) => {
  const app = (text) => `require("http").createServer((_, res) => res.end("${text}")).listen(process.env.PORT, process.env.HOST);\n`;
  const shop = workshop(t, { files: { "app.cjs": app("one") } });
  const port = 21_000 + (process.pid % 9_000);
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
