import { P, box, dot, glow, text, tick } from "../core.mjs";
import { FLOOR, chair, clock, desk, frameArt, lamp, planks, plant, rug, screen, shelf, sign, wall, windowPane } from "../kit.mjs";

export default {
  name: "devfloor",
  title: "Dev floor",
  door: { side: "left", y: 77 },
  stations: [
    { x: 42, y: 73, pose: "type" },
    { x: 82, y: 73, pose: "type" },
    { x: 122, y: 73, pose: "type" },
    { x: 146, y: 77, pose: "act" },
    { x: 20, y: 77, pose: "act" },
  ],
  back(buf, t) {
    wall(buf, ["#2a2f5b", "#313769", "#394078"]);
    planks(buf);
    windowPane(buf, 6, 8, 34, 26, t, "night");
    screen(buf, 50, 9, 40, 22, t, "code");
    box(buf, 68, 32, 4, 2, P.ink);
    sign(buf, 51, 36, "BUILD", P.gold);
    shelf(buf, 98, 8, 30, t, 2);
    clock(buf, 141, 12, t);
    frameArt(buf, 133, 24, 16, 12, 1);
    plant(buf, 152, FLOOR + 3, "fern", t);
    box(buf, 96, FLOOR - 14, 10, 14, P.fog); box(buf, 97, FLOOR - 13, 8, 5, P.sky); box(buf, 96, FLOOR - 3, 10, 3, P.steel);
    dot(buf, 101, FLOOR - 6, tick(t, 600) % 2 ? P.red : P.wine);
    rug(buf, 26, 62, 112, 16, P.navy, P.blue, P.sky);
    lamp(buf, 42, 6, t, P.gold);
    lamp(buf, 82, 4, t, P.gold);
    lamp(buf, 122, 6, t, P.gold);
    for (const x of [42, 82, 122]) chair(buf, x, 73);
    text(buf, 8, 40, "", P.ice);
    glow(buf, 70, 20, 26, P.sky, 0.1);
  },
  front(buf, t) {
    desk(buf, 42, 73, t, { device: "monitor", glowColor: P.mint, extra: "duck" });
    desk(buf, 82, 73, t, { device: "laptop", glowColor: P.sky, extra: "mug" });
    desk(buf, 122, 73, t, { device: "monitor", glowColor: P.gold, extra: "plant" });
  },
};
