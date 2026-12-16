import { H, P, W, box, disc, dot, glow, line, noise, tick } from "../core.mjs";
import { FLOOR, MINERALS, bat, cart, cavern, cluster, drip, dust, ground, lantern, ore, pile, seam, stalactite, stalagmite } from "../cavekit.mjs";

const ruby = MINERALS.ruby;
const rock = { ...ruby, rock: ["#22111a", "#3b1d29", "#57303d"] };
const SHADE = "#0d0508";
const PIT = "#0a0407";
const WOOD0 = "#3c2418";
const B1 = "#a8782a";
const B2 = "#e0b050";
const B3 = "#fbe9a6";
const LOOP = 8000;
const RING = 900;
const UP = 3600;
const DOWN = 5200;
const LAND = 7400;
const CAGE_X = 72;
const REST = 58;
const TRAVEL = 53;

function ease(k) {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
}

function hoist(t, state) {
  if (!state?.launched) return { lift: 0, load: 1, ring: false, moving: 0, lamp: tick(t, 900) % 2 ? "amber" : "dim" };
  const p = t % LOOP;
  if (p < RING) return { lift: 0, load: 1, ring: true, moving: 0, lamp: tick(t, 120) % 2 ? "amber" : "dim" };
  if (p < UP) return { lift: ease((p - RING) / (UP - RING)), load: 1, ring: false, moving: 1, lamp: "amber" };
  if (p < DOWN) return { lift: 1, load: 0, ring: false, moving: 0, lamp: "green" };
  if (p < LAND) return { lift: 1 - ease((p - DOWN) / (LAND - DOWN)), load: 0, ring: false, moving: -1, lamp: "green" };
  return { lift: 0, load: (p - LAND) / (LOOP - LAND), ring: false, moving: 0, lamp: "green" };
}

function star(buf, x, y, color = ruby.gem[2]) {
  dot(buf, x, y, P.white);
  for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(buf, x + i, y + j, color, 0.65);
}

function shard(buf, x, y, len, dir, t, lean = 0) {
  const [deep, body, shine] = ruby.gem;
  const wide = Math.max(1, Math.round(len / 4));
  for (let j = 0; j < len; j += 1) {
    const half = Math.min(wide, Math.floor((len - 1 - j) / 2));
    const cx = x + Math.round((lean * j) / len);
    const yy = y + dir * j;
    box(buf, cx - half, yy, half * 2 + 1, 1, body);
    dot(buf, cx - half, yy, shine);
    if (half > 0) dot(buf, cx + half, yy, deep);
  }
  if (tick(t + x * 131, 170) % 15 < 2) star(buf, x + Math.round(lean / 2), y + dir * Math.floor(len / 2));
}

function ledge(buf, x, y, w) {
  box(buf, x, y, w, 2, rock.rock[2]); box(buf, x, y, w, 1, "#7a4a56"); box(buf, x + 1, y + 2, w - 2, 1, rock.rock[0]); box(buf, x + 3, y + 3, w - 7, 1, rock.rock[0], 0.7);
}

function post(buf, x, top, bottom) {
  box(buf, x, top, 3, bottom - top, P.wood); box(buf, x, top, 1, bottom - top, P.tan); box(buf, x + 2, top, 1, bottom - top, P.brown);
  for (let y = top + 6; y < bottom; y += 10) { dot(buf, x + 1, y, P.brown); dot(buf, x + 1, y + 3, WOOD0); }
}

function beam(buf, x, y, w) {
  box(buf, x, y, w, 3, P.wood); box(buf, x, y, w, 1, P.tan); box(buf, x, y + 2, w, 1, P.brown);
  dot(buf, x + 1, y + 1, P.steel); dot(buf, x + w - 2, y + 1, P.steel);
}

function wheel(buf, cx, cy, r, angle, spokes, rim, inner) {
  const steps = Math.round(r * 7);
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    dot(buf, cx + Math.round(c * r), cy + Math.round(s * r), s < -0.3 ? inner : rim);
    if (r > 5) dot(buf, cx + Math.round(c * (r - 1)), cy + Math.round(s * (r - 1)), WOOD0);
  }
  for (let i = 0; i < spokes; i += 1) {
    const a = angle + (i * Math.PI) / spokes;
    line(buf, cx - Math.cos(a) * (r - 1), cy - Math.sin(a) * (r - 1), cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), i === 0 ? inner : rim);
  }
}

