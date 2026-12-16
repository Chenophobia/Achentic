import { H, P, W, box, disc, dot, frame, glow, line, noise, tick } from "../core.mjs";
import { FLOOR, MINERALS, REACH, drip, ground, ore } from "../cavekit.mjs";

const amethyst = MINERALS.amethyst;
const DARK = "#0e0916";
const FAR = ["#2c1748", "#46287a", "#6a48a6"];
const DEEP = ["#43206c", "#7446b4", "#b48ae8"];
const MID = ["#5d275d", "#8b5fbf", "#e3c8ff"];
const ROSE = ["#7d2f86", "#c672dc", "#ffd3f6"];
const PINK = "#ff7fc0";
const HOT = "#ffc2e6";
const CX = 78;
const CY = 33;

let wall;

function point(buf, x, y, toX, toY, long, tones) {
  const far = Math.hypot(toX - x, toY - y) || 1;
  const ux = (toX - x) / far;
  const uy = (toY - y) / far;
  const tipX = x + ux * long;
  const tipY = y + uy * long;
  disc(buf, Math.round(x - ux), Math.round(y - uy), 2, "#170c2a", 0.75);
  const lit = ux * 0.6 + uy > 0 ? 1 : -1;
  for (const [side, tone] of [[-2.3, 0], [-1.2, 0], [2.3, 2], [1.2, 1], [0, 1]]) {
    const k = side * lit;
    line(buf, Math.round(x - uy * k), Math.round(y + ux * k), Math.round(tipX), Math.round(tipY), tones[tone]);
  }
  dot(buf, tipX, tipY, tones[2]);
}

function buildWall() {
  const made = frame(W, H);
  for (let y = 0; y < FLOOR + 3; y += 1) for (let x = 0; x < W; x += 1) {
    const dx = (x - CX) / 90;
    const dy = (y - CY) / 40;
    const angle = Math.atan2(dy, dx);
    const d = Math.sqrt(dx * dx + dy * dy) + Math.sin(angle * 7) * 0.025 + Math.sin(angle * 3 + 1) * 0.03;
    let color;
    if (d > 1.1) color = noise(x >> 1, y >> 1) > 0.7 ? "#261a36" : noise(x >> 2, (y >> 1) + 9) > 0.6 ? "#150d20" : "#1c1229";
    else if (d > 1.065) color = "#efe6f7";
    else if (d > 1.04) color = "#8f78bb";
    else if (d > 1.015) color = "#d6c2ee";
    else if (d > 0.985) color = "#5c4290";
    else if (d > 0.965) color = "#b79fe0";
    else {
      const q = d + (noise(x, y) - 0.5) * 0.14;
      color = q > 0.78 ? "#1f1136" : q > 0.58 ? "#291646" : q > 0.38 ? "#341c58" : "#40246c";
    }
    dot(made, x, y, color);
  }
  const ramps = [
    ["#2a1548", "#3f2470", "#5a3a96"],
    ["#301850", "#48297e", "#6845a8"],
    ["#371c5c", "#52308c", "#7a54bc"],
    ["#40226a", "#5f3a9e", "#8f68d0"],
    ["#4a2878", "#6f46b2", "#a67fe2"],
    ["#55308a", "#8054c6", "#c3a0f2"],
    ["#623a9c", "#946ad8", "#e3c8ff"],
  ];
  for (let ring = 0; ring < 7; ring += 1) {
    const f = 0.94 - ring * 0.125;
    const count = Math.floor(38 * f) + 7;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + ring * 0.37 + noise(i, ring) * 0.08;
      const reach = f + (noise(i, ring + 20) - 0.5) * 0.07;
      const x = CX + Math.cos(angle) * 90 * reach;
      const y = CY + Math.sin(angle) * 40 * reach;
      if (y > FLOOR + 2 || y < -4 || x < -4 || x > W + 4) continue;
      const long = 5 + noise(i, ring + 40) * 4 - ring * 0.3;
      point(made, x, y, CX, CY, long, ramps[ring]);
    }
  }
  glow(made, CX, CY, 30, "#c3a3e6", 0.3);
  glow(made, CX, CY, 12, "#ffe6ff", 0.3);
  for (let x = 0; x < W; x += 1) {
    const drop = Math.round(2 + Math.sin(x / 9) * 1.2 + noise(x >> 2, 77) * 2 + Math.max(0, Math.abs(x - CX) - 50) * 0.08);
    box(made, x, 0, 1, drop, "#150d20");
    dot(made, x, drop, DARK, 0.6);
  }
  box(made, 0, 0, W, 2, DARK, 0.6);
  return made;
}

