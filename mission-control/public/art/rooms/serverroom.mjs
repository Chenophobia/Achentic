import { H, P, W, box, disc, dot, edge, glow, line, noise, text, tick } from "../core.mjs";
import { FLOOR, chair, desk, rack, screen, sign, wall } from "../kit.mjs";

const VOID = "#0a0d1a";
const DARK = "#161d36";
const GRID = "#26315a";
const CABLES = [P.red, P.sky, P.gold, P.lime, P.pink, P.violet];
const RACKS = [4, 22, 58, 76];
const BEAT = [0, 0, 0, -1, -1, 0, 0, 1, -5, 3, 0, 0, -1, -2, -1, 0, 0, 0, 0, 0];

function tray(buf, t) {
  for (let x = 6; x < 138; x += 33) box(buf, x, 0, 1, 3, P.iron);
  box(buf, 0, 2, 138, 5, VOID);
  box(buf, 0, 2, 138, 1, P.slate);
  box(buf, 0, 6, 138, 1, P.iron);
  for (let x = 2; x < 138; x += 6) dot(buf, x, 6, VOID);
  CABLES.slice(0, 3).forEach((color, k) => {
    box(buf, 0, 3 + k, 138, 1, color, 0.85);
    const at = Math.floor((t / (45 + k * 22) + k * 50) % 150);
    box(buf, at - 2, 3 + k, 3, 1, P.white, 0.9);
  });
  const spans = [[13, 30, 4], [31, 48, 3], [49, 66, 5], [67, 84, 4], [85, 110, 3], [111, 136, 5]];
  spans.forEach(([from, to, sag], k) => {
    const color = CABLES[(k + 3) % CABLES.length];
    let last = 7;
    for (let x = from; x <= to; x += 1) {
      const u = (x - from) / (to - from);
      const y = 7 + Math.round(Math.sin(u * Math.PI) * sag);
      dot(buf, x, y, color);
      if (y !== last) dot(buf, x, last, color);
      last = y;
    }
    const u = ((t / (900 + k * 170)) + k * 0.3) % 1;
    dot(buf, from + Math.round(u * (to - from)), 7 + Math.round(Math.sin(u * Math.PI) * sag), P.white);
  });
}

function drop(buf, x, t, seed) {
  for (let i = 0; i < 3; i += 1) {
    box(buf, x + i, 7, 1, 6, CABLES[(seed + i * 2) % CABLES.length]);
    dot(buf, x + i, 7 + ((tick(t, 110 + i * 40) + seed) % 6), P.white, 0.9);
  }
  box(buf, x - 1, 9, 5, 1, P.iron);
}

function details(buf, x, t, seed) {
  const y = 13;
  box(buf, x + 1, y + 2, 1, 39, P.teal);
  const run = (tick(t, 70) + seed * 9) % 52;
  if (run < 39) { dot(buf, x + 1, y + 2 + run, P.mint); if (run > 0) dot(buf, x + 1, y + 1 + run, P.sky); }
  const patch = y + 2 + (1 + (seed % 3)) * 4;
  box(buf, x + 2, patch, 13, 3, VOID);
  for (let i = 0; i < 6; i += 1) {
    const color = CABLES[(seed + i) % CABLES.length];
    dot(buf, x + 3 + i * 2, patch, color);
    box(buf, x + 3 + i * 2, patch + 1, 1, 1 + ((i + seed) % 3), color);
    if ((i + seed) % 3 === 2) dot(buf, x + 4 + i * 2, patch + 3, color);
  }
  const bays = y + 2 + (5 + (seed % 2)) * 4;
  box(buf, x + 2, bays, 13, 3, VOID);
  for (let i = 0; i < 4; i += 1) {
    box(buf, x + 3 + i * 3, bays, 2, 3, P.slate);
    box(buf, x + 3 + i * 3, bays, 2, 1, P.steel);
    dot(buf, x + 3 + i * 3, bays + 2, noise(seed * 5 + i, tick(t, 70 + i * 23)) > 0.5 ? P.gold : P.orange);
  }
  const panel = y + 2 + (8 - (seed % 2)) * 4;
  box(buf, x + 2, panel, 13, 3, "#0b2a3a");
  const fill = 2 + Math.floor((0.5 + 0.5 * Math.sin(t / 900 + seed)) * 8);
  box(buf, x + 3, panel + 1, fill, 1, P.sky);
  dot(buf, x + 3 + fill, panel + 1, P.ice);
  dot(buf, x + 13, panel + 1, tick(t, 500 + seed * 60) % 2 ? P.amber : P.brown);
  box(buf, x + 5, y, 7, 1, P.slate);
  line(buf, x + 4, y + 40, x + 13, y + 3, P.ice, 0.07);
  line(buf, x + 6, y + 40, x + 15, y + 3, P.ice, 0.05);
  box(buf, x, FLOOR - 1, 17, 1, P.sky, 0.5);
  box(buf, x + 1, FLOOR, 15, 2, P.sky, 0.22);
  box(buf, x + 3, FLOOR + 2, 11, 2, P.sky, 0.1);
}

