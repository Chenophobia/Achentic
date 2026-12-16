import { H, P, W, box, disc, dot, glow, line, noise, text, tick } from "../core.mjs";
import { FLOOR, MINERALS, REACH, bat, cavern, crate, drip, dust, ground, ore, stalactite, stalagmite } from "../cavekit.mjs";

const copper = MINERALS.copper;
const DEEP = "#8c3f1e";
const BODY = "#d9702a";
const SHINE = "#ffb36e";
const VERDIGRIS = "#1f7a72";
const PATINA = "#3fbfae";
const MINT = "#9af0dc";
const CANVAS = "#d9c7a0";
const CANVAS_DIM = "#b39f7a";
const CANVAS_DARK = "#86755a";
const DARK = "#0d0b0a";

function vein(buf, x, y, length, slope, t, seed) {
  const at = (i) => y + Math.round(i * slope + Math.sin(i / 5 + seed) * 2.2 + Math.sin(i / 2.3 + seed * 3) * 0.8);
  for (let i = 0; i < length; i += 1) {
    const taper = Math.min(1, i / 4, (length - 1 - i) / 4);
    const tall = Math.max(1, Math.round((2.4 + noise(i >> 1, seed) * 1.8 + (i % 13 < 3 ? 2 : 0)) * taper));
    const sy = at(i);
    dot(buf, x + i, sy - 1, copper.rock[0], 0.7);
    box(buf, x + i, sy, 1, tall, BODY);
    dot(buf, x + i, sy, i % 4 === 1 ? SHINE : BODY);
    dot(buf, x + i, sy + tall, DEEP);
    if (noise(i, seed + 5) > 0.72) {
      const run = 3 + Math.floor(noise(i, seed + 6) * 8);
      for (let j = 0; j < run; j += 1) dot(buf, x + i, sy + tall + 1 + j, j < 2 ? PATINA : VERDIGRIS, 0.95 - (j / run) * 0.7);
      dot(buf, x + i, sy + tall, MINT, 0.9);
    }
    if (i % 11 === 6) {
      const up = noise(i, seed + 7) > 0.5 ? -1 : 1;
      const reach = 4 + Math.floor(noise(i, seed + 8) * 5);
      for (let k = 1; k <= reach; k += 1) {
        dot(buf, x + i + k, sy + up * k, BODY);
        dot(buf, x + i + k, sy + up * k + 1, k % 2 ? DEEP : BODY);
        if (k === reach) dot(buf, x + i + k, sy + up * k, SHINE);
      }
      box(buf, x + i - 1, sy - 1, 3, 2, PATINA, 0.85); dot(buf, x + i - 1, sy - 1, MINT);
    }
  }
  const glint = tick(t + seed * 733, 170) % (length + 16);
  if (glint > 1 && glint < length - 2) {
    const sy = at(glint);
    dot(buf, x + glint, sy, P.white); dot(buf, x + glint - 1, sy, SHINE); dot(buf, x + glint + 1, sy, SHINE); dot(buf, x + glint, sy - 1, SHINE, 0.8); dot(buf, x + glint, sy + 1, P.cream, 0.8);
  }
}

function patch(buf, x, y, seed) {
  for (let i = 0; i < 9; i += 1) {
    const px = x + Math.floor(noise(i, seed) * 9);
    const py = y + Math.floor(noise(i, seed + 1) * 5);
    box(buf, px, py, 2, 1, i % 3 ? VERDIGRIS : PATINA, 0.8);
    if (i % 4 === 0) dot(buf, px, py, MINT, 0.9);
  }
}

