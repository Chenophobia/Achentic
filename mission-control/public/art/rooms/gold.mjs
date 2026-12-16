import { P, box, disc, dot, glow, line, noise, text, tick } from "../core.mjs";
import { FLOOR, MINERALS, bat, cart, cavern, crate, drip, dust, ground, ladder, lantern, ore, pile, rails, seam, stalactite, stalagmite, timber, torch } from "../cavekit.mjs";

const gold = MINERALS.gold;

function sluice(buf, t) {
  line(buf, 96, 20, 150, 34, P.wood); line(buf, 96, 21, 150, 35, P.brown); line(buf, 96, 18, 150, 32, P.tan);
  for (let i = 0; i < 54; i += 1) {
    const y = 19 + Math.round((i * 14) / 54);
    dot(buf, 96 + i, y, (i + tick(t, 70)) % 5 < 2 ? P.ice : P.sky);
    if ((i + tick(t, 70)) % 11 === 0) dot(buf, 96 + i, y, P.gold);
  }
  for (const x of [106, 124, 142]) { box(buf, x, 23 + Math.round(((x - 96) * 14) / 54), 2, 30, P.brown); box(buf, x, 23 + Math.round(((x - 96) * 14) / 54), 1, 30, P.wood); }
  for (let j = 0; j < 16; j += 1) dot(buf, 151 + (tick(t, 80) + j) % 2, 35 + j, j % 3 === (tick(t, 80) % 3) ? P.white : P.sky);
  box(buf, 145, 51, 13, 6, P.wood); box(buf, 145, 51, 13, 1, P.tan); box(buf, 146, 52, 11, 2, P.sky); dot(buf, 148 + (tick(t, 150) % 7), 52, P.white);
  box(buf, 88, 12, 10, 9, P.iron); box(buf, 88, 12, 10, 1, P.steel); dot(buf, 92, 16, tick(t, 400) % 2 ? P.sky : P.ice);
}

function ledge(buf, t) {
  box(buf, 8, 30, 40, 3, gold.rock[2]); box(buf, 8, 30, 40, 1, "#8a6444"); box(buf, 9, 33, 38, 1, gold.rock[0]);
  pile(buf, 18, 30, gold, t, 3);
  box(buf, 30, 21, 1, 9, P.amber); box(buf, 25, 21, 11, 1, P.amber);
  const tip = Math.round(Math.sin(t / 700) * 1);
  line(buf, 26, 22, 26, 25 + tip, P.steel); line(buf, 35, 22, 35, 25 - tip, P.steel);
  box(buf, 24, 26 + tip, 5, 1, P.amber); box(buf, 33, 26 - tip, 5, 1, P.amber);
  box(buf, 25, 25 + tip, 3, 1, P.gold); dot(buf, 34, 25 - tip, P.iron); dot(buf, 35, 25 - tip, P.iron);
  box(buf, 40, 25, 5, 5, P.sand); box(buf, 40, 24, 5, 1, P.tan); dot(buf, 42, 27, P.gold); line(buf, 41, 23, 43, 23, P.brown);
}

function nuggets(buf, t) {
  for (let i = 0; i < 26; i += 1) {
    const x = 6 + Math.floor(noise(i, 301) * 148);
    const y = 12 + Math.floor(noise(i, 302) * 40);
    box(buf, x, y, 2, 2, gold.gem[1]); dot(buf, x, y, gold.gem[2]); dot(buf, x + 1, y + 1, gold.gem[0]);
    if ((tick(t, 130) + i * 5) % 37 === 0) { dot(buf, x, y, P.white); dot(buf, x - 1, y, P.white, 0.6); dot(buf, x + 1, y - 1, P.white, 0.6); }
  }
}

export default {
  name: "gold",
  title: "Gold mine",
  mineral: "Gold",
  door: { side: "left", y: 77 },
  stations: [
    { x: 34, y: 76, pose: "mine" },
    { x: 78, y: 76, pose: "mine", flip: true },
    { x: 100, y: 76, pose: "mine" },
    { x: 144, y: 76, pose: "mine", flip: true },
    { x: 14, y: 78, pose: "act" },
  ],
  back(buf, t) {
    cavern(buf, gold, { seed: 3, ceiling: 9 });
    nuggets(buf, t);
    seam(buf, 50, 14, 40, gold, t, 0.12);
    seam(buf, 52, 38, 44, gold, t, -0.08);
    seam(buf, 4, 44, 30, gold, t, 0.15);
    for (const [x, top, length] of [[14, 8, 9], [44, 9, 6], [76, 10, 8], [128, 9, 7]]) stalactite(buf, x, top, length, gold);
    sluice(buf, t);
    ledge(buf, t);
    timber(buf, 52, 36, t, 15);
    box(buf, 62, 17, 21, 9, P.wood); box(buf, 62, 17, 21, 1, P.tan); box(buf, 62, 25, 21, 1, P.brown); text(buf, 65, 19, "GOLD", P.gold);
    lantern(buf, 72, 31, t, P.gold, 5);
    lantern(buf, 118, 14, t, P.gold, 4);
    torch(buf, 4, 40, t);
    ladder(buf, 50, 0, 12);
    glow(buf, 72, 44, 46, P.gold, 0.1);
    ground(buf, gold, { seed: 3 });
    rails(buf, FLOOR + 5);
    cart(buf, -24 + ((t / 50) % 230), FLOOR + 7, gold, t, true);
    stalagmite(buf, 122, FLOOR + 2, 7, gold, 5);
    ore(buf, 34, 76, gold, t);
    ore(buf, 100, 76, gold, t);
    for (const cx of [56, 122]) for (let i = 0; i < 5; i += 1) { const gx = cx - 5 + Math.floor(noise(i, cx) * 9); const gy = 55 + Math.floor(noise(i, cx + 1) * 16); box(buf, gx, gy, 4, 3, gold.gem[1]); box(buf, gx, gy, 3, 1, gold.gem[2]); box(buf, gx + 1, gy + 3, 3, 1, gold.gem[0]); }
    drip(buf, 76, 19, t);
    drip(buf, 128, 17, t);
    bat(buf, t, 1, 15);
    bat(buf, t + 4000, 5, 24);
    dust(buf, t, P.gold, 14, 3);
  },
  front(buf, t) {
    for (const [x, w, h] of [[0, 14, 7], [146, 14, 6]]) for (let j = 0; j < h; j += 1) box(buf, x === 0 ? 0 : 160 - w + j * 2, 80 - h + j, w - j * 2, 1, "#1c130f");
    crate(buf, 1, 79, gold);
    disc(buf, 156, 78, 3, "#1c130f");
    dust(buf, t, P.cream, 4, 9);
  },
};