function fan(buf, cx, cy, t, way) {
  disc(buf, cx, cy, 6, P.slate);
  disc(buf, cx, cy, 5, VOID);
  const turn = (t / 70) * way;
  for (let k = 0; k < 3; k += 1) {
    const a = turn + (k * Math.PI * 2) / 3;
    line(buf, cx, cy, cx + Math.round(Math.cos(a) * 4), cy + Math.round(Math.sin(a) * 4), P.steel);
    dot(buf, cx + Math.round(Math.cos(a + 0.5) * 3), cy + Math.round(Math.sin(a + 0.5) * 3), P.slate);
  }
  dot(buf, cx, cy, P.ice);
  dot(buf, cx - 4, cy - 4, P.fog);
}

function cooler(buf, t) {
  const x = 40;
  box(buf, x, 13, 17, 43, P.ink);
  box(buf, x + 1, 14, 15, 41, P.iron);
  box(buf, x, 13, 17, 1, P.slate);
  box(buf, x + 1, 14, 1, 41, P.slate);
  box(buf, x + 14, 15, 2, 40, "#283048");
  fan(buf, x + 8, 22, t, 1);
  fan(buf, x + 8, 37, t, -1.3);
  box(buf, x + 2, 45, 13, 7, VOID);
  text(buf, x + 3, 46, `${17 + (tick(t, 2100) % 3)}C`, P.mint);
  for (let i = 0; i < 6; i += 1) dot(buf, x + 3 + i * 2, 53, i <= (tick(t, 240) % 7) ? P.sky : P.navy);
  glow(buf, x + 8, 48, 8, P.mint, 0.14);
  box(buf, x, FLOOR - 1, 17, 1, P.mint, 0.4);
}

function lightTower(buf, t) {
  box(buf, 97, 33, 1, 22, P.slate);
  box(buf, 95, 54, 5, 2, P.iron);
  box(buf, 95, 54, 5, 1, P.slate);
  box(buf, 95, 19, 5, 1, P.steel);
  box(buf, 95, 20, 5, 4, P.wine);
  const warn = tick(t, 700) % 4 === 0;
  box(buf, 95, 24, 5, 4, warn ? P.gold : P.brown);
  box(buf, 95, 28, 5, 4, P.lime);
  box(buf, 95, 20, 1, 12, P.white, 0.25);
  box(buf, 99, 20, 1, 12, P.ink, 0.3);
  box(buf, 95, 32, 5, 1, P.ink);
  glow(buf, 97, 30, 8, P.lime, 0.22 + (tick(t, 400) % 2) * 0.06);
  if (warn) glow(buf, 97, 26, 7, P.gold, 0.3);
}

function monitors(buf, t) {
  box(buf, 101, 7, 37, 31, P.ink);
  box(buf, 101, 7, 37, 1, P.iron);
  box(buf, 103, 9, 33, 15, "#07131c");
  for (let x = 106; x < 136; x += 6) box(buf, x, 9, 1, 15, "#10283a");
  box(buf, 103, 16, 33, 1, "#10283a");
  const scroll = tick(t, 70);
  let last = 20;
  for (let i = 0; i < 33; i += 1) {
    const y = 20 + BEAT[(i + scroll) % BEAT.length];
    const head = (i + scroll) % BEAT.length;
    line(buf, 103 + i, last, 103 + i, y, head === 8 ? P.white : P.lime);
    last = y;
  }
  text(buf, 104, 10, "LIVE", P.fog);
  if (tick(t, 500) % 2) box(buf, 121, 11, 2, 2, P.red);
  const pulse = scroll % BEAT.length < 4;
  box(buf, 130, 10, 2, 2, pulse ? P.pink : P.wine);
  box(buf, 133, 10, 2, 2, pulse ? P.pink : P.wine);
  box(buf, 131, 11, 3, 2, pulse ? P.pink : P.wine);
  dot(buf, 132, 13, pulse ? P.pink : P.wine);
  screen(buf, 103, 27, 15, 9, t, "chart", P.ink);
  box(buf, 120, 27, 16, 9, "#10142a");
  for (let j = 0; j < 2; j += 1) for (let i = 0; i < 4; i += 1) {
    const id = j * 4 + i;
    const slow = noise(id, tick(t, 1900 + id * 170)) > 0.86;
    box(buf, 121 + i * 4, 28 + j * 3, 3, 2, slow ? (tick(t, 250) % 2 ? P.gold : P.amber) : P.green);
  }
  for (let i = 0; i < 14; i += 1) dot(buf, 121 + i, 34, i === tick(t, 90) % 14 ? P.ice : P.blue);
  glow(buf, 119, 20, 22, P.sky, 0.1);
  box(buf, 101, 38, 37, 1, P.iron);
}