function tent(buf, t) {
  const flap = Math.round(Math.sin(t / 1100) * 1);
  const base = FLOOR + 2;
  for (let y = 16; y < base; y += 1) {
    const left = Math.max(0, Math.round(13 - (y - 16) * 0.9));
    const right = Math.round(13 + (y - 16) * 0.58);
    const mid = Math.round(13 + (y - 16) * 0.1);
    box(buf, left, y, mid - left, 1, CANVAS_DARK);
    box(buf, mid, y, right - mid + 1, 1, CANVAS_DIM);
    box(buf, Math.max(mid, right - 4), y, Math.min(5, right - mid + 1), 1, CANVAS);
    dot(buf, right, y, "#f1e3bd");
    dot(buf, right + 1, y, DARK, 0.5); dot(buf, right + 2, y, DARK, 0.25);
    dot(buf, mid, y, "#f1e3bd", 0.8);
    if (y % 8 === 5) { box(buf, left, y, right - left, 1, CANVAS_DARK, 0.4); }
  }
  line(buf, 13, 16, 29, base - 1, CANVAS_DARK, 0.5);
  for (let y = 31; y < base; y += 1) {
    const wide = (y - 31) * 0.3;
    const from = Math.max(0, Math.round(15 - wide * 1.4));
    const to = Math.round(16 + wide) + (y > 46 ? flap : 0);
    box(buf, from, y, to - from, 1, "#2a1a12");
    dot(buf, to, y, "#f1e3bd"); dot(buf, to + 1, y, CANVAS);
  }
  glow(buf, 11, 52, 12, P.amber, 0.55);
  box(buf, 5, 51, 12, 3, P.blue); box(buf, 5, 51, 12, 1, P.sky); box(buf, 4, 54, 15, 3, P.red); box(buf, 4, 54, 15, 1, P.coral); box(buf, 3, 57, 18, 2, P.tan);
  box(buf, 14, 47, 2, 3, P.gold); dot(buf, 14, 46, P.iron); dot(buf, 15, 48, P.cream);
  box(buf, 25, 38, 4, 4, CANVAS_DARK, 0.8); dot(buf, 25, 38, "#f1e3bd"); dot(buf, 27, 40, P.brown);
  box(buf, 12, 11, 2, 6, P.wood); dot(buf, 12, 11, P.tan);
  const wave = tick(t, 240) % 2;
  box(buf, 14, 11, 4, 3, P.red); box(buf, 14, 11, 4, 1, P.coral); dot(buf, 18, 11 + wave, P.red); dot(buf, 18, 12 + wave, P.red); dot(buf, 19, 12 - wave, P.coral);
  line(buf, 14, 17, 44, FLOOR + 3, "#cdbb94", 0.8);
  box(buf, 44, FLOOR + 1, 2, 4, P.wood); dot(buf, 44, FLOOR + 1, P.tan);
}

function bedrolls(buf) {
  const roll = (x, y, a, b) => {
    box(buf, x, y, 11, 5, a); box(buf, x, y, 11, 1, b); box(buf, x, y + 4, 11, 1, DARK, 0.4);
    box(buf, x + 3, y, 1, 5, P.cream, 0.8); box(buf, x + 8, y, 1, 5, P.cream, 0.8);
    disc(buf, x + 11, y + 2, 2, b); dot(buf, x + 11, y + 2, a); dot(buf, x + 12, y + 2, a);
  };
  roll(48, FLOOR - 3, P.teal, PATINA);
  roll(50, FLOOR - 8, P.wine, P.red);
}

function blueprint(buf, x, y, t) {
  box(buf, x - 1, y - 1, 27, 20, P.brown);
  box(buf, x, y, 25, 18, P.wood);
  box(buf, x, y, 25, 1, P.tan);
  box(buf, x + 2, y + 2, 21, 14, "#24509e");
  box(buf, x + 2, y + 2, 21, 1, "#3f73c9");
  for (let i = 0; i < 4; i += 1) box(buf, x + 4 + i * 5, y + 3, 1, 12, "#3f73c9", 0.55);
  for (let j = 0; j < 3; j += 1) box(buf, x + 3, y + 5 + j * 4, 19, 1, "#3f73c9", 0.55);
  line(buf, x + 4, y + 13, x + 9, y + 6, P.white); line(buf, x + 9, y + 6, x + 15, y + 6, P.white); line(buf, x + 15, y + 6, x + 20, y + 13, P.white);
  box(buf, x + 4, y + 13, 17, 1, P.ice);
  box(buf, x + 11, y + 8, 3, 5, P.ice, 0.8); dot(buf, x + 12, y + 4, P.white);
  const scan = tick(t, 300) % 14;
  if (scan < 9) dot(buf, x + 5 + scan * 2, y + 13, P.gold);
  dot(buf, x + 3, y + 3, P.red); dot(buf, x + 21, y + 3, P.red); dot(buf, x + 3, y + 14, P.red);
  const curl = tick(t, 700) % 5 < 2 ? 1 : 0;
  box(buf, x + 20 - curl, y + 13 - curl, 3 + curl, 3 + curl, P.wood);
  line(buf, x + 20 - curl, y + 15, x + 22, y + 13 - curl, P.ice);
  box(buf, x + 5, y + 19, 2, 3, P.brown); box(buf, x + 18, y + 19, 2, 3, P.brown);
}