function shard(buf, x, base, tall, wide, lean, tones, down = false) {
  const half = Math.floor(wide / 2);
  for (let j = 0; j < tall; j += 1) {
    const reach = Math.min(half, Math.floor(j * 0.75));
    const cx = x + Math.round((lean * (tall - j)) / tall);
    const y = down ? base + tall - 1 - j : base - tall + 1 + j;
    const fade = j > tall - 5;
    for (let i = -reach; i <= reach; i += 1) dot(buf, cx + i, y, i < 0 ? tones[1] : i === 0 ? (j < tall * 0.6 ? tones[2] : tones[1]) : tones[0]);
    if (reach > 1) { dot(buf, cx - reach, y, tones[2], 0.55); dot(buf, cx + reach, y, DARK, 0.35); }
    if (reach === half && j === Math.ceil(half / 0.75)) for (let i = -reach; i < 0; i += 1) dot(buf, cx + i, y, tones[2], 0.7);
    if (fade) box(buf, cx - reach, y, reach * 2 + 1, 1, DARK, 0.12 * (j - tall + 6));
  }
}

function twinkle(buf, x, y, t, seed, color = P.white) {
  const phase = tick(t + seed * 613, 150) % 19;
  if (phase > 3) return;
  dot(buf, x, y, color);
  if (phase === 1 || phase === 2) {
    dot(buf, x - 1, y, color, 0.6); dot(buf, x + 1, y, color, 0.6); dot(buf, x, y - 1, color, 0.6); dot(buf, x, y + 1, color, 0.6);
    if (phase === 1) { dot(buf, x - 2, y, color, 0.3); dot(buf, x + 2, y, color, 0.3); dot(buf, x, y - 2, color, 0.3); dot(buf, x, y + 2, color, 0.3); }
  }
}

function hanging(buf, x, t, size) {
  shard(buf, x - 6, 1, Math.round(9 * size), 5, -1, FAR, true);
  shard(buf, x + 6, 1, Math.round(11 * size), 5, 2, DEEP, true);
  shard(buf, x, 1, Math.round(17 * size), 7, 0, MID, true);
  shard(buf, x - 3, 1, Math.round(12 * size), 5, -2, DEEP, true);
  shard(buf, x + 3, 1, Math.round(7 * size), 3, 1, ROSE, true);
  twinkle(buf, x, Math.round(17 * size) - 2, t, x);
  twinkle(buf, x + 6, Math.round(11 * size) - 2, t, x + 5, HOT);
  glow(buf, x, 10, 12, MID[1], 0.16);
}

function mother(buf, x, base, t) {
  glow(buf, x, base - 12, 24, "#12081f", 0.6);
  shard(buf, x - 15, base, 10, 5, -4, FAR);
  shard(buf, x + 15, base, 12, 5, 4, FAR);
  shard(buf, x - 9, base, 19, 7, -4, DEEP);
  shard(buf, x + 9, base, 22, 7, 4, DEEP);
  shard(buf, x + 4, base, 15, 5, 2, ROSE);
  shard(buf, x, base, 31, 9, 0, MID);
  shard(buf, x - 4, base, 13, 5, -1, ROSE);
  shard(buf, x - 12, base, 7, 3, -1, MID);
  shard(buf, x + 12, base, 6, 3, 1, MID);
  const pulse = 0.5 + 0.5 * Math.sin(t / 900);
  glow(buf, x, base - 20, 20, "#d9b8ff", 0.14 + pulse * 0.1);
  twinkle(buf, x, base - 28, t, 1);
  twinkle(buf, x - 11, base - 16, t, 2, HOT);
  twinkle(buf, x + 12, base - 19, t, 3);
  twinkle(buf, x + 5, base - 12, t, 4, HOT);
}