function sparks(buf, x, y, t, seed, dir) {
  for (let i = 0; i < 5; i += 1) {
    const k = ((t / 55 + i * 2.3 + seed) % 7) / 7;
    const vx = (noise(i, seed + tick(t, 385)) - 0.3) * 9 * dir;
    const px = x + vx * k;
    const py = y - 2 + k * k * 9 - noise(i, seed + 3) * 3 * (1 - k);
    dot(buf, px, py, k < 0.3 ? P.white : k < 0.65 ? P.gold : P.orange, 1 - k * 0.6);
  }
  glow(buf, x, y, 5, P.gold, 0.35);
}

function winch(buf, t, h) {
  beam(buf, 37, 44, 27);
  line(buf, 39, 47, 44, 55, P.brown); line(buf, 61, 47, 56, 55, P.brown); box(buf, 43, 47, 2, 12, P.brown); box(buf, 56, 47, 2, 12, P.brown);
  const cx = 50;
  const cy = 33;
  line(buf, cx - 1, cy, cx - 8, 43, P.iron); line(buf, cx + 1, cy, cx + 8, 43, P.iron); line(buf, cx, cy, cx - 7, 43, P.slate); line(buf, cx, cy, cx + 7, 43, P.slate);
  box(buf, cx - 9, 43, 19, 1, P.iron);
  disc(buf, cx, cy, 4, "#c9b48a"); disc(buf, cx, cy, 3, P.sand);
  for (let j = -3; j <= 3; j += 2) box(buf, cx - 3, cy + j, 7, 1, P.tan, 0.7);
  wheel(buf, cx, cy, 9, h.lift * 13, 4, P.wood, P.tan);
  disc(buf, cx, cy, 1, B2); dot(buf, cx, cy, B3);
  const a = h.lift * 13;
  const hx = cx + Math.round(Math.cos(a) * 6);
  const hy = cy + Math.round(Math.sin(a) * 6);
  box(buf, hx, hy, 2, 2, P.red); dot(buf, hx, hy, P.coral);
  box(buf, 59, 37, 2, 7, P.iron); box(buf, 58, 35 + (h.moving ? 0 : 2), 4, 2, h.moving ? P.lime : P.red);
  if (h.moving) sparks(buf, cx + 2, cy - 5, t, 40, 1);
}

function ropes(buf, h, cageTop) {
  line(buf, 53, 25, 77, 8, P.sand); line(buf, 54, 26, 78, 9, "#8a7350", 0.6);
  if (cageTop - 3 > 13) box(buf, 80, 13, 1, cageTop - 16, P.sand);
  const wy = 15 + Math.round(h.lift * 27);
  disc(buf, 98, 11, 2, P.iron); dot(buf, 98, 11, P.steel); dot(buf, 97 + (Math.round(h.lift * 20) % 3), 10, P.fog);
  line(buf, 84, 6, 96, 10, P.sand);
  box(buf, 98, 13, 1, wy - 13, P.sand);
  box(buf, 95, wy, 7, 9, P.iron); box(buf, 95, wy, 7, 1, P.steel); box(buf, 95, wy, 1, 9, P.slate); box(buf, 101, wy + 1, 1, 8, P.ink);
  box(buf, 95, wy + 3, 7, 1, B1); box(buf, 95, wy + 6, 7, 1, B1); dot(buf, 95, wy + 3, B3); dot(buf, 95, wy + 6, B3);
  box(buf, 97, wy - 2, 3, 2, P.slate);
}