function compass(buf, x, y, t) {
  const sway = Math.round(Math.sin(t / 1500) * 1);
  line(buf, x, y - 13, x + sway, y - 8, P.iron); dot(buf, x, y - 13, P.steel);
  const cx = x + sway;
  disc(buf, cx, y, 8, DEEP);
  disc(buf, cx, y, 7, P.amber);
  disc(buf, cx, y, 6, P.cream);
  for (const [dx, dy] of [[0, -6], [6, 0], [0, 6], [-6, 0]]) dot(buf, cx + dx, y + dy, P.ink);
  for (const [dx, dy] of [[4, -4], [4, 4], [-4, 4], [-4, -4]]) dot(buf, cx + dx, y + dy, P.tan);
  line(buf, cx - 4, y, cx + 4, y, "#d8c9a0"); line(buf, cx, y - 4, cx, y + 4, "#d8c9a0");
  line(buf, cx - 2, y - 2, cx + 2, y + 2, "#e6d9b4"); line(buf, cx - 2, y + 2, cx + 2, y - 2, "#e6d9b4");
  const angle = Math.sin(t / 620) * 0.9 * (0.4 + 0.6 * Math.abs(Math.sin(t / 4100))) + Math.sin(t / 2700) * 0.4 - 0.3;
  const nx = Math.sin(angle) * 5;
  const ny = -Math.cos(angle) * 5;
  line(buf, cx, y, cx + Math.round(nx), y + Math.round(ny), P.red);
  line(buf, cx, y, cx - Math.round(nx), y - Math.round(ny), P.slate);
  dot(buf, cx + Math.round(nx), y + Math.round(ny), P.coral);
  dot(buf, cx, y, P.gold);
  dot(buf, cx - 4, y - 5, P.white, 0.8); dot(buf, cx - 5, y - 4, P.white, 0.6);
  box(buf, cx - 1, y - 9, 3, 1, P.amber);
}

function mapTable(buf, x, y, t) {
  box(buf, x + 2, y + 5, 2, 10, P.brown); box(buf, x + 28, y + 5, 2, 10, P.brown);
  box(buf, x + 5, y + 5, 1, 8, "#3b2519"); box(buf, x + 26, y + 5, 1, 8, "#3b2519");
  line(buf, x + 3, y + 12, x + 28, y + 7, "#3b2519");
  box(buf, x + 8, y + 8, 6, 7, P.brown); box(buf, x + 8, y + 8, 6, 1, P.wood);
  for (let i = 0; i < 3; i += 1) { box(buf, x + 9 + i * 2, y + 4 - i, 1, 5 + i, i % 2 ? P.cream : P.sand); dot(buf, x + 9 + i * 2, y + 4 - i, P.white); }
  box(buf, x + 1, y, 31, 1, P.tan);
  box(buf, x, y + 1, 33, 3, P.wood);
  box(buf, x, y + 4, 33, 1, P.brown);
  box(buf, x, y + 1, 33, 1, "#a8744c");
  box(buf, x + 9, y - 1, 19, 4, P.cream);
  box(buf, x + 9, y - 1, 19, 1, P.white);
  box(buf, x + 11, y + 3, 15, 3, P.cream); box(buf, x + 11, y + 5, 15, 1, P.sand);
  box(buf, x + 7, y - 2, 3, 5, P.sand); box(buf, x + 7, y - 2, 3, 1, P.cream); dot(buf, x + 8, y, P.tan);
  box(buf, x + 27, y - 2, 3, 5, P.sand); box(buf, x + 27, y - 2, 3, 1, P.cream); dot(buf, x + 28, y, P.tan);
  for (let i = 0; i < 6; i += 1) if (i !== 3) dot(buf, x + 12 + i * 2, y + 1 + (i % 3 === 1 ? 1 : 0) - (i > 3 ? 1 : 0), P.red);
  box(buf, x + 22, y + 3, 3, 2, PATINA); dot(buf, x + 14, y + 4, BODY); dot(buf, x + 16, y + 4, BODY); dot(buf, x + 18, y + 3, P.ink);
  const mark = tick(t, 420) % 4 < 2;
  dot(buf, x + 24, y, P.red); dot(buf, x + 25, y - 1, P.red); dot(buf, x + 23, y - 1, P.red); if (mark) { dot(buf, x + 23, y + 1, P.red); dot(buf, x + 25, y + 1, P.red); }
  box(buf, x + 2, y - 2, 5, 2, P.iron); box(buf, x + 3, y - 8, 3, 6, P.amber);
  box(buf, x + 3, y - 7, 3, 4, noise(tick(t, 120), 4) > 0.3 ? P.cream : P.gold);
  box(buf, x + 2, y - 9, 5, 1, P.iron); box(buf, x + 3, y - 10, 3, 1, P.iron); dot(buf, x + 4, y - 11, P.steel);
  dot(buf, x + 2, y - 8, P.iron); dot(buf, x + 6, y - 8, P.iron); dot(buf, x + 2, y - 3, P.iron); dot(buf, x + 6, y - 3, P.iron);
  const flick = 0.85 + noise(tick(t, 120), 6) * 0.3;
  glow(buf, x + 4, y - 5, 30, P.amber, 0.34 * flick);
  glow(buf, x + 4, y - 5, 11, P.cream, 0.4 * flick);
  box(buf, x + 31, y - 3, 2, 3, P.iron); dot(buf, x + 31, y - 4, P.fog);
}

