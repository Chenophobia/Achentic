import { P, W, box, disc, dot, edge, glow, line, noise, tick } from "../core.mjs";
import { FLOOR, chair, desk, screen, sign, tiles, wall } from "../kit.mjs";

const DARK = "#10142a";
const BELT_X = 24;
const BELT_W = 104;
const BELT_Y = 42;
const SCAN_X = 81;

function hazard(buf, x, y, w, h, phase = 0) {
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) dot(buf, x + i, y + j, Math.floor((i + j + phase) / 2) % 3 === 0 ? P.ink : P.gold);
}

function ring(buf, cx, cy, r, color, alpha = 1) {
  const steps = Math.max(8, Math.round(r * 7));
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    dot(buf, cx + Math.round(Math.cos(a) * r), cy + Math.round(Math.sin(a) * r), color, alpha);
  }
}

function clip(buf, x, y, w, h, color, lo, hi) {
  const left = Math.max(x, lo);
  const right = Math.min(x + w, hi);
  if (right > left) box(buf, left, y, right - left, h, color);
}

function ceiling(buf, t) {
  box(buf, 0, 0, W, 2, P.steel);
  box(buf, 0, 2, W, 1, P.slate, 0.5);
  for (const [x, id] of [[34, 1], [92, 2], [136, 3]]) {
    const dim = noise(tick(t, 110), id) > 0.965 ? 0.4 : 1;
    box(buf, x - 1, 1, 22, 2, P.slate);
    box(buf, x, 2, 20, 1, P.white);
    for (let j = 0; j < 5; j += 1) box(buf, x - j, 3 + j, 20 + j * 2, 1, P.white, 0.16 * dim * (1 - j / 5));
  }
  for (let x = 0; x < W; x += 32) box(buf, x, 3, 1, FLOOR - 6, P.steel, 0.3);
  box(buf, 0, 28, W, 1, P.lime);
  box(buf, 0, 29, W, 2, P.green);
  box(buf, 0, 31, W, 1, P.moss, 0.5);
}

function fan(buf, x, y, t) {
  box(buf, x, y, 17, 17, P.steel);
  box(buf, x, y, 17, 1, P.white); box(buf, x, y, 1, 17, P.fog);
  box(buf, x, y + 16, 17, 1, P.slate); box(buf, x + 16, y, 1, 17, P.slate);
  for (const [bx, by] of [[1, 1], [15, 1], [1, 15], [15, 15]]) dot(buf, x + bx, y + by, P.iron);
  const cx = x + 8;
  const cy = y + 8;
  disc(buf, cx, cy, 7, P.iron);
  disc(buf, cx, cy, 6, DARK);
  const turn = t / 95;
  for (let b = 0; b < 3; b += 1) {
    const a = turn + (b * Math.PI * 2) / 3;
    line(buf, cx, cy, cx + Math.cos(a) * 5.4, cy + Math.sin(a) * 5.4, P.fog);
    line(buf, cx, cy, cx + Math.cos(a + 0.35) * 5, cy + Math.sin(a + 0.35) * 5, P.steel);
    line(buf, cx, cy, cx + Math.cos(a + 0.7) * 4, cy + Math.sin(a + 0.7) * 4, P.slate, 0.6);
  }
  disc(buf, cx, cy, 1, P.white);
  dot(buf, cx, cy, P.lime);
  ring(buf, cx, cy, 7, P.slate);
  for (let i = 0; i < 4; i += 1) {
    const sx = x + 3 + i * 4;
    const wave = Math.round(Math.sin(t / 130 + i * 1.7) * 1.2);
    dot(buf, sx, y + 17, P.lime); dot(buf, sx, y + 18, P.lime);
    dot(buf, sx + (wave > 0 ? 1 : 0), y + 19, P.green); dot(buf, sx + wave, y + 20, P.green); dot(buf, sx + wave, y + 21, P.lime);
  }
}