function shafts(buf, t) {
  const shimmer = 0.5 + 0.5 * Math.sin(t / 1400);
  for (let y = 3; y < FLOOR + 4; y += 1) {
    box(buf, Math.round(44 + y * 0.42), y, 7 + Math.round(y * 0.1), 1, "#e3c8ff", 0.07 + shimmer * 0.04);
    box(buf, Math.round(60 + y * 0.3), y, 4 + Math.round(y * 0.06), 1, "#ffd3f6", 0.06 + (1 - shimmer) * 0.04);
    box(buf, Math.round(112 - y * 0.2), y, 5 + Math.round(y * 0.07), 1, "#c3a3e6", 0.05 + shimmer * 0.03);
  }
  for (let i = 0; i < 6; i += 1) {
    const y = 6 + ((noise(i, 3) * 50 + t / (140 + i * 20)) % 50);
    const x = 46 + y * 0.42 + noise(i, 4) * 8;
    dot(buf, x, y, P.white, 0.5 + 0.4 * Math.sin(t / 200 + i));
  }
}

function pond(buf, x, y, w, t) {
  for (let j = 0; j < 6; j += 1) {
    const inset = [5, 2, 0, 0, 2, 6][j];
    box(buf, x + inset, y + j, w - inset * 2, 1, j < 2 ? "#4a28a0" : j < 4 ? "#6a3fd0" : "#3d2187");
    dot(buf, x + inset - 1, y + j, DARK, 0.6); dot(buf, x + w - inset, y + j, DARK, 0.6);
  }
  box(buf, x + 5, y, w - 10, 1, "#b796f2", 0.9);
  box(buf, x + 2, y + 5, w - 4, 1, "#8b5fbf", 0.5);
  for (const [dx, color, long] of [[18, "#c79af5", 4], [14, "#9a74e6", 2], [23, "#9a74e6", 3], [20, "#ffd3f6", 2], [9, "#7b56c8", 2], [28, "#7b56c8", 2]]) {
    const wob = Math.round(Math.sin(t / 420 + dx) * 1);
    for (let j = 0; j < long; j += 1) dot(buf, x + dx + (j % 2 ? wob : 0), y + 1 + j, color, 0.85 - j * 0.12);
  }
  for (let i = 0; i < 4; i += 1) {
    const sx = x + 4 + ((tick(t, 240) + i * 9) % (w - 10));
    box(buf, sx, y + 1 + (i % 4), 3 - (i % 2), 1, i % 2 ? HOT : P.white, 0.55);
  }
  const cycle = (t % 2600) / 2600;
  const ring = Math.floor(cycle * 6);
  if (cycle > 0.15) { dot(buf, x + 30 - ring, y + 2, P.white, 0.8 - cycle * 0.8); dot(buf, x + 31 + ring, y + 2, P.white, 0.8 - cycle * 0.8); if (ring > 1) box(buf, x + 30 - ring + 1, y + 1, ring * 2 - 1, 1, "#c79af5", 0.5 - cycle * 0.5); }
  else dot(buf, x + 30, y - 4 + Math.floor(cycle * 30), "#e3c8ff");
  const pulse = 0.5 + 0.5 * Math.sin(t / 1100);
  glow(buf, x + w / 2, y + 1, 22, "#a274ff", 0.16 + pulse * 0.1);
}