function exit(buf, t) {
  box(buf, 140, 18, 20, 38, P.ink);
  box(buf, 141, 19, 19, 37, P.iron);
  box(buf, 141, 19, 19, 1, P.slate);
  box(buf, 141, 19, 1, 37, P.slate);
  box(buf, 146, 23, 9, 11, VOID);
  box(buf, 147, 24, 7, 9, "#12244a");
  line(buf, 148, 31, 152, 25, P.ice, 0.35);
  line(buf, 150, 32, 153, 28, P.ice, 0.2);
  edge(buf, 144, 38, 13, 13, "#283048");
  box(buf, 141, 52, 19, 4, P.slate);
  box(buf, 141, 52, 19, 1, P.steel);
  for (let x = 143; x < 159; x += 4) dot(buf, x, 54, P.iron);
  box(buf, 142, 36, 3, 6, VOID);
  dot(buf, 143, 37, tick(t, 800) % 5 === 0 ? P.lime : P.red);
  dot(buf, 143, 39, P.slate);
  dot(buf, 143, 40, P.slate);
  sign(buf, 141, 7, "EXIT", P.lime);
}

function vent(buf, t) {
  box(buf, 50, 64, 16, 8, VOID);
  edge(buf, 50, 64, 16, 8, P.slate);
  for (let y = 66; y < 71; y += 2) box(buf, 52, y, 12, 1, P.sky, 0.55 + (tick(t, 300) % 2) * 0.15);
  for (let j = 0; j < 26; j += 1) box(buf, 52 - Math.floor(j / 6), 64 - j, 12 + Math.floor(j / 3), 1, P.ice, 0.1 * (1 - j / 26));
  for (let i = 0; i < 12; i += 1) {
    const age = ((t + i * 330) % 3960) / 3960;
    const x = 54 + noise(i, 3) * 8 + Math.sin(age * 5 + i) * 3 + age * 4;
    const y = 67 - age * 30;
    const r = age < 0.15 ? 0 : age < 0.45 ? 1 : age < 0.8 ? 2 : 3;
    const alpha = Math.min(1, age * 8) * (1 - age) * 0.8;
    disc(buf, x + 1, y + 1, r, P.sky, alpha * 0.5);
    disc(buf, x, y, r, P.ice, alpha);
    if (r > 0) dot(buf, x - 1, y - 1, P.white, alpha);
  }
}

function pipes(buf, t) {
  box(buf, 101, 42, 39, 2, P.slate);
  box(buf, 101, 42, 39, 1, P.steel);
  box(buf, 101, 46, 39, 2, P.teal);
  box(buf, 101, 46, 39, 1, P.mint, 0.7);
  for (const x of [104, 122, 136]) { box(buf, x, 41, 2, 4, P.iron); box(buf, x, 45, 2, 4, P.iron); dot(buf, x, 41, P.slate); dot(buf, x, 45, P.slate); }
  const flow = tick(t, 120) % 9;
  for (let x = 101 + flow; x < 140; x += 9) if (x % 18 > 1) dot(buf, x, 47, P.white, 0.8);
  disc(buf, 113, 49, 3, P.ink);
  disc(buf, 113, 49, 2, P.fog);
  const needle = Math.sin(t / 700) * 0.6 - 1.2;
  line(buf, 113, 49, 113 + Math.round(Math.cos(needle) * 2), 49 + Math.round(Math.sin(needle) * 2), P.red);
  box(buf, 128, 50, 6, 5, P.gold);
  box(buf, 128, 50, 6, 1, P.cream);
  line(buf, 130, 51, 131, 52, P.ink);
  line(buf, 131, 52, 130, 53, P.ink);
  dot(buf, 131, 54, P.ink);
  for (let i = 0; i < 4; i += 1) dot(buf, 106 + i * 3, 44, P.ice, 0.7);
  dot(buf, 107, 45 + (tick(t, 260) % 6), P.ice, tick(t, 260) % 6 < 5 ? 0.8 : 0);
}