function dock(buf, x, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t / 420);
  hazard(buf, x - 1, FLOOR + 1, 24, 2);
  box(buf, x + 2, FLOOR + 3, 18, 4, P.iron);
  box(buf, x + 1, FLOOR + 4, 20, 2, P.iron);
  box(buf, x + 3, FLOOR + 3, 16, 1, P.slate);
  box(buf, x + 4, FLOOR + 4, 14, 1, P.lime, 0.35 + pulse * 0.65);
  box(buf, x + 6, FLOOR + 5, 10, 1, P.green, 0.4 + pulse * 0.5);
  box(buf, x + 2, 33, 18, 24, P.white);
  box(buf, x + 2, 33, 18, 1, P.fog);
  box(buf, x + 17, 34, 3, 23, P.fog);
  box(buf, x + 19, 34, 1, 23, P.steel);
  box(buf, x + 2, 56, 18, 1, P.steel);
  box(buf, x + 4, 31, 14, 2, P.steel); box(buf, x + 4, 31, 14, 1, P.fog);
  disc(buf, x + 10, 40, 5, P.iron);
  disc(buf, x + 10, 40, 4, DARK);
  ring(buf, x + 10, 40, 3, P.lime, 0.35 + pulse * 0.65);
  dot(buf, x + 10, 39, P.lime); dot(buf, x + 9, 40, P.lime); dot(buf, x + 10, 40, P.white); dot(buf, x + 11, 40, P.lime); dot(buf, x + 10, 41, P.lime);
  glow(buf, x + 10, 40, 9, P.lime, 0.2 + pulse * 0.3);
  box(buf, x + 4, 48, 13, 6, DARK);
  edge(buf, x + 4, 48, 13, 6, P.slate);
  const charge = tick(t, 520) % 6;
  for (let i = 0; i < 5; i += 1) box(buf, x + 6 + i * 2, 50, 1, 2, i < charge ? (i < 2 ? P.green : P.lime) : P.iron);
  dot(buf, x + 4, 35, tick(t, 800) % 2 ? P.lime : P.moss);
  dot(buf, x + 6, 35, P.gold);
  line(buf, x + 20, 52, x + 23, 55, P.iron); line(buf, x + 23, 55, x + 23, FLOOR + 1, P.iron);
  if (tick(t, 150) % 9 === 0) { dot(buf, x + 14, 44, P.white); dot(buf, x + 15, 45, P.lime); }
}

function statusPanel(buf, x, y, t) {
  box(buf, x - 1, y - 1, 21, 7, P.iron);
  box(buf, x, y, 19, 5, DARK);
  for (let j = 0; j < 2; j += 1) for (let i = 0; i < 9; i += 1) {
    const state = noise(i * 7 + j * 31, tick(t, 150 + ((i * 53 + j * 97) % 420)));
    dot(buf, x + 1 + i * 2, y + 1 + j * 2, state > 0.45 ? P.lime : state > 0.2 ? P.moss : state > 0.08 ? P.gold : P.red);
  }
}