function theodolite(buf, x, base, t) {
  line(buf, x, base - 13, x - 6, base, P.tan); line(buf, x, base - 13, x + 6, base, P.wood); line(buf, x, base - 13, x + 1, base + 1, P.brown);
  line(buf, x + 1, base - 13, x - 5, base, P.wood);
  box(buf, x - 4, base - 6, 9, 1, P.brown, 0.8);
  const bob = Math.round(Math.sin(t / 520) * 1.6);
  line(buf, x, base - 12, x + bob, base - 4, P.fog, 0.8);
  dot(buf, x + bob, base - 3, P.gold); dot(buf, x + bob, base - 2, P.amber);
  box(buf, x - 3, base - 15, 7, 2, P.iron); box(buf, x - 3, base - 15, 7, 1, P.steel);
  box(buf, x - 2, base - 19, 1, 4, P.amber); box(buf, x + 2, base - 19, 1, 4, DEEP);
  const tilt = [0, 0, 0, 1, 1, 0, 0, -1, -1, 0][tick(t, 900) % 10];
  for (let i = -6; i <= 6; i += 1) {
    const ty = base - 20 + Math.round((i * tilt) / 6);
    box(buf, x + i, ty, 1, 3, i < -4 ? P.iron : P.amber);
    dot(buf, x + i, ty, i < -4 ? P.steel : P.gold);
    dot(buf, x + i, ty + 2, DEEP);
  }
  const eye = base - 19 + Math.round(tilt);
  dot(buf, x + 7, eye, tick(t, 260) % 9 < 2 ? P.white : P.ice); dot(buf, x + 7, eye - 1 + 2, P.sky);
  disc(buf, x, base - 19, 2, P.gold); dot(buf, x, base - 19, P.cream); dot(buf, x - 1, base - 20, P.white, 0.8);
  if (tick(t, 260) % 9 < 2) { dot(buf, x + 8, eye, P.white, 0.7); dot(buf, x + 7, eye - 1, P.white, 0.5); }
}