function cart(buf, t) {
  box(buf, 87, 76, 14, 2, P.ink, 0.4);
  box(buf, 88, 62, 1, 14, P.slate);
  box(buf, 99, 62, 1, 14, P.iron);
  box(buf, 88, 64, 12, 2, P.steel);
  box(buf, 88, 64, 12, 1, P.fog);
  box(buf, 88, 72, 12, 2, P.slate);
  box(buf, 88, 72, 12, 1, P.steel);
  box(buf, 86, 60, 3, 1, P.fog);
  box(buf, 86, 60, 1, 4, P.steel);
  disc(buf, 89, 77, 1, P.ink);
  disc(buf, 98, 77, 1, P.ink);
  box(buf, 90, 60, 8, 4, P.iron);
  box(buf, 90, 60, 8, 1, P.slate);
  dot(buf, 91, 62, tick(t, 330) % 2 ? P.lime : P.moss);
  dot(buf, 93, 62, P.gold);
  box(buf, 95, 62, 2, 1, VOID);
  box(buf, 90, 68, 5, 4, P.navy);
  box(buf, 90, 68, 5, 1, P.blue);
  box(buf, 96, 69, 3, 3, P.red);
  dot(buf, 96, 69, P.coral);
  line(buf, 95, 66, 97, 68, P.gold);
  line(buf, 97, 68, 95, 71, P.gold);
}

function floor(buf, t) {
  box(buf, 0, FLOOR, W, H - FLOOR, DARK);
  for (let x = 0; x < W; x += 16) for (let y = FLOOR; y < H; y += 8) if (((x / 16) + ((y - FLOOR) / 8)) % 2 === 0) box(buf, x, y, 16, 8, "#1a2340");
  for (let y = FLOOR; y < H; y += 8) box(buf, 0, y, W, 1, GRID);
  for (let x = 0; x < W; x += 16) box(buf, x, FLOOR, 1, H - FLOOR, GRID);
  for (let x = 0; x < W; x += 16) for (let y = FLOOR; y < H; y += 8) { dot(buf, x + 1, y + 1, P.slate, 0.6); dot(buf, x + 15, y + 7, VOID); }
  box(buf, 0, FLOOR, W, 2, P.ink, 0.45);
  const chase = tick(t, 180) % 10;
  for (let i = 0; i < 10; i += 1) box(buf, 4 + i * 16, H - 1, 6, 1, i === chase ? P.mint : P.teal, i === chase ? 0.9 : 0.5);
}

export default {
  name: "serverroom",
  title: "Server room",
  door: { side: "right", y: 77 },
  stations: [
    { x: 114, y: 73, pose: "type" },
    { x: 76, y: 77, pose: "act" },
    { x: 16, y: 77, pose: "act" },
    { x: 38, y: 77, pose: "act" },
  ],
  back(buf, t) {
    wall(buf, ["#0d1224", "#11182e", "#161f3a"], P.ink);
    for (let x = 0; x < W; x += 20) box(buf, x, 7, 1, FLOOR - 10, VOID, 0.5);
    floor(buf, t);
    tray(buf, t);
    RACKS.forEach((x, k) => {
      drop(buf, x + 7, t, k * 2 + 1);
      rack(buf, x, 13, 17, 43, t + k * 977);
      details(buf, x, t, k + 1);
    });
    drop(buf, 47, t, 4);
    cooler(buf, t);
    lightTower(buf, t);
    monitors(buf, t);
    pipes(buf, t);
    exit(buf, t);
    vent(buf, t);
    cart(buf, t);
    chair(buf, 114, 73, P.navy, P.blue);
    box(buf, 100, 74, 36, 5, VOID, 0.4);
  },
  front(buf, t) {
    desk(buf, 114, 73, t, { top: P.steel, side: P.slate, dark: P.iron, device: "monitor", glowColor: P.sky, extra: "mug" });
    box(buf, 103, 64, 30, 1, P.fog);
    box(buf, 119, 70, 9, 4, VOID);
    for (let i = 0; i < 4; i += 1) dot(buf, 120 + i * 2, 71, noise(i, tick(t, 210 + i * 60)) > 0.4 ? [P.lime, P.sky, P.amber, P.lime][i] : P.navy);
    box(buf, 120, 73, 7, 1, P.teal);
  },
};