function mushroom(buf, x, base, tall, t, seed) {
  const pulse = 0.5 + 0.5 * Math.sin(t / 520 + seed * 1.9);
  box(buf, x, base - tall, 1, tall, "#f4dcec");
  const big = tall > 3;
  const cap = pulse > 0.5 ? HOT : PINK;
  if (big) { box(buf, x - 2, base - tall - 1, 5, 2, PINK); box(buf, x - 1, base - tall - 2, 3, 1, cap); dot(buf, x - 1, base - tall - 1, P.white, 0.5 + pulse * 0.5); dot(buf, x + 1, base - tall - 2, P.white, pulse); box(buf, x - 2, base - tall, 5, 1, "#b23a86", 0.8); dot(buf, x, base - tall, "#f4dcec"); }
  else { box(buf, x - 1, base - tall - 1, 3, 1, cap); dot(buf, x, base - tall - 2, PINK); }
  glow(buf, x, base - tall - 1, big ? 7 : 5, PINK, 0.2 + pulse * 0.3);
  const life = ((t + seed * 977) % 4200) / 4200;
  if (big) dot(buf, x + Math.sin(life * 9 + seed) * 2, base - tall - 3 - life * 14, HOT, 0.9 * (1 - life));
}

function scaffold(buf, x, t) {
  const base = FLOOR + 3;
  for (const px of [x, x + 22]) {
    box(buf, px, 27, 2, base - 27, P.wood); box(buf, px, 27, 1, base - 27, P.tan);
    box(buf, px, base - 1, 2, 1, P.brown);
  }
  line(buf, x + 2, 36, x + 21, base - 4, P.brown); line(buf, x + 21, 36, x + 2, base - 4, P.brown);
  box(buf, x + 1, 44, 22, 1, P.brown);
  box(buf, x - 4, 30, 32, 3, P.wood); box(buf, x - 4, 30, 32, 1, P.tan); box(buf, x - 4, 32, 32, 1, P.brown);
  for (let i = 0; i < 4; i += 1) dot(buf, x - 2 + i * 9, 31, P.brown);
  box(buf, x + 22, 8, 2, 22, P.wood); box(buf, x + 22, 8, 1, 22, P.tan);
  box(buf, x - 8, 9, 32, 2, P.wood); box(buf, x - 8, 9, 32, 1, P.tan);
  line(buf, x + 21, 18, x + 13, 11, P.brown);
  box(buf, x, 22, 24, 1, "#cdbb94"); box(buf, x, 22, 1, 8, P.brown); box(buf, x + 11, 22, 1, 8, P.brown);
  const spin = tick(t, 160) % 4;
  disc(buf, x - 6, 13, 2, P.iron); dot(buf, x - 6, 13, P.steel);
  dot(buf, x - 6 + [0, 2, 0, -2][spin], 13 + [-2, 0, 2, 0][spin], P.fog);
  box(buf, x - 6, 11, 1, 1, P.brown);
  const lift = Math.round(8 + Math.sin(t / 2300) * 8);
  const top = 22 + lift;
  line(buf, x - 8, 14, x - 8, top, "#e0cfa4");
  line(buf, x - 4, 14, x + 1, 29, "#b9a67c");
  dot(buf, x + 1, 29, P.iron);
  line(buf, x - 11, top + 3, x - 8, top, "#e0cfa4"); line(buf, x - 5, top + 3, x - 8, top, "#e0cfa4");
  box(buf, x - 12, top + 3, 9, 6, P.wood); box(buf, x - 12, top + 3, 9, 1, P.tan); box(buf, x - 12, top + 8, 9, 1, P.brown); box(buf, x - 12, top + 5, 9, 1, P.iron);
  shard(buf, x - 10, top + 3, 4, 3, -1, MID); shard(buf, x - 7, top + 3, 6, 3, 0, ROSE); shard(buf, x - 5, top + 3, 3, 3, 1, DEEP);
  twinkle(buf, x - 7, top - 1, t, 9);
  box(buf, x + 15, 25, 5, 5, P.amber); box(buf, x + 16, 26, 3, 3, noise(tick(t, 130), 3) > 0.3 ? P.cream : P.gold); box(buf, x + 15, 24, 5, 1, P.iron); box(buf, x + 15, 29, 5, 1, P.iron); dot(buf, x + 17, 23, P.iron);
  glow(buf, x + 17, 27, 13, P.gold, 0.26 + noise(tick(t, 130), 5) * 0.08);
  box(buf, x + 4, 26, 6, 4, P.wood); box(buf, x + 4, 26, 6, 1, P.tan); shard(buf, x + 6, 26, 4, 3, 0, MID); shard(buf, x + 8, 26, 3, 3, 1, DEEP);
  for (let y = 34; y < base; y += 4) box(buf, x + 24, y, 5, 1, P.tan);
  box(buf, x + 24, 33, 1, base - 33, P.wood); box(buf, x + 29, 33, 1, base - 33, P.brown);
}

