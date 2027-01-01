import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { request } from "node:http";
import { after, before, test } from "node:test";
import { tempDir } from "../../orchestrator/test/temp.mjs";
import { createMissionControl } from "../server.mjs";

const ICONS = [
  { path: "/icon-192.png", type: /^image\/png$/, sha256: "64b1c13425cc3960927e6973ea8e1afb44e2267c2c236db53d48080f6123d08a" },
  { path: "/icon.svg", type: /^image\/svg\+xml(; ?charset=utf-8)?$/, sha256: "7bdea7d47be872ed53e8ad6c292a9f850ffa60d3bbc071a65bd831e262a5a97a" },
  { path: "/icon-180.png", type: /^image\/png$/, sha256: "669f3700277035d6fb69b90179618d626e4a4cd3045d5aaeb7a708eb10eb4211" },
];

const NOT_SERVED = [
  "/index.html",
  "/logo.svg",
  "/icon.svg/",
  "/icon%2esvg",
  "/..",
  "/x/..",
  "/../server.mjs",
  "/..%2fserver.mjs",
  "/%2e%2e/server.mjs",
  "/%2e%2e%2fserver.mjs",
  "/..%5cserver.mjs",
  "/./icon.svg",
  "/x/../icon.svg",
  "/%2e%2e/icon.svg",
  "/x/%2E%2E/icon.svg",
  "/api/../icon.svg",
  "/icon.svg/../../server.mjs",
  "/icon.svg/..%2f..%2fserver.mjs",
];

let server;
let page;

function ask(path) {
  return new Promise((resolve, reject) => {
    const sent = request({ host: "127.0.0.1", port: server.address().port, path }, async (res) => {
      const body = Buffer.concat(await res.toArray());
      resolve({ status: res.statusCode, type: res.headers["content-type"], body });
    });
    sent.on("error", reject);
    sent.end();
  });
}

before(async () => {
  server = createMissionControl({ home: tempDir("brand-"), claudeHome: tempDir("brand-claude-"), token: "open-sesame" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  page = (await ask("/")).body.toString("utf8");
});

after(() => server.close());

const links = () => (page.match(/<link\b[^>]*>/g) ?? []).map((tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value])));

test("the old name is nowhere in the page", () => {
  assert.match(page, /<html/);
  assert.doesNotMatch(page, /motherlode/i);
});

test("the browser tab and an iPhone's home screen carry the name Achentic", () => {
  assert.equal(page.match(/<title>([^<]*)<\/title>/)?.[1], "Achentic · Mission control");
  assert.match(page, /<meta name="apple-mobile-web-app-title" content="Achentic">/);
});

test("the page names the tab icon, its fallback picture, the home screen icon and its own stylesheet", () => {
  assert.deepEqual(links(), [
    { rel: "icon", href: "/icon-192.png", type: "image/png", sizes: "192x192" },
    { rel: "icon", href: "/icon.svg", type: "image/svg+xml", sizes: "any" },
    { rel: "apple-touch-icon", href: "/icon-180.png" },
    { rel: "stylesheet", href: "/page.css" },
  ]);
});

for (const { path, type, sha256 } of ICONS) {
  test(`${path} is the delivered file, given without the access word`, async () => {
    const got = await ask(path);
    assert.equal(got.status, 200);
    assert.match(got.type, type);
    assert.equal(createHash("sha256").update(got.body).digest("hex"), sha256);
  });
}

test("no other file and no path with .. in it is given", async () => {
  const answers = await Promise.all(NOT_SERVED.map(async (path) => [path, (await ask(path)).status]));
  assert.deepEqual(answers, NOT_SERVED.map((path) => [path, 404]));
});

test("the tickets still need the access word", async () => {
  assert.equal((await ask("/api/overview")).status, 401);
});

test("the page opens in the browser as before, without a full-screen mode", () => {
  assert.doesNotMatch(page, /mobile-web-app-capable|rel="manifest"/);
});