function cage(buf, t, h, by) {
  const top = by - 20;
  box(buf, CAGE_X, top + 2, 17, 17, PIT, 0.55);
  for (let x = CAGE_X + 3; x < CAGE_X + 16; x += 4) box(buf, x, top + 2, 1, 17, P.iron, 0.6);
  if (h.load > 0) {
    const rows = Math.ceil(h.load * 4);
    for (let row = 0; row < rows; row += 1) {
      const count = 5 - row;
      for (let i = 0; i < count; i += 1) {
        const px = CAGE_X + 1 + i * 3 + Math.floor(row * 1.5);
        const py = by - 4 - row * 3;
        box(buf, px, py, 3, 3, ruby.gem[1]); dot(buf, px, py, ruby.gem[2]); dot(buf, px + 1, py, ruby.gem[2], 0.6); box(buf, px + 1, py + 2, 2, 1, ruby.gem[0]);
      }
    }
    const wink = tick(t, 190) % 7;
    if (wink < 4) star(buf, CAGE_X + 3 + ((wink * 5) % 11), by - 5 - ((wink * 3) % 8));
    glow(buf, 80, by - 7, 13, ruby.gem[1], 0.3 * h.load);
  }
  box(buf, CAGE_X - 1, top, 19, 2, P.slate); box(buf, CAGE_X - 1, top, 19, 1, P.fog); dot(buf, CAGE_X - 1, top + 1, P.iron); dot(buf, CAGE_X + 17, top + 1, P.iron);
  box(buf, CAGE_X - 1, top + 2, 1, 18, P.steel); box(buf, CAGE_X + 17, top + 2, 1, 18, P.slate);
  box(buf, CAGE_X + 8, top + 2, 1, 6, P.slate, 0.8);
  box(buf, CAGE_X - 1, by - 10, 19, 1, P.slate, h.load > 0 ? 0.55 : 0.9);
  box(buf, CAGE_X - 2, by - 1, 21, 2, P.wood); box(buf, CAGE_X - 2, by - 1, 21, 1, P.tan); dot(buf, CAGE_X - 2, by, P.iron); dot(buf, CAGE_X + 18, by, P.iron);
  line(buf, 80, top - 3, CAGE_X + 2, top, P.steel); line(buf, 80, top - 3, CAGE_X + 14, top, P.iron); dot(buf, 80, top - 3, P.fog);
  const lampOn = tick(t, 300) % 2;
  dot(buf, CAGE_X + 8, top + 2, lampOn ? P.gold : P.amber);
}

function headframe(buf, t, state) {
  const h = hoist(t, state);
  const by = REST - Math.round(h.lift * TRAVEL);
  box(buf, 70, 0, 21, 15, PIT);
  box(buf, 70, 15, 21, FLOOR - 13, PIT, 0.5);
  for (let y = 16; y < FLOOR; y += 7) { box(buf, 71, y, 19, 1, WOOD0); dot(buf, 71, y, P.brown); }
  box(buf, 71, 6, 1, FLOOR - 5, P.slate, 0.8); box(buf, 89, 6, 1, FLOOR - 5, P.iron);
  line(buf, 72, 16, 88, 27, WOOD0); line(buf, 88, 16, 72, 27, WOOD0);
  box(buf, 66, FLOOR, 29, 3, P.brown); box(buf, 66, FLOOR, 29, 1, P.wood); for (let x = 68; x < 94; x += 5) dot(buf, x, FLOOR + 1, WOOD0);
  box(buf, 72, FLOOR - 1, 17, 2, PIT);
  cage(buf, t, h, by);
  if (h.moving > 0) for (let i = 0; i < 18; i += 1) {
    const x = 72 + Math.floor(noise(i, 801) * 17);
    const y = by + 1 + ((t / (24 + i * 3) + i * 7) % 36);
    if (y < FLOOR + 1) { dot(buf, x, y, i % 3 ? P.sand : P.cream, 0.95 - (y - by) / 50); if (i % 4 === 0) dot(buf, x, y - 1, P.tan, 0.5); }
  }
  const p = state?.launched ? t % LOOP : -1;
  if (p >= LAND && p < LAND + 450) { const k = (p - LAND) / 450; for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) disc(buf, Math.round(80 + side * (10 + k * 6 + i * 2)), Math.round(FLOOR - 1 - k * 3 - i), i === 0 ? 1 : 0, P.sand, 0.6 * (1 - k)); }
  if (h.moving) { dot(buf, 71, by - 12 + (tick(t, 60) % 3), P.gold); dot(buf, 89, by - 6 - (tick(t, 60) % 3), P.gold, 0.8); }
  post(buf, 67, 8, FLOOR + 1); post(buf, 91, 8, FLOOR + 1);
  line(buf, 60, FLOOR, 67, 34, P.brown); line(buf, 61, FLOOR, 68, 34, P.wood); line(buf, 100, FLOOR, 93, 34, P.brown); line(buf, 99, FLOOR, 92, 34, P.wood);
  box(buf, 64, 0, 33, 4, rock.rock[0]); box(buf, 64, 0, 33, 2, SHADE);
  beam(buf, 63, 4, 35);
  beam(buf, 65, 14, 31);
  ropes(buf, h, by - 20);
  disc(buf, 80, 9, 4, PIT);
  wheel(buf, 80, 9, 4, h.lift * 22, 3, P.steel, P.fog);
  dot(buf, 80, 9, B2);
  box(buf, 78, 7, 1, 5, P.iron, 0.5);
  if (h.moving) sparks(buf, 77, 7, t, 60, -1);
  box(buf, 74, 15, 13, 1, P.gold, 0.25);
  winch(buf, t, h);
  return h;
}