function stove(buf, x, base, t) {
  const f = tick(t, 100);
  box(buf, x + 3, 10, 3, base - 22, P.iron); box(buf, x + 3, 10, 1, base - 22, P.slate);
  box(buf, x + 2, 24, 5, 1, P.slate); box(buf, x + 2, base - 15, 5, 1, P.slate);
  box(buf, x - 6, base - 9, 13, 8, "#262b3c"); box(buf, x - 6, base - 9, 1, 8, P.slate);
  box(buf, x - 7, base - 11, 15, 2, P.iron); box(buf, x - 7, base - 11, 15, 1, P.steel);
  box(buf, x - 5, base - 1, 2, 3, P.ink); box(buf, x + 4, base - 1, 2, 3, P.ink);
  box(buf, x - 4, base - 7, 7, 5, P.ink);
  for (let i = 0; i < 5; i += 1) for (let j = 0; j < 3; j += 1) dot(buf, x - 3 + i, base - 6 + j, noise(f + j, i) > 0.55 ? P.gold : noise(f, i + j * 3) > 0.3 ? P.orange : P.red);
  box(buf, x - 4, base - 5, 7, 1, P.ink, 0.6);
  dot(buf, x + 4, base - 5, P.steel);
  const kx = x - 3;
  const ky = base - 11;
  box(buf, kx - 2, ky - 4, 6, 4, BODY); box(buf, kx - 2, ky - 4, 6, 1, SHINE); box(buf, kx - 2, ky - 1, 6, 1, DEEP);
  box(buf, kx - 1, ky - 5, 4, 1, DEEP); dot(buf, kx, ky - 6, P.ink);
  dot(buf, kx - 3, ky - 3, BODY); dot(buf, kx - 4, ky - 4, BODY); dot(buf, kx - 4, ky - 5, SHINE);
  line(buf, kx - 1, ky - 7, kx + 2, ky - 7, P.ink); dot(buf, kx - 2, ky - 6, P.ink); dot(buf, kx + 3, ky - 6, P.ink);
  dot(buf, kx - 1, ky - 3, P.white, 0.8);
  for (let i = 0; i < 7; i += 1) {
    const life = ((t + i * 430) % 3000) / 3000;
    const sx = kx - 5 + Math.sin(life * 5 + i * 1.7) * (1 + life * 3) - life * 2;
    const sy = ky - 6 - life * 22;
    const a = 0.75 * (1 - life);
    dot(buf, sx, sy, P.white, a);
    if (life > 0.2) { dot(buf, sx + 1, sy, P.white, a * 0.7); dot(buf, sx, sy - 1, P.white, a * 0.6); }
    if (life > 0.5) dot(buf, sx - 1, sy, P.fog, a * 0.6);
  }
  glow(buf, x - 1, base - 5, 22, P.orange, 0.36 + noise(f, 2) * 0.08);
}

function cores(buf, x, base) {
  crate(buf, x, base, null);
  crate(buf, x + 1, base - 9, null);
  box(buf, x + 2, base - 21, 10, 3, P.brown); box(buf, x + 2, base - 21, 10, 1, P.wood);
  const tones = [P.steel, BODY, PATINA, P.slate, SHINE, VERDIGRIS, P.fog, DEEP];
  for (let i = 0; i < 4; i += 1) {
    const cx = x + 3 + i * 2 + (i > 1 ? 1 : 0);
    const tall = 5 + ((i * 3) % 4);
    for (let j = 0; j < tall; j += 1) { dot(buf, cx, base - 22 - j, tones[(i * 3 + (j >> 1)) % 8]); dot(buf, cx + 1, base - 22 - j, tones[(i * 3 + (j >> 1) + 4) % 8], 0.75); }
    dot(buf, cx, base - 22 - tall, P.white, 0.8);
  }
  text(buf, x + 2, base - 7, "C7", P.cream);
  for (let i = 0; i < 3; i += 1) { box(buf, x - 9, base - 2 - i * 2, 8, 2, i % 2 ? P.steel : P.fog); box(buf, x - 7 + i, base - 2 - i * 2, 2, 2, i === 1 ? PATINA : BODY); dot(buf, x - 2, base - 2 - i * 2, P.slate); }
}

function stringLine(buf, t) {
  const pegs = [[52, 63], [72, 64], [94, 64], [108, 63], [134, 64], [152, 63]];
  for (let i = 0; i < pegs.length - 1; i += 1) {
    const [x0, y0] = pegs[i];
    const [x1, y1] = pegs[i + 1];
    for (let x = x0; x <= x1; x += 1) {
      const k = (x - x0) / (x1 - x0);
      dot(buf, x, y0 - 3 + (y1 - y0) * k + Math.sin(k * Math.PI) * 1.4, x % 2 ? P.cream : P.sand, 0.9);
    }
  }
  pegs.forEach(([x, y], i) => {
    box(buf, x, y - 5, 1, 6, P.tan); dot(buf, x, y - 5, P.cream); dot(buf, x + 1, y, DARK, 0.5);
    const wave = tick(t + i * 170, 210) % 3;
    const color = i % 2 ? P.red : BODY;
    box(buf, x + 1, y - 5, 2, 2, color); dot(buf, x + 3, y - 5 + (wave === 1 ? 1 : 0), color); if (wave === 2) dot(buf, x + 4, y - 4, color);
    dot(buf, x + 1, y - 5, i % 2 ? P.coral : SHINE);
  });
}

