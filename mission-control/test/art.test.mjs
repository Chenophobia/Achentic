import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { H, W } from "../public/art/core.mjs";
import { ROOMS, roomFor } from "../public/art/rooms/index.mjs";
import { WALK_MS, createScene } from "../public/art/scene.mjs";
import { createMissionControl } from "../server.mjs";

const ROLES = ["dev", "research", "design", "frontend", "backend", "qa", "review"];
const crew = [...ROLES.map((role) => ({ role, key: role, state: "working" })), { role: "qa", auto: true, key: "robot", state: "working" }];
let server;
let base;

before(async () => {
  const root = mkdtempSync(join(tmpdir(), "art-"));
  server = createMissionControl({ home: join(root, "home"), claudeHome: join(root, "claude"), token: "word" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test("every cave has its own mineral, places to dig inside the picture and paints the whole frame, empty or full", () => {
  assert.equal(Object.keys(ROOMS).length, 11);
  assert.equal(new Set(Object.values(ROOMS).map((room) => room.mineral)).size, 11);
  for (const [name, room] of Object.entries(ROOMS)) {
    assert.equal(room.name, name);
    assert.ok(room.title.length > 0, name);
    assert.equal(room.stations.length, 5, `${name} stations`);
    assert.equal(room.stations.filter((station) => station.pose === "mine").length, 4, `${name} places to dig`);
    assert.ok(room.mineral.length > 0, name);
    for (const station of room.stations) {
      assert.ok(["mine", "act"].includes(station.pose), name);
      assert.ok(station.x >= 10 && station.x <= W - 10 && station.y >= 70 && station.y <= H - 2, `${name} station at ${station.x},${station.y}`);
    }
    for (const members of [[], crew]) {
      const scene = createScene();
      scene.update(room, { launched: true }, members, 0);
      for (const t of [0, 950, 4321, 61000]) {
        const { data } = scene.draw(t);
        for (let i = 3; i < data.length; i += 4) assert.equal(data[i], 255, `${name} left a hole at t=${t}`);
      }
    }
  }
});

test("a ticket's cave follows what is happening to it", () => {
  const building = (phase, members) => roomFor({ status: "building", phase, crew: members }).room.name;
  const lead = (role) => ({ role, lead: true, state: "working" });
  const helper = (role) => ({ role, state: "working" });
  assert.equal(building(2, [lead("dev"), helper("frontend")]), "gold");
  assert.equal(building(1, [lead("dev")]), "amethyst");
  assert.equal(building(2, [lead("dev"), helper("design"), helper("design")]), "amethyst");
  assert.equal(building(2, [lead("dev"), helper("research"), helper("research")]), "sapphire");
  assert.equal(building(3, [{ role: "qa", auto: true, state: "working" }]), "emerald");
  assert.equal(building(3, [lead("review"), { role: "research", state: "left" }]), "diamond");
  assert.equal(roomFor({ status: "waiting" }).room.name, "copper");
  assert.equal(roomFor({ status: "queued" }).room.name, "coal");
  assert.equal(roomFor({ status: "blocked" }).room.name, "obsidian");
  assert.equal(roomFor({ status: "review" }).room.name, "ruby");
  assert.equal(roomFor({ status: "review" }).state, undefined);
  const now = Date.parse("2026-12-16T12:00:00Z");
  assert.deepEqual(roomFor({ status: "merged", updatedAt: "2026-12-16T03:00:00Z" }, now).state, { launched: true });
  assert.equal(roomFor({ status: "merged", updatedAt: "2026-12-10T03:00:00Z" }, now).room.name, "silver");
  assert.equal(roomFor({ status: "done" }).room.name, "opal");
  assert.equal(roomFor({ status: "rejected" }).room.name, "opal");
});

test("an agent walks in to a free place, stays while it works, walks out and frees the place", () => {
  const scene = createScene();
  const room = ROOMS.gold;
  const dev = { role: "dev", key: "a" };
  const qa = { role: "qa", key: "b" };
  assert.equal(scene.update(room, undefined, [dev], 1000), 0);
  assert.equal(scene.cast[0].since, -Infinity);
  assert.equal(scene.cast[0].station.pose, "mine");
  scene.update(room, undefined, [dev, qa], 2000);
  assert.equal(scene.cast[1].since, 2000);
  assert.equal(scene.cast[1].station.pose, "mine");
  const walking = scene.draw(2000 + WALK_MS / 2).data.slice();
  const arrived = scene.draw(2000 + WALK_MS / 2 + 4000).data.slice();
  assert.notDeepEqual(walking, arrived);
  scene.update(room, undefined, [dev], 9000);
  assert.equal(scene.cast[1].until, 9000);
  scene.update(room, undefined, [dev], 9000 + WALK_MS + 1);
  assert.deepEqual(scene.cast.map((entry) => entry.member.key), ["a"]);
  const many = Array.from({ length: 8 }, (_, index) => ({ role: "dev", key: `m${index}` }));
  assert.equal(scene.update(room, undefined, many, 20000), 8 - (room.stations.length - 1));
  scene.update(ROOMS.emerald, undefined, [qa], 30000);
  assert.deepEqual(scene.cast.map((entry) => entry.member.key), ["b"]);
});

test("the page's drawing code is served without the access word, and nothing else under that path is", async () => {
  const scene = await fetch(`${base}/art/scene.mjs`);
  assert.equal(scene.status, 200);
  assert.match(scene.headers.get("content-type"), /text\/javascript/);
  assert.match(await scene.text(), /export function createScene/);
  assert.equal((await fetch(`${base}/art/rooms/coal.mjs`)).status, 200);
  assert.equal((await fetch(`${base}/art/rooms/nowhere.mjs`)).status, 404);
  assert.equal((await fetch(`${base}/art/%2e%2e/%2e%2e/server.mjs`)).status, 404);
  assert.equal((await fetch(`${base}/art/rooms/Coal.mjs`)).status, 404);
  assert.equal((await fetch(`${base}/api/overview`)).status, 401);
});
