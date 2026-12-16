import { H, P, W, box, disc, dot, glow, line, noise, tick } from "../core.mjs";
import { FLOOR, MINERALS, cavern, drip, ground, lantern, ore, seam } from "../cavekit.mjs";

const dia = MINERALS.diamond;
const ice = { ...dia, rock: ["#2f4d73", "#557ca3", "#8ab2d2"] };
const LIGHT = "#ffffff";
const MID = "#d6f1ff";
const DEEP = "#8cc4ea";
const RIM = "#4f83b6";
const SHADE = "#16223a";
const B0 = "#5a3d16";
const B1 = "#a8782a";
const B2 = "#e0b050";
const B3 = "#fbe9a6";
const RAINBOW = [P.rose, P.gold, P.lime, P.mint, P.sky, P.lilac];
const CRACK = 97;

function star(buf, x, y, color = MID, far = false) {
  dot(buf, x, y, P.white);
  for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { dot(buf, x + i, y + j, color, 0.75); if (far) dot(buf, x + i * 2, y + j * 2, color, 0.4); }
}

function prism(buf, x, base, tall, wide, lean, t, seed, dir = -1) {
  const hw = wide / 2;
  const sweep = ((t / 50 + seed * 31) % (tall + 60)) - 6;
  for (let j = 0; j < tall; j += 1) {
    const cx = x + (lean * j) / tall;
    const half = Math.min(hw, (tall - j) * 0.55);
    const left = Math.round(cx - half);
    const right = Math.round(cx + half);
    const a = Math.round(cx - half * 0.4);
    const b = Math.round(cx + half * 0.35);
    const y = base + dir * j;
    const tip = half < hw;
    for (let px = left; px <= right; px += 1) {
      dot(buf, px, y, px < a ? (tip ? MID : LIGHT) : px <= b ? (tip ? LIGHT : MID) : DEEP);
      const d = j - sweep + (px - cx) * 0.9;
      if (d > -3 && d < 3) dot(buf, px, y, RAINBOW[Math.floor(d + 3)], 0.62);
    }
    if (right - left > 3) { dot(buf, a, y, P.white); if ((j + seed) % 8 === 3) dot(buf, b - 1, y, DEEP, 0.7); }
    dot(buf, left, y, tip ? P.white : "#b5dcf5");
    if (right > left) dot(buf, right, y, RIM);
  }
  if (tick(t + seed * 400, 190) % 13 < 2) star(buf, Math.round(x + lean * 0.7), base + dir * Math.round(tall * 0.7), P.white, wide > 7);
}

function frost(buf, t) {
  for (let i = 0; i < 40; i += 1) {
    const x = Math.floor(noise(i, 601) * W);
    const y = 9 + Math.floor(noise(i, 602) * (FLOOR - 13));
    const w = 3 + Math.floor(noise(i, 603) * 8);
    box(buf, x, y, w, 1, P.white, 0.55);
    box(buf, x + 1, y + 1, Math.max(1, w - 3), 1, MID, 0.4);
    dot(buf, x + w, y + 1, P.white, 0.5);
    if (tick(t + i * 370, 240) % 19 === 0) star(buf, x + 1, y, P.white);
  }
}

function icicle(buf, x, top, len, wide = 3) {
  for (let j = 0; j < len; j += 1) {
    const half = Math.max(0, Math.round((wide / 2) * (1 - j / len) - 0.2));
    box(buf, x - half, top + j, half * 2 + 1, 1, MID);
    dot(buf, x - half, top + j, P.white);
    if (half > 0) dot(buf, x + half, top + j, DEEP);
  }
  dot(buf, x, top + len, P.white, 0.8);
}

function beamAt(y) {
  return [CRACK - (y - 6) * 0.42, 2.5 + (y - 6) * 0.2];
}