function rod(buf, x, base, tall) {
  for (let j = 0; j < tall; j += 1) dot(buf, x, base - j, Math.floor(j / 3) % 2 ? P.white : P.red);
  dot(buf, x + 1, base, DARK, 0.5);
}

function copperOre(buf, x, y, t, flip) {
  ore(buf, x, y, copper, t, flip);
  const cx = x + (flip ? -REACH : REACH);
  const top = y - 24;
  const path = [[-5, 4], [-1, 7], [3, 6], [5, 10], [1, 13], [-4, 12], [-5, 17], [0, 19], [4, 17]];
  for (let k = 0; k < path.length - 1; k += 1) {
    const [x0, y0] = path[k];
    const [x1, y1] = path[k + 1];
    for (let j = 0; j < 4; j += 1) line(buf, cx + x0, top + y0 + j, cx + x1, top + y1 + j, j === 0 ? SHINE : j < 3 ? BODY : DEEP);
  }
  for (const [dx, dy] of [[-4, 8], [2, 10], [-2, 15], [3, 20], [-6, 20]]) {
    box(buf, cx + dx, top + dy, 3, 2, PATINA); dot(buf, cx + dx, top + dy, MINT); box(buf, cx + dx + 1, top + dy + 2, 1, 2, VERDIGRIS);
  }
  box(buf, cx - 1, top + 2, 3, 2, BODY); dot(buf, cx - 1, top + 2, SHINE);
  const at = tick(t + x * 23, 160) % 14;
  if (at < path.length) { const [dx, dy] = path[at]; dot(buf, cx + dx, top + dy, P.white); dot(buf, cx + dx + 1, top + dy, P.cream, 0.8); dot(buf, cx + dx, top + dy - 1, P.cream, 0.8); dot(buf, cx + dx - 1, top + dy, P.cream, 0.6); }
  const dir = flip ? -1 : 1;
  for (let i = 0; i < 3; i += 1) { box(buf, cx - dir * (10 + i * 3), y - 1, 2, 1, i === 1 ? PATINA : BODY); dot(buf, cx - dir * (10 + i * 3), y - 1, i === 1 ? MINT : SHINE); }
  glow(buf, cx, top + 12, 12, BODY, 0.12);
}

function moth(buf, t, x, y) {
  const a = t / 380;
  const mx = x + Math.cos(a) * 7 + Math.sin(a * 2.7) * 2;
  const my = y + Math.sin(a * 1.3) * 4;
  dot(buf, mx, my, P.cream);
  if (tick(t, 80) % 2) { dot(buf, mx - 1, my - 1, P.fog, 0.8); dot(buf, mx + 1, my - 1, P.fog, 0.8); } else { dot(buf, mx - 1, my, P.fog, 0.8); dot(buf, mx + 1, my, P.fog, 0.8); }
}