function signal(buf, t, h) {
  box(buf, 104, 17, 11, 23, P.brown); box(buf, 105, 18, 9, 21, P.wood); box(buf, 105, 18, 9, 1, P.tan); box(buf, 113, 19, 1, 20, WOOD0);
  dot(buf, 105, 19, P.steel); dot(buf, 113, 19, P.steel); dot(buf, 105, 38, P.steel); dot(buf, 113, 38, P.steel);
  const tone = h.lamp === "green" ? P.lime : h.lamp === "amber" ? P.gold : "#7a4a14";
  box(buf, 106, 19, 7, 1, P.iron); box(buf, 105, 20, 9, 1, P.slate);
  disc(buf, 109, 23, 3, P.ink); disc(buf, 109, 23, 2, tone); dot(buf, 108, 22, h.lamp === "dim" ? P.amber : P.white); dot(buf, 110, 24, h.lamp === "green" ? P.green : P.orange);
  if (h.lamp !== "dim") { glow(buf, 109, 23, 14, tone, 0.4); glow(buf, 109, 23, 5, P.white, 0.3); }
  const swing = h.ring ? (tick(t, 75) % 2 ? -1 : 1) : 0;
  box(buf, 109, 28, 1, 2, P.iron);
  box(buf, 108 + swing, 30, 3, 1, B3); box(buf, 107 + swing, 31, 5, 3, B2); dot(buf, 107 + swing, 31, B3); box(buf, 110 + swing, 32, 2, 2, B1); box(buf, 106 + swing, 34, 7, 1, B1); dot(buf, 106 + swing, 34, B3);
  dot(buf, 109 - swing * 2, 35, P.iron); dot(buf, 109 - swing * 2, 36, P.steel);
  if (h.ring) {
    const wave = tick(t, 75) % 3;
    for (const side of [-1, 1]) for (const far of [0, 3]) { const x = 109 + side * (6 + wave + far); dot(buf, x, 30, P.gold, far ? 0.7 : 1); box(buf, x + side, 31, 1, 3, far ? P.amber : P.gold); dot(buf, x, 34, P.gold, far ? 0.7 : 1); }
    glow(buf, 109, 32, 8, P.gold, 0.3);
  }
}

function trestle(buf, t) {
  for (const x of [117, 137, 156]) { box(buf, x, 44, 2, 16, P.brown); box(buf, x, 44, 1, 16, P.wood); }
  line(buf, 119, 46, 136, 57, WOOD0); line(buf, 136, 46, 119, 57, P.brown); line(buf, 139, 46, 155, 57, WOOD0); line(buf, 155, 46, 139, 57, P.brown);
  beam(buf, 114, 42, 46);
  for (let x = 116; x < W; x += 6) box(buf, x, 41, 3, 1, P.brown);
  box(buf, 114, 40, 46, 1, P.steel); box(buf, 114, 41, 1, 1, P.iron);
  box(buf, 114, 36, 2, 5, P.iron); box(buf, 113, 36, 4, 1, P.red);
  cart(buf, 127, 42, ruby, t);
  cart(buf, 148, 42, ruby, t + 500);
  box(buf, 137, 36, 2, 1, P.iron);
  glow(buf, 127, 27, 9, ruby.gem[1], 0.22); glow(buf, 148, 27, 9, ruby.gem[1], 0.22);
}

function pulse(buf, x, y, r, t, seed) {
  glow(buf, x, y, r, ruby.gem[1], 0.14 + 0.1 * Math.sin(t / 700 + seed * 1.9));
}

function corner(buf, x0, x1, peak, seed, top = false) {
  for (let x = x0; x < x1; x += 1) {
    const k = (x - x0) / (x1 - x0 - 1);
    const fall = seed % 2 ? k : 1 - k;
    const h = Math.round(peak * fall * fall + noise(Math.floor(x / 2), seed) * 2);
    if (h <= 0) continue;
    if (top) { box(buf, x, 0, 1, h, SHADE); dot(buf, x, h, SHADE, 0.5); }
    else { box(buf, x, H - h, 1, h, SHADE); dot(buf, x, H - h, "#4a2230"); }
  }
}

function embers(buf, t) {
  for (let i = 0; i < 9; i += 1) {
    const x = (noise(i, 830) * W + Math.sin(t / (600 + i * 80) + i) * 4) % W;
    const y = 70 - ((noise(i, 831) * 60 + t / (140 + i * 17)) % 60);
    dot(buf, x, y, i % 3 ? P.gold : P.coral, 0.25 + 0.5 * Math.abs(Math.sin(t / (260 + i * 30) + i)));
  }
}