function shaft(buf, t) {
  const shimmer = 0.85 + 0.15 * Math.sin(t / 900);
  for (let y = 6; y < FLOOR + 6; y += 1) {
    const [cx, half] = beamAt(y);
    box(buf, Math.round(cx - half), y, Math.round(half * 2), 1, P.white, 0.26 * shimmer);
    box(buf, Math.round(cx - half * 0.45), y, Math.max(1, Math.round(half * 0.9)), 1, P.white, 0.18 * shimmer);
  }
  for (let i = 0; i < 16; i += 1) {
    const y = 8 + ((noise(i, 620) * 54 + t / (55 + i * 8)) % 54);
    const [cx, half] = beamAt(y);
    const x = cx + (noise(i, 621) - 0.5) * 2 * half + Math.sin(t / (500 + i * 60) + i) * 1.5;
    dot(buf, x, y, P.white, 0.95);
    if (i % 5 === 0) dot(buf, x + 1, y, MID, 0.7);
  }
}

function crack(buf, t) {
  const bright = 0.8 + 0.2 * Math.sin(t / 900);
  let x = CRACK - 5;
  for (let i = 0; i < 12; i += 1) {
    const h = 3 + Math.floor(noise(i, 640) * 5) + (i > 3 && i < 9 ? 3 : 0);
    box(buf, x, 0, 1, h, P.white); dot(buf, x, h, MID);
    x += 1;
  }
  glow(buf, CRACK, 5, 14, P.white, 0.4 * bright);
}

function snow(buf, t, count, seed, alpha = 0.8) {
  for (let i = 0; i < count; i += 1) {
    const x = (noise(i, seed) * W + Math.sin(t / (800 + i * 70) + i) * 5 + t / (700 + i * 50) + W) % W;
    const y = 6 + ((noise(i, seed + 1) * 70 + t / (110 + i * 13)) % 72);
    dot(buf, x, y, P.white, alpha * (0.5 + noise(i, seed + 2) * 0.5));
  }
}

function vault(buf, t) {
  const cx = 124;
  const cy = 31;
  box(buf, 104, 49, 40, 3, ice.rock[2]); box(buf, 104, 49, 40, 1, P.white); box(buf, 101, 52, 46, 3, ice.rock[2]); box(buf, 101, 52, 46, 1, MID); box(buf, 98, 55, 52, 3, ice.rock[1]); box(buf, 98, 55, 52, 1, MID);
  disc(buf, cx, cy, 18, "#1c2a44");
  disc(buf, cx, cy, 17, P.slate);
  disc(buf, cx, cy, 15, P.iron);
  for (let i = 0; i < 12; i += 1) { const a = (i / 12) * Math.PI * 2; dot(buf, cx + Math.round(Math.cos(a) * 16), cy + Math.round(Math.sin(a) * 16), i % 3 === 0 ? P.white : P.fog); }
  for (let i = 0; i < 9; i += 1) dot(buf, cx - 17 + i, cy - 17 + Math.max(0, 9 - i * 2), P.white, 0.7);
  disc(buf, cx, cy, 13, "#0c1424");
  glow(buf, cx - 6, cy + 3, 10, P.sky, 0.3 + 0.08 * Math.sin(t / 700));
  for (let row = 0; row < 3; row += 1) for (let i = 0; i < 3 - row; i += 1) { const px = cx - 12 + i * 4 + row * 2; const py = cy + 8 - row * 3; box(buf, px, py, 3, 2, DEEP); dot(buf, px, py, P.white); dot(buf, px + 2, py + 1, RIM); }
  box(buf, cx - 12, cy - 3, 9, 1, P.slate); box(buf, cx - 11, cy - 6, 3, 3, MID); dot(buf, cx - 11, cy - 6, P.white); box(buf, cx - 7, cy - 5, 2, 2, B2);
  const wink = tick(t, 260) % 9;
  if (wink < 5) star(buf, cx - 11 + ((wink * 5) % 8), cy + 3 + ((wink * 3) % 7), MID);
  for (let j = -15; j <= 15; j += 1) {
    const half = Math.round(8 * Math.sqrt(1 - (j * j) / 240));
    box(buf, cx + 6 - half - 3, cy + j, 4, 1, "#27344f");
    box(buf, cx + 7 - half, cy + j, half * 2, 1, P.steel);
    dot(buf, cx + 7 - half, cy + j, P.white);
    box(buf, cx + 8 - half, cy + j, 1, 1, P.fog);
    box(buf, cx + 5 + half, cy + j, 2, 1, P.slate);
  }
  for (let j = -11; j <= 11; j += 1) { const half = Math.round(5.5 * Math.sqrt(1 - (j * j) / 125)); dot(buf, cx + 7 - half, cy + j, P.slate); dot(buf, cx + 7 + half, cy + j, P.fog); }
  for (const j of [-13, 13]) { dot(buf, cx + 7, cy + j, P.iron); dot(buf, cx + 3, cy + j + (j < 0 ? 1 : -1), P.iron); dot(buf, cx + 11, cy + j + (j < 0 ? 1 : -1), P.iron); }
  box(buf, cx + 13, cy - 8, 3, 5, P.iron); box(buf, cx + 13, cy + 4, 3, 5, P.iron); dot(buf, cx + 13, cy - 8, P.fog); dot(buf, cx + 13, cy + 4, P.fog);
  const turn = Math.sin(t / 1700) * 1.6;
  const wx = cx + 7;
  for (let i = 0; i < 16; i += 1) { const a = (i / 16) * Math.PI * 2; dot(buf, wx + Math.round(Math.cos(a) * 3.2), cy + Math.round(Math.sin(a) * 5), B2); }
  for (let i = 0; i < 3; i += 1) { const a = turn + (i * Math.PI) / 3; line(buf, wx - Math.cos(a) * 3, cy - Math.sin(a) * 5, wx + Math.cos(a) * 3, cy + Math.sin(a) * 5, i === 0 ? B3 : B1); }
  dot(buf, wx, cy, B3); dot(buf, wx - 1, cy, B0);
  const lock = tick(t, 450) % 4;
  box(buf, wx - 2, cy - 11, 5, 3, P.ink);
  dot(buf, wx - 1, cy - 10, lock === 0 ? P.iron : P.red); dot(buf, wx + 1, cy - 10, lock === 3 ? P.lime : "#17402a");
  if (lock !== 0) glow(buf, wx - 1, cy - 10, 4, P.red, 0.4);
  box(buf, wx - 2, cy + 9, 5, 2, P.ink); for (let i = 0; i < 3; i += 1) dot(buf, wx - 1 + i, cy + 9 + ((tick(t, 300) + i) % 2), P.mint);
}