function geodeOre(buf, x, y, t, flip) {
  ore(buf, x, y, amethyst, t, flip);
  const cx = x + (flip ? -REACH : REACH);
  const top = y - 24;
  shard(buf, cx - 5, top + 6, 8, 5, -2, DEEP);
  shard(buf, cx + 5, top + 6, 9, 5, 2, DEEP);
  shard(buf, cx, top + 7, 13, 7, 0, MID);
  shard(buf, cx - 3, top + 15, 8, 5, -1, ROSE);
  shard(buf, cx + 3, top + 17, 9, 5, 1, MID);
  shard(buf, cx - 1, top + 22, 6, 3, 0, DEEP);
  twinkle(buf, cx, top - 3, t, x);
  twinkle(buf, cx + 3, top + 10, t, x + 3, HOT);
  twinkle(buf, cx - 4, top + 9, t, x + 6);
  glow(buf, cx, top + 6, 13, MID[1], 0.18);
}

function floorShards(buf, t) {
  for (let i = 0; i < 16; i += 1) {
    const x = 4 + Math.floor(noise(i, 51) * 152);
    const y = FLOOR + 5 + Math.floor(noise(i, 52) * 16);
    const tones = i % 4 === 0 ? ROSE : i % 2 ? MID : DEEP;
    box(buf, x, y, 2, 1, tones[1]); dot(buf, x, y - 1, tones[2]); dot(buf, x + 1, y, tones[0]);
    if (i % 5 === 0) { dot(buf, x - 1, y, tones[1]); dot(buf, x + 1, y - 2, tones[2], 0.8); }
    if (i % 3 === 0) twinkle(buf, x, y - 1, t, i + 30);
  }
}

function motes(buf, t, count, seed) {
  for (let i = 0; i < count; i += 1) {
    const x = (noise(i, seed) * W + Math.sin(t / 1700 + i) * 5 + t / (260 + i * 23)) % W;
    const y = FLOOR - ((noise(i, seed + 1) * 52 + t / (190 + i * 17)) % 52);
    const blink = 0.5 + 0.5 * Math.sin(t / (170 + i * 13) + i);
    const color = i % 3 === 0 ? HOT : i % 3 === 1 ? "#e3c8ff" : P.white;
    dot(buf, x, y, color, 0.25 + blink * 0.65);
    if (blink > 0.93 && i % 2 === 0) { dot(buf, x - 1, y, color, 0.4); dot(buf, x + 1, y, color, 0.4); dot(buf, x, y - 1, color, 0.4); dot(buf, x, y + 1, color, 0.4); }
  }
}