function radar(buf, cx, cy, t) {
  disc(buf, cx, cy, 9, P.iron);
  ring(buf, cx, cy, 9, P.slate);
  disc(buf, cx, cy, 8, DARK);
  ring(buf, cx, cy, 4, P.moss); ring(buf, cx, cy, 7, P.moss);
  box(buf, cx - 7, cy, 15, 1, P.moss, 0.6); box(buf, cx, cy - 7, 1, 15, P.moss, 0.6);
  const a = t / 620;
  for (let k = 5; k >= 0; k -= 1) {
    const at = a - k * 0.16;
    line(buf, cx, cy, cx + Math.cos(at) * 7.4, cy + Math.sin(at) * 7.4, k === 0 ? P.lime : P.green, k === 0 ? 1 : 0.5 - k * 0.08);
  }
  for (const [bx, by] of [[4, -3], [-5, 2], [1, 5], [-2, -5]]) {
    const gap = ((a - Math.atan2(by, bx)) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const hot = Math.max(0, 1 - gap / 3.6);
    if (hot > 0.05) { dot(buf, cx + bx, cy + by, P.lime, hot); if (hot > 0.75) dot(buf, cx + bx + 1, cy + by, P.white, hot); }
  }
  dot(buf, cx, cy, P.white);
  dot(buf, cx - 8, cy + 8, P.slate); dot(buf, cx + 8, cy + 8, P.slate);
}

function scope(buf, x, y, t) {
  box(buf, x - 1, y - 1, 21, 17, P.fog);
  box(buf, x - 1, y - 1, 21, 1, P.white);
  box(buf, x - 1, y + 15, 21, 1, P.steel);
  box(buf, x, y, 19, 11, DARK);
  for (let i = 3; i < 19; i += 4) for (let j = 1; j < 11; j += 3) dot(buf, x + i, y + j, P.iron);
  const grow = 0.6 + 0.4 * Math.sin(t / 1700);
  let last = 5;
  for (let i = 0; i < 19; i += 1) {
    const v = Math.round(5 - Math.sin((i + t / 85) / 2.3) * 3.6 * grow - Math.sin((i + t / 40) / 0.9) * 0.9);
    const lo = Math.min(v, last);
    box(buf, x + i, y + Math.max(0, Math.min(10, lo)), 1, Math.max(1, Math.min(4, Math.abs(v - last))), P.lime);
    last = v;
  }
  disc(buf, x + 2, y + 13, 1, P.slate); dot(buf, x + 2 + (tick(t, 900) % 2), y + 12, P.white);
  disc(buf, x + 7, y + 13, 1, P.slate); dot(buf, x + 7, y + 13 - (tick(t, 1300) % 2), P.white);
  dot(buf, x + 12, y + 13, tick(t, 330) % 2 ? P.lime : P.moss);
  dot(buf, x + 15, y + 13, P.gold); dot(buf, x + 17, y + 13, P.red);
}

function conveyor(buf, t) {
  const shift = t / 70;
  const lo = BELT_X + 3;
  const hi = BELT_X + BELT_W - 6;
  box(buf, BELT_X, 32, 6, 10, DARK);
  box(buf, BELT_X + BELT_W - 6, 32, 6, 10, DARK);
  for (const lx of [36, 58, 100, 118]) {
    box(buf, lx, BELT_Y + 5, 2, FLOOR - BELT_Y - 4, P.steel);
    box(buf, lx + 1, BELT_Y + 5, 1, FLOOR - BELT_Y - 4, P.slate);
    box(buf, lx - 1, FLOOR, 4, 1, P.iron);
  }
  box(buf, 36, 51, 84, 1, P.steel, 0.8);
  box(buf, BELT_X, BELT_Y, BELT_W, 2, P.iron);
  box(buf, BELT_X, BELT_Y, BELT_W, 1, P.slate);
  for (let x = lo; x < hi; x += 1) if (((x - Math.floor(shift)) % 6 + 6) % 6 === 0) { dot(buf, x, BELT_Y, P.fog); dot(buf, x, BELT_Y + 1, P.slate); }
  box(buf, BELT_X, BELT_Y + 2, BELT_W, 3, P.fog);
  box(buf, BELT_X, BELT_Y + 2, BELT_W, 1, P.white);
  box(buf, BELT_X, BELT_Y + 4, BELT_W, 1, P.steel);
  hazard(buf, BELT_X + 6, BELT_Y + 3, BELT_W - 12, 1, 0);
  const spin = tick(t, 140) % 2;
  for (let x = BELT_X + 8; x < BELT_X + BELT_W - 6; x += 9) { box(buf, x, BELT_Y + 5, 2, 2, P.iron); dot(buf, x + spin, BELT_Y + 5 + spin, P.fog); }
  let latest;
  let under;
  for (let i = 0; i < 4; i += 1) {
    const run = shift + i * 26;
    const bx = Math.floor(BELT_X + (run % BELT_W)) - 4;
    const id = Math.floor(run / BELT_W) * 4 + i;
    const ok = noise(id, 7) > 0.24;
    const tall = 6 + Math.floor(noise(id, 3) * 3);
    const wide = 8 + Math.floor(noise(id, 5) * 2);
    const top = BELT_Y - tall;
    const [main, shade, lid] = noise(id, 9) > 0.5 ? [P.tan, P.wood, P.sand] : [P.sand, P.tan, P.cream];
    clip(buf, bx, top, wide, tall, main, lo, hi);
    clip(buf, bx, top, wide, 1, lid, lo, hi);
    clip(buf, bx + wide - 1, top + 1, 1, tall - 1, shade, lo, hi);
    clip(buf, bx, BELT_Y - 1, wide, 1, shade, lo, hi);
    clip(buf, bx + 3, top, 2, 2, P.cream, lo, hi);
    const mid = bx + wide / 2;
    if (mid > SCAN_X + 1 && bx > lo && bx + wide < hi) {
      const mx = bx + 2;
      const my = top + 2;
      if (ok) { dot(buf, mx, my + 2, P.green); dot(buf, mx + 1, my + 3, P.green); dot(buf, mx + 2, my + 2, P.green); dot(buf, mx + 3, my + 1, P.green); dot(buf, mx + 4, my, P.green); }
      else { for (let k = 0; k < 4; k += 1) { dot(buf, mx + k, my + k, P.red); dot(buf, mx + 3 - k, my + k, P.red); } }
      if (latest === undefined || mid < latest.mid) latest = { mid, ok };
    }
    if (Math.abs(mid - SCAN_X) < 5) under = { ok, top };
  }
  for (const hx of [BELT_X - 2, BELT_X + BELT_W - 6]) {
    box(buf, hx, 30, 8, 3, P.steel);
    box(buf, hx, 30, 8, 1, P.white);
    for (let i = 0; i < 4; i += 1) {
      const flap = Math.round(Math.sin(t / 240 + i * 1.3 + hx) * 0.6);
      box(buf, hx + i * 2, 33, 2, 6 + flap, i % 2 === 0 ? P.iron : P.slate);
    }
    hazard(buf, hx, 29, 8, 1);
  }
  return { latest, under };
}

function scanner(buf, t, seen) {
  const sweep = Math.round(Math.sin(t / 230) * 6);
  const { latest, under } = seen;
  const tint = under ? (under.ok ? P.lime : P.red) : P.lime;
  const bx = under ? SCAN_X + Math.round(Math.sin(t / 60) * 3) : SCAN_X + sweep;
  const floorY = under ? under.top : BELT_Y;
  for (let y = 31; y < floorY; y += 1) dot(buf, bx, y, tint, 0.85);
  for (let y = 31; y < floorY; y += 1) { dot(buf, bx - 1, y, tint, 0.28); dot(buf, bx + 1, y, tint, 0.28); }
  dot(buf, bx, floorY - 1, P.white);
  glow(buf, bx, floorY - 1, under ? 7 : 4, tint, under ? 0.55 : 0.35);
  box(buf, SCAN_X - 10, 26, 2, BELT_Y - 21, P.steel); box(buf, SCAN_X - 10, 26, 1, BELT_Y - 21, P.fog);
  box(buf, SCAN_X + 9, 26, 2, BELT_Y - 21, P.steel); box(buf, SCAN_X + 10, 26, 1, BELT_Y - 21, P.slate);
  box(buf, SCAN_X - 11, 23, 23, 7, P.white);
  box(buf, SCAN_X - 11, 23, 23, 1, P.fog);
  box(buf, SCAN_X - 11, 29, 23, 1, P.steel);
  box(buf, SCAN_X + 10, 24, 2, 6, P.fog);
  box(buf, SCAN_X - 8, 30, 17, 1, P.iron);
  box(buf, SCAN_X - 7, 30, 15, 1, tint, 0.7);
  box(buf, SCAN_X - 9, 25, 7, 3, DARK);
  if (latest) {
    if (latest.ok) { dot(buf, SCAN_X - 8, 26, P.lime); dot(buf, SCAN_X - 7, 27, P.lime); dot(buf, SCAN_X - 6, 26, P.lime); dot(buf, SCAN_X - 5, 25, P.lime); }
    else { dot(buf, SCAN_X - 8, 25, P.red); dot(buf, SCAN_X - 6, 25, P.red); dot(buf, SCAN_X - 7, 26, P.red); dot(buf, SCAN_X - 8, 27, P.red); dot(buf, SCAN_X - 6, 27, P.red); }
  }
  box(buf, SCAN_X, 25, 5, 3, P.green);
  box(buf, SCAN_X, 25, 5, 1, P.lime);
  const lamp = under ? tint : tick(t, 450) % 2 ? P.gold : P.amber;
  box(buf, SCAN_X + 7, 25, 2, 2, lamp);
  if (under) glow(buf, SCAN_X + 8, 25, 6, tint, 0.6);
}

function bench(buf, x, t) {
  box(buf, x, 46, 31, 12, P.white);
  box(buf, x + 28, 47, 3, 11, P.fog);
  box(buf, x, 57, 31, 1, P.steel);
  box(buf, x - 1, 44, 33, 2, P.steel);
  box(buf, x - 1, 44, 33, 1, P.fog);
  box(buf, x + 2, 48, 11, 8, P.fog); box(buf, x + 15, 48, 11, 8, P.fog);
  box(buf, x + 2, 48, 11, 1, P.white); box(buf, x + 15, 48, 11, 1, P.white);
  box(buf, x + 6, 50, 3, 1, P.green); box(buf, x + 19, 50, 3, 1, P.green);
  box(buf, x + 1, 42, 13, 2, P.slate);
  box(buf, x + 1, 37, 13, 1, P.slate);
  const liquids = [P.lime, P.mint, P.gold, P.green];
  liquids.forEach((color, i) => {
    const tx = x + 2 + i * 3;
    const level = 3 + ((i * 2 + 1) % 3);
    box(buf, tx, 34, 2, 9, P.ice, 0.75);
    box(buf, tx, 34, 1, 9, P.white, 0.8);
    box(buf, tx, 43 - level, 2, level, color);
    dot(buf, tx, 43 - level, P.white, 0.6);
    const rise = (tick(t, 150 + i * 45) + i * 3) % 8;
    if (rise < level + 3) dot(buf, tx + (rise % 2), 42 - rise, rise < level ? P.white : color, rise < level ? 0.9 : 0.6);
  });
  const fx = x + 20;
  box(buf, fx - 1, 43, 5, 1, P.iron);
  box(buf, fx + 1, 30, 2, 6, P.ice, 0.8);
  box(buf, fx, 29, 4, 1, P.fog);
  disc(buf, fx + 1, 39, 4, P.ice, 0.8);
  box(buf, fx - 2, 39, 8, 3, P.lime); box(buf, fx - 1, 42, 6, 1, P.lime); box(buf, fx - 2, 39, 8, 1, P.white, 0.55);
  dot(buf, fx - 2, 37, P.white); dot(buf, fx - 1, 36, P.white);
  for (let i = 0; i < 3; i += 1) {
    const rise = (tick(t, 120 + i * 30) + i * 4) % 9;
    if (rise < 4) dot(buf, fx - 1 + i * 2, 41 - rise, P.white, 0.85);
    else if (rise < 8) dot(buf, fx + 1 + ((rise + i) % 2), 38 - rise, P.lime, 0.75 - (rise - 4) * 0.15);
  }
  glow(buf, fx + 1, 39, 7, P.lime, 0.2 + 0.08 * Math.sin(t / 300));
  for (let i = 0; i < 3; i += 1) {
    const lap = ((t / 2300) + i / 3) % 1;
    disc(buf, fx + 1 + Math.round(Math.sin(lap * 6 + i) * 1.5), 27 - Math.round(lap * 7), lap < 0.5 ? 1 : 0, P.white, 0.5 * (1 - lap));
  }
  const zx = x + 26;
  box(buf, zx - 3, 37, 8, 7, P.fog);
  box(buf, zx - 3, 37, 8, 1, P.white);
  box(buf, zx + 4, 38, 1, 6, P.steel);
  box(buf, zx - 2, 35, 6, 2, P.slate); box(buf, zx - 2, 35, 6, 1, P.steel);
  disc(buf, zx, 40, 2, DARK);
  const a = t / 55;
  dot(buf, zx + Math.round(Math.cos(a) * 2), 40 + Math.round(Math.sin(a) * 2), P.lime);
  dot(buf, zx - Math.round(Math.cos(a) * 2), 40 - Math.round(Math.sin(a) * 2), P.mint);
  dot(buf, zx, 40, P.slate);
  dot(buf, zx + 3, 43, tick(t, 260) % 2 ? P.lime : P.green);
  if (tick(t, 60) % 2) dot(buf, zx - 3, 36, P.white, 0.6);
}

function rejectBin(buf, x, y, t) {
  box(buf, x + 2, y - 13, 7, 5, P.sand); box(buf, x + 2, y - 13, 7, 1, P.cream); box(buf, x + 8, y - 12, 1, 4, P.tan);
  for (let k = 0; k < 3; k += 1) { dot(buf, x + 4 + k, y - 12 + k, P.red); dot(buf, x + 6 - k, y - 12 + k, P.red); }
  box(buf, x + 9, y - 11, 5, 3, P.tan); box(buf, x + 9, y - 11, 5, 1, P.sand);
  box(buf, x, y - 9, 16, 9, P.slate);
  box(buf, x, y - 9, 16, 1, P.fog);
  box(buf, x, y - 8, 1, 8, P.steel);
  box(buf, x + 14, y - 8, 2, 8, P.iron);
  box(buf, x, y - 1, 16, 1, P.iron);
  box(buf, x + 3, y - 6, 9, 4, P.red);
  box(buf, x + 3, y - 6, 9, 1, P.coral);
  box(buf, x + 5, y - 4, 5, 1, P.white);
  box(buf, x + 2, y, 2, 1, P.ink); box(buf, x + 12, y, 2, 1, P.ink);
  dot(buf, x + 13, y - 7, tick(t, 700) % 2 ? P.red : P.wine);
}

function floorMarks(buf, t) {
  box(buf, 26, 67, 130, 1, P.lime, 0.75);
  box(buf, 26, 68, 130, 1, P.green, 0.55);
  const step = tick(t, 220) % 12;
  for (let x = 30; x < 152; x += 12) {
    const ax = x + step;
    if (ax > 150) continue;
    dot(buf, ax, 66, P.green); dot(buf, ax + 1, 67, P.white); dot(buf, ax, 69, P.green);
  }
  hazard(buf, 150, 74, 10, 2);
  hazard(buf, 150, 62, 10, 2);
  box(buf, 62, 59, 12, 1, P.steel, 0.6); box(buf, 86, 59, 14, 1, P.steel, 0.6);
}

export default {
  name: "testlab",
  title: "Test lab",
  door: { side: "right", y: 77 },
  stations: [
    { x: 81, y: 77, pose: "act" },
    { x: 52, y: 73, pose: "type" },
    { x: 110, y: 73, pose: "type" },
    { x: 31, y: 77, pose: "act" },
    { x: 142, y: 77, pose: "act" },
  ],
  back(buf, t) {
    wall(buf, ["#d2d9e5", "#dce2eb", "#e6eaf1"], P.steel);
    tiles(buf, "#e9edf3", "#d6dce7");
    ceiling(buf, t);
    fan(buf, 3, 6, t);
    screen(buf, 26, 7, 23, 17, t, "tests", P.iron);
    screen(buf, 53, 7, 19, 10, t, "chart", P.iron);
    statusPanel(buf, 53, 20, t);
    sign(buf, 76, 8, "SCAN", P.lime);
    radar(buf, 108, 15, t);
    scope(buf, 121, 7, t);
    screen(buf, 144, 7, 14, 17, t + 1700, "tests", P.iron);
    hazard(buf, BELT_X + 2, FLOOR - 3, BELT_W - 4, 2, 1);
    const seen = conveyor(buf, t);
    scanner(buf, t, seen);
    dock(buf, 1, t);
    bench(buf, 128, t);
    floorMarks(buf, t);
    rejectBin(buf, 2, 77, t);
    chair(buf, 52, 73, P.moss, P.green);
    chair(buf, 110, 73, P.moss, P.green);
  },
  front(buf, t) {
    desk(buf, 52, 73, t, { top: P.white, side: P.fog, dark: P.steel, device: "monitor", glowColor: P.lime, extra: "mug" });
    desk(buf, 110, 73, t, { top: P.white, side: P.fog, dark: P.steel, device: "laptop", glowColor: P.mint, extra: "papers" });
  },
};