export default {
  name: "copper",
  title: "Copper survey camp",
  mineral: "Copper",
  door: { side: "right", y: 77 },
  stations: [
    { x: 16, y: 76, pose: "mine" },
    { x: 144, y: 76, pose: "mine", flip: true },
    { x: 60, y: 76, pose: "mine", flip: true },
    { x: 100, y: 76, pose: "mine" },
    { x: 80, y: 77, pose: "act" },
  ],
  back(buf, t) {
    cavern(buf, copper, { seed: 8, ceiling: 9, glint: false });
    vein(buf, 22, 20, 36, 0.3, t, 1);
    vein(buf, 30, 40, 28, -0.12, t, 2);
    vein(buf, 84, 14, 40, 0.1, t, 3);
    vein(buf, 100, 30, 34, 0.22, t, 4);
    vein(buf, 118, 22, 42, -0.14, t, 5);
    vein(buf, 142, 36, 18, 0.2, t, 6);
    vein(buf, 44, 12, 22, -0.05, t, 7);
    patch(buf, 26, 32, 3); patch(buf, 112, 44, 5); patch(buf, 146, 26, 7); patch(buf, 92, 36, 9);
    for (const [x, top, long] of [[30, 9, 8], [50, 10, 5], [84, 9, 6], [112, 10, 9], [150, 9, 7]]) stalactite(buf, x, top, long, copper);
    dot(buf, 30, 17, PATINA); dot(buf, 112, 19, PATINA); dot(buf, 30, 16, VERDIGRIS); dot(buf, 112, 18, VERDIGRIS);
    line(buf, 36, 30, 40, 34, P.fog, 0.8); line(buf, 40, 30, 36, 34, P.fog, 0.8);
    text(buf, 121, 36, "N4", P.fog);
    tent(buf, t);
    blueprint(buf, 53, 15, t);
    compass(buf, 92, 27, t);
    ground(buf, copper, { seed: 8 });
    for (let i = 0; i < 12; i += 1) { const x = 6 + Math.floor(noise(i, 33) * 148); const y = FLOOR + 5 + Math.floor(noise(i, 34) * 14); box(buf, x, y, 2, 1, i % 3 ? BODY : PATINA, 0.8); dot(buf, x, y, i % 3 ? SHINE : MINT, 0.8); }
    pool(buf, t);
    bedrolls(buf);
    rod(buf, 46, FLOOR + 1, 20);
    rod(buf, 126, FLOOR + 1, 18);
    theodolite(buf, 110, FLOOR + 3, t);
    stove(buf, 136, FLOOR + 2, t);
    cores(buf, 147, FLOOR + 3);
    mapTable(buf, 64, 46, t);
    stringLine(buf, t);
    stalagmite(buf, 3, FLOOR + 8, 7, copper, 5);
    copperOre(buf, 16, 76, t, false);
    copperOre(buf, 100, 76, t, false);
    drip(buf, 30, 18, t, PATINA);
    drip(buf, 112, 20, t, MINT);
    bat(buf, t, 5, 15);
    moth(buf, t, 68, 38);
    dust(buf, t, P.gold, 9, 8);
    glow(buf, 80, 40, 60, BODY, 0.1);
    glow(buf, 124, 30, 22, PATINA, 0.1);
    glow(buf, 40, 30, 22, PATINA, 0.1);
    box(buf, 0, 0, W, 5, P.ink, 0.3);
    box(buf, 0, H - 4, W, 4, P.ink, 0.25);
    box(buf, W - 8, 0, 8, H, P.ink, 0.25);
    box(buf, W - 16, 0, 8, H, P.ink, 0.12);
  },
  front(buf, t) {
    for (let x = 0; x < 20; x += 1) {
      const tall = Math.round(8 - x * 0.42 + noise(x >> 1, 62) * 2.4);
      box(buf, x, H - tall, 1, tall, DARK);
      dot(buf, x, H - tall, BODY, 0.4);
    }
    for (let x = 0; x < 12; x += 1) {
      const tall = Math.round(5 - x * 0.4 + noise(x >> 1, 64) * 2);
      box(buf, W - 1 - x, H - tall, 1, tall, DARK);
    }
    for (let x = 0; x < 18; x += 1) {
      const drop = Math.round(9 - x * 0.5 + noise(x >> 1, 63) * 2);
      box(buf, W - 1 - x, 0, 1, drop, DARK);
      if (x === 6) { box(buf, W - 1 - x, drop, 1, 3, DARK); dot(buf, W - 1 - x, drop + 3, PATINA, 0.8); }
    }
    dust(buf, t, MINT, 4, 21);
  },
};

function pool(buf, t) {
  const x = 26;
  const y = FLOOR + 3;
  for (let j = 0; j < 3; j += 1) { const inset = j === 1 ? 0 : 2; box(buf, x + inset, y + j, 15 - inset * 2, 1, j === 2 ? VERDIGRIS : PATINA, 0.85); }
  box(buf, x + 3 + (tick(t, 260) % 7), y + 1, 3, 1, MINT);
  dot(buf, x + 11 - (tick(t, 340) % 6), y, P.white, 0.7);
}