export default {
  name: "amethyst",
  title: "Amethyst geode",
  mineral: "Amethyst",
  door: { side: "left", y: 77 },
  stations: [
    { x: 16, y: 76, pose: "mine" },
    { x: 126, y: 76, pose: "mine", flip: true },
    { x: 60, y: 76, pose: "mine", flip: true },
    { x: 82, y: 76, pose: "mine" },
    { x: 144, y: 77, pose: "act" },
  ],
  back(buf, t) {
    if (wall === undefined) wall = buildWall();
    if (buf.w === W && buf.h === H) buf.data.set(wall.data);
    else box(buf, 0, 0, buf.w, buf.h, "#291646");
    for (let i = 0; i < 22; i += 1) {
      const angle = noise(i, 5) * Math.PI * 2;
      const reach = 0.25 + noise(i, 6) * 0.65;
      const x = Math.round(CX + Math.cos(angle) * 88 * reach);
      const y = Math.round(CY + Math.sin(angle) * 39 * reach);
      if (y > 3 && y < FLOOR - 2 && x > 2 && x < W - 2) twinkle(buf, x, y, t, i * 7, i % 4 === 0 ? HOT : P.white);
    }
    const breath = 0.5 + 0.5 * Math.sin(t / 1900);
    glow(buf, CX, CY, 26, "#e3c8ff", 0.06 + breath * 0.08);
    hanging(buf, 27, t, 1);
    hanging(buf, 104, t, 0.8);
    shard(buf, 50, 1, 8, 5, 1, DEEP, true); shard(buf, 55, 1, 5, 3, 0, FAR, true);
    shard(buf, 148, 2, 7, 5, -1, FAR, true); shard(buf, 6, 2, 9, 5, 1, FAR, true); shard(buf, 78, 1, 5, 3, 0, FAR, true);
    shard(buf, 44, FLOOR + 2, 14, 5, 3, FAR); shard(buf, 2, FLOOR + 2, 25, 9, -2, DEEP); shard(buf, 9, FLOOR + 2, 14, 5, 2, FAR); shard(buf, 6, FLOOR + 2, 9, 5, 1, ROSE);
    shard(buf, 36, FLOOR + 1, 9, 5, 2, FAR); shard(buf, 41, FLOOR + 1, 6, 3, 1, DEEP);
    shard(buf, 112, FLOOR + 1, 13, 5, -2, FAR); shard(buf, 117, FLOOR + 1, 8, 5, 1, DEEP);
    shard(buf, 158, FLOOR + 2, 16, 7, -1, FAR);
    mother(buf, 73, FLOOR + 2, t);
    scaffold(buf, 130, t);
    ground(buf, amethyst, { seed: 11 });
    for (let x = 0; x < W; x += 1) if (noise(x, 91) > 0.55) dot(buf, x, FLOOR + Math.round(Math.sin(x / 13 + 11) * 1.2), MID[1], 0.6);
    pond(buf, 52, FLOOR + 3, 44, t);
    floorShards(buf, t);
    for (const [x, tall, seed] of [[30, 5, 1], [33, 3, 2], [27, 2, 3], [100, 4, 4], [103, 2, 5], [48, 3, 6], [121, 5, 7], [124, 2, 8]]) mushroom(buf, x, FLOOR + 2 + (seed % 2), tall, t, seed);
    shafts(buf, t);
    geodeOre(buf, 16, 76, t, false);
    geodeOre(buf, 82, 76, t, false);
    drip(buf, 104, 15, t, "#e3c8ff");
    motes(buf, t, 14, 15);
    box(buf, 0, H - 4, W, 4, P.ink, 0.3);
    box(buf, 0, 0, 6, H, P.ink, 0.22); box(buf, W - 6, 0, 6, H, P.ink, 0.22);
  },
  front(buf, t) {
    for (let x = 0; x < 16; x += 1) {
      const tall = Math.round(6 - x * 0.4 + noise(x >> 1, 61) * 2);
      box(buf, x, H - tall, 1, tall, DARK);
      dot(buf, x, H - tall, MID[1], 0.5);
    }
    for (let x = 0; x < 24; x += 1) {
      const tall = Math.round(9 - x * 0.38 + noise(x >> 1, 62) * 2.4);
      box(buf, W - 1 - x, H - tall, 1, tall, DARK);
      dot(buf, W - 1 - x, H - tall, MID[1], 0.5);
    }
    shard(buf, 156, H - 6, 9, 5, 1, DEEP); shard(buf, 151, H - 5, 6, 3, -1, ROSE);
    twinkle(buf, 156, H - 13, t, 77);
    mushroom(buf, 146, H - 3, 4, t, 11);
    mushroom(buf, 142, H - 2, 2, t, 12);
    mushroom(buf, 5, H - 5, 4, t, 13);
    mushroom(buf, 9, H - 3, 2, t, 14);
    motes(buf, t, 5, 33);
  },
};