export default {
  name: "ruby",
  title: "Ruby shaft",
  mineral: "Ruby",
  door: { side: "left", y: 77 },
  stations: [
    { x: 100, y: 76, pose: "mine" },
    { x: 60, y: 76, pose: "mine", flip: true },
    { x: 16, y: 76, pose: "mine" },
    { x: 144, y: 76, pose: "mine", flip: true },
    { x: 80, y: 78, pose: "act" },
  ],
  back(buf, t, state) {
    cavern(buf, rock, { seed: 11, ceiling: 9 });
    seam(buf, 2, 18, 30, ruby, t, 0.2);
    seam(buf, 116, 16, 34, ruby, t, -0.05);
    seam(buf, 22, 36, 14, ruby, t, 0.1);
    for (const [x, top, len] of [[8, 9, 8], [42, 9, 6], [56, 9, 9], [104, 9, 5], [134, 8, 7]]) stalactite(buf, x, top, len, rock);
    for (const [x, y, len, lean] of [[30, 9, 10, 1], [26, 9, 6, -1], [34, 9, 7, 2], [120, 8, 8, -1], [124, 8, 11, 1], [152, 8, 12, 0], [156, 8, 7, 2], [148, 8, 6, -2], [14, 9, 5, 0]]) shard(buf, x, y, len, 1, t, lean);
    pulse(buf, 30, 13, 10, t, 1); pulse(buf, 124, 13, 10, t, 2); pulse(buf, 152, 13, 10, t, 3);
    ledge(buf, 1, 46, 32);
    cluster(buf, 12, 46, ruby, t, 2);
    cluster(buf, 26, 46, ruby, t, 1);
    for (const [x, y, len, lean] of [[3, 46, 7, -1], [20, 46, 6, 1], [32, 46, 4, 1]]) shard(buf, x, y - 1, len, -1, t, lean);
    pulse(buf, 14, 36, 20, t, 4);
    for (const [x, y, len, lean] of [[36, 30, 5, -1], [39, 31, 4, 1], [110, 50, 5, 1], [113, 51, 4, -1], [158, 34, 6, 1]]) shard(buf, x, y, len, -1, t, lean);
    for (let i = 0; i < 5; i += 1) { const k = tick(t + i * 610, 420); if (k % 3 === 0) star(buf, 4 + Math.floor(noise(k, i + 850) * 152), 12 + Math.floor(noise(k, i + 860) * 40)); }
    trestle(buf, t);
    lantern(buf, 138, 13, t, P.gold, 5);
    ground(buf, rock, { seed: 11 });
    const h = headframe(buf, t, state);
    signal(buf, t, h);
    lantern(buf, 63, 18, t, P.gold, 4);
    stalagmite(buf, 4, FLOOR + 2, 7, rock, 5);
    stalagmite(buf, 110, FLOOR + 1, 5, rock, 4);
    pile(buf, 134, FLOOR + 4, ruby, t, 2);
    pile(buf, 8, FLOOR + 5, ruby, t, 2);
    ore(buf, 100, 76, ruby, t); ore(buf, 16, 76, ruby, t);
    drip(buf, 56, 19, t, P.rose);
    drip(buf, 134, 46, t, P.rose);
    bat(buf, t, 2, 20);
    bat(buf, t + 9000, 5, 28);
    dust(buf, t, P.gold, 9, 12);
    glow(buf, 80, 38, 44, P.orange, 0.08);
    glow(buf, 138, 20, 34, P.amber, 0.1);
    glow(buf, 60, 26, 30, P.amber, 0.1);
  },
  front(buf, t) {
    embers(buf, t);
    corner(buf, 0, 15, 9, 3);
    corner(buf, 146, 160, 9, 4);
    corner(buf, 0, 22, 8, 5, true);
    corner(buf, 136, 160, 8, 6, true);
    shard(buf, 3, 76, 6, -1, t, -1); shard(buf, 7, 78, 4, -1, t, 1); shard(buf, 156, 77, 6, -1, t, 1);
    glow(buf, 4, 74, 7, ruby.gem[1], 0.25); glow(buf, 156, 74, 7, ruby.gem[1], 0.25);
    for (let i = 0; i < 10; i += 1) { box(buf, i, 0, 1, H, SHADE, 0.5 * (1 - i / 10)); box(buf, W - 1 - i, 0, 1, H, SHADE, 0.5 * (1 - i / 10)); }
  },
};