function bench(buf, t) {
  box(buf, 66, 48, 30, 11, P.brown);
  box(buf, 64, 46, 34, 2, P.tan); box(buf, 64, 46, 34, 1, P.sand); box(buf, 64, 48, 34, 1, "#3c2a1e");
  box(buf, 66, 49, 1, 10, P.wood); box(buf, 95, 49, 1, 10, "#3c2a1e");
  for (const x of [68, 82]) { box(buf, x, 50, 12, 4, P.wood); box(buf, x, 50, 12, 1, P.tan); box(buf, x, 53, 12, 1, "#3c2a1e"); box(buf, x + 5, 51, 2, 1, B2); box(buf, x, 55, 12, 3, P.wood); box(buf, x, 55, 12, 1, P.tan); box(buf, x + 5, 56, 2, 1, B2); }
  box(buf, 71, 43, 17, 3, P.plum); box(buf, 72, 43, 15, 2, P.wine); box(buf, 71, 43, 17, 1, "#a3456c");
  const turn = tick(t, 280) % 8;
  for (let i = 0; i < 5; i += 1) {
    const x = 73 + i * 3;
    box(buf, x, 42, 2, 2, MID); dot(buf, x, 42, P.white); dot(buf, x + 1, 43, DEEP);
    if (turn === i) { star(buf, x, 42, P.white, true); glow(buf, x, 42, 4, P.white, 0.5); }
    if (turn === i + 1) dot(buf, x + 1, 41, RAINBOW[i], 0.9);
  }
  box(buf, 66, 44, 5, 2, B1); box(buf, 66, 44, 5, 1, B3);
  line(buf, 68, 43, 67, 31, B1); dot(buf, 67, 31, B3); line(buf, 67, 31, 74, 28, B2); disc(buf, 67, 31, 1, B0); dot(buf, 67, 31, B3);
  const bob = Math.round(Math.sin(t / 1400) * 1);
  const lx = 79;
  const ly = 33 + bob;
  line(buf, 74, 28, lx - 4, ly - 4, B2);
  disc(buf, lx, ly, 6, B1);
  disc(buf, lx, ly, 5, "#bfe6fb");
  disc(buf, lx, ly, 4, "#f4fcff");
  for (let i = 0; i < 10; i += 1) { const a = (i / 10) * Math.PI * 2 + 0.3; dot(buf, lx + Math.round(Math.cos(a) * 6), ly + Math.round(Math.sin(a) * 6), i < 4 ? B0 : B3); }
  box(buf, lx - 2, ly - 3, 5, 1, RIM); box(buf, lx - 3, ly - 2, 7, 1, RIM);
  box(buf, lx - 2, ly - 2, 5, 1, P.white); box(buf, lx - 3, ly - 1, 7, 1, DEEP); box(buf, lx - 2, ly - 1, 2, 1, P.white); dot(buf, lx + 1, ly - 1, MID);
  box(buf, lx - 2, ly, 5, 1, "#6fb0e0"); dot(buf, lx - 1, ly, P.white); box(buf, lx - 1, ly + 1, 3, 1, RIM); dot(buf, lx, ly + 1, MID); dot(buf, lx, ly + 2, RIM);
  const glint = tick(t, 130) % 22;
  if (glint < 9) for (let k = 0; k < 4; k += 1) dot(buf, lx - 4 + glint - k, ly - 3 + k * 2, P.white, 0.8);
  dot(buf, lx - 3, ly - 3, P.white); dot(buf, lx - 2, ly - 4, P.white, 0.7);
  dot(buf, lx - 1 + (tick(t, 200) % 3), ly - 1, RAINBOW[tick(t, 200) % 6]);
  const tilt = Math.round(Math.sin(t / 1000) * 1.5 + Math.sin(t / 370) * 0.5);
  box(buf, 90, 45, 5, 1, B1); box(buf, 92, 35, 1, 10, B2); dot(buf, 92, 34, B3);
  line(buf, 88, 36 + tilt, 96, 36 - tilt, B2);
  for (const [x, dy, gem] of [[88, tilt, true], [96, -tilt, false]]) {
    const y = 36 + dy;
    dot(buf, x - 1, y + 2, B0); dot(buf, x + 1, y + 2, B0); dot(buf, x - 1, y + 1, B0); dot(buf, x + 1, y + 1, B0);
    box(buf, x - 2, y + 4, 5, 1, B2); dot(buf, x - 2, y + 4, B3);
    if (gem) { box(buf, x - 1, y + 3, 2, 1, P.white); } else dot(buf, x, y + 3, B0);
  }
  glow(buf, 80, 42, 14, P.white, 0.14);
}

function drift(buf, x0, x1, y, seed) {
  for (let x = x0; x < x1; x += 1) {
    const k = (x - x0) / (x1 - x0);
    const h = Math.round(Math.sin(k * Math.PI) * 3 + noise(Math.floor(x / 3), seed));
    if (h > 0) { box(buf, x, y - h, 1, h + 1, MID); dot(buf, x, y - h, P.white); }
  }
}

function corner(buf, x0, x1, peak, seed, top = false) {
  for (let x = x0; x < x1; x += 1) {
    const k = (x - x0) / (x1 - x0 - 1);
    const fall = seed % 2 ? k : 1 - k;
    const h = Math.round(peak * fall * fall + noise(Math.floor(x / 2), seed) * 2);
    if (h <= 0) continue;
    if (top) { box(buf, x, 0, 1, h, SHADE); dot(buf, x, h, MID, 0.6); }
    else { box(buf, x, H - h, 1, h, SHADE); dot(buf, x, H - h, P.white); dot(buf, x, H - h + 1, MID, 0.6); }
  }
}

export default {
  name: "diamond",
  title: "Diamond vault",
  mineral: "Diamond",
  door: { side: "left", y: 77 },
  stations: [
    { x: 100, y: 76, pose: "mine" },
    { x: 16, y: 76, pose: "mine" },
    { x: 144, y: 76, pose: "mine", flip: true },
    { x: 60, y: 76, pose: "mine", flip: true },
    { x: 80, y: 78, pose: "act" },
  ],
  back(buf, t) {
    cavern(buf, ice, { seed: 8, ceiling: 8, glint: false });
    frost(buf, t);
    crack(buf, t);
    seam(buf, 66, 20, 22, dia, t, 0.12);
    seam(buf, 100, 12, 16, dia, t, -0.1);
    seam(buf, 6, 22, 14, dia, t, 0.2);
    for (const [x, y, len, wide, lean, seed] of [[92, 30, 7, 3, 1, 31], [95, 30, 5, 3, 2, 32], [104, 46, 8, 4, -2, 33], [143, 47, 9, 4, 2, 34], [70, 40, 5, 3, -1, 35]]) prism(buf, x, y, len, wide, lean, t, seed);
    for (const [x, y, len, wide, lean, seed] of [[58, 7, 15, 6, 1, 11], [64, 7, 9, 4, 2, 12], [53, 7, 8, 4, -1, 13], [147, 6, 12, 5, -1, 14], [153, 6, 7, 4, 1, 15], [24, 7, 8, 4, 1, 16]]) prism(buf, x, y, len, wide, lean, t, seed, 1);
    vault(buf, t);
    prism(buf, 23, 60, 20, 6, -5, t, 1);
    prism(buf, 32, 60, 33, 9, -4, t, 2);
    prism(buf, 49, 60, 27, 8, 6, t, 3);
    prism(buf, 40, 60, 46, 12, 1, t, 4);
    prism(buf, 3, 62, 34, 9, -1, t, 5);
    prism(buf, 10, 62, 16, 5, 2, t, 6);
    prism(buf, 157, 62, 40, 10, 1, t, 7);
    prism(buf, 150, 60, 15, 5, -3, t, 8);
    glow(buf, 40, 34, 26, P.white, 0.16);
    for (const [x, top, len, wide] of [[8, 8, 7, 3], [14, 8, 4, 2], [31, 9, 6, 3], [36, 9, 10, 3], [44, 9, 5, 2], [72, 9, 8, 3], [78, 9, 5, 2], [84, 8, 9, 3], [109, 9, 6, 3], [114, 9, 4, 2], [132, 8, 6, 3], [138, 8, 9, 3], [158, 8, 6, 2]]) icicle(buf, x, top, len, wide);
    shaft(buf, t);
    lantern(buf, 150, 24, t, P.ice, 5);
    ground(buf, ice, { seed: 8 });
    for (let x = 0; x < W; x += 1) { const top = FLOOR + Math.round(Math.sin(x / 13 + 8) * 1.2); dot(buf, x, top, P.white); if (noise(x, 660) > 0.4) dot(buf, x, top + 1, MID); if (noise(x, 661) > 0.8) dot(buf, x, top + 2, MID, 0.6); }
    drift(buf, 0, 16, 62, 1); drift(buf, 50, 68, 61, 2); drift(buf, 132, 160, 62, 3);
    for (let y = FLOOR + 1; y < FLOOR + 8; y += 1) { const [cx, half] = beamAt(y); box(buf, Math.round(cx - half - 3), y, Math.round(half * 2 + 6), 1, P.white, 0.18); }
    bench(buf, t);
    ore(buf, 100, 76, dia, t); ore(buf, 16, 76, dia, t);
    drip(buf, 36, 20, t, P.white);
    drip(buf, 84, 18, t, MID);
    drip(buf, 138, 18, t, P.white);
    drip(buf, 72, 18, t + 900, MID);
    snow(buf, t, 14, 680, 0.6);
  },
  front(buf, t) {
    corner(buf, 0, 14, 8, 3);
    corner(buf, 146, 160, 9, 4);
    corner(buf, 0, 18, 6, 5, true);
    corner(buf, 140, 160, 7, 6, true);
    prism(buf, 4, 79, 9, 4, -1, t, 21);
    prism(buf, 155, 79, 10, 4, 1, t, 22);
    snow(buf, t, 6, 690, 0.9);
    for (let i = 0; i < 5; i += 1) { box(buf, i, 0, 1, H, SHADE, 0.35 * (1 - i / 5)); box(buf, W - 1 - i, 0, 1, H, SHADE, 0.35 * (1 - i / 5)); }
  },
};
