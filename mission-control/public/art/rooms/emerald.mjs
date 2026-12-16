import { H, P, W, box, disc, dot, glow, line, noise, tick } from "../core.mjs";
import { FLOOR, MINERALS, cavern, cluster, crate, drip, ground, lantern, ore, seam, stalactite, stalagmite } from "../cavekit.mjs";

const em = MINERALS.emerald;
const rock = { ...em, rock: ["#14241f", "#1f3a30", "#2d5142"] };
const B0 = "#4e3414";
const B1 = "#9a6c26";
const B2 = "#d6a646";
const B3 = "#f8e39a";
const VINE = "#1c6a38";
const WATER = "#3fc9a4";
const SHADE = "#08120e";
const BELT_Y = 40;
const SCAN_X = 56;
const GAP_X = 67;
const END_X = 118;
const STEP = 18;
const PACE = 90;

function star(buf, x, y, color = P.white) {
  dot(buf, x, y, P.white);
  for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(buf, x + i, y + j, color, 0.6);
}

function shard(buf, x, y, len, dir, t, lean = 0) {
  const [deep, body, shine] = em.gem;
  const wide = Math.max(1, Math.round(len / 4));
  for (let j = 0; j < len; j += 1) {
    const half = Math.min(wide, Math.floor((len - 1 - j) / 2));
    const cx = x + Math.round((lean * j) / len);
    const yy = y + dir * j;
    box(buf, cx - half, yy, half * 2 + 1, 1, body);
    dot(buf, cx - half, yy, shine);
    if (half > 0) dot(buf, cx + half, yy, deep);
  }
  if (tick(t + x * 131, 170) % 16 < 2) star(buf, x + Math.round(lean / 2), y + dir * Math.floor(len / 2), em.gem[2]);
}

function moss(buf) {
  for (let i = 0; i < 34; i += 1) {
    const x = Math.floor(noise(i, 301) * W);
    const y = 10 + Math.floor(noise(i, 302) * (FLOOR - 14));
    const w = 3 + Math.floor(noise(i, 303) * 7);
    box(buf, x, y, w, 2, P.moss, 0.6);
    box(buf, x + 1, y - 1, Math.max(1, w - 2), 1, P.moss, 0.5);
    dot(buf, x + 1, y, P.green, 0.7);
    if (noise(i, 304) > 0.5) dot(buf, x + w - 2, y - 1, P.lime, 0.55);
  }
}

function vine(buf, x, top, len, t, seed) {
  let px = x;
  for (let j = 0; j < len; j += 1) {
    const sx = x + Math.round(Math.sin(t / 800 + seed * 1.7 + j / 5) * ((j / len) * 2.2));
    dot(buf, sx, top + j, VINE);
    if (sx !== px) dot(buf, px, top + j, VINE);
    if (j % 3 === 1) dot(buf, sx + (j % 2 ? 1 : -1), top + j, j % 6 === 1 ? P.lime : P.green);
    if (j % 5 === 4) dot(buf, sx + (j % 2 ? -1 : 1), top + j, P.green);
    px = sx;
  }
  dot(buf, px, top + len, P.lime);
}

function root(buf, x, top, len, t, seed) {
  for (let j = 0; j < len; j += 1) {
    const sx = x + Math.round(Math.sin(j / 3 + seed) * 1.2 + Math.sin(t / 1400 + seed) * (j / len));
    dot(buf, sx, top + j, P.brown);
    if (j < len / 2) dot(buf, sx + 1, top + j, "#3c2a1e");
    if (j === Math.floor(len * 0.6)) { dot(buf, sx - 1, top + j + 1, P.brown); dot(buf, sx - 2, top + j + 2, P.brown); }
  }
}

function fungus(buf, x, y, t, seed, big = false) {
  const pulse = 0.5 + 0.5 * Math.sin(t / 650 + seed * 2.1);
  const cap = pulse > 0.5 ? "#e4ffc0" : "#c2f58c";
  glow(buf, x, y - 2, big ? 9 : 6, P.lime, 0.14 + pulse * 0.2);
  if (big) {
    box(buf, x, y - 2, 1, 3, P.cream); dot(buf, x, y, "#9fb890");
    box(buf, x - 2, y - 3, 5, 1, P.lime); box(buf, x - 3, y - 2, 7, 1, P.green); box(buf, x - 1, y - 4, 3, 1, cap); dot(buf, x - 2, y - 3, cap); dot(buf, x + 1, y - 3, P.white);
    box(buf, x + 4, y - 1, 1, 2, P.cream); box(buf, x + 3, y - 2, 3, 1, P.lime); dot(buf, x + 4, y - 3, cap);
    return;
  }
  box(buf, x, y - 1, 1, 2, P.cream);
  box(buf, x - 1, y - 2, 3, 1, P.lime); dot(buf, x, y - 3, cap); dot(buf, x - 2, y - 1, P.green); dot(buf, x + 2, y - 1, P.green);
}

function bracket(buf, x, y, t, seed) {
  const pulse = 0.5 + 0.5 * Math.sin(t / 800 + seed * 1.3);
  glow(buf, x, y + 2, 7, P.lime, 0.12 + pulse * 0.16);
  for (let i = 0; i < 3; i += 1) {
    const bx = x + (i % 2 ? 2 : 0);
    const by = y + i * 3;
    box(buf, bx - 1, by - 1, 3, 1, pulse > 0.4 ? "#e4ffc0" : "#c2f58c"); box(buf, bx - 2, by, 5, 1, P.lime); box(buf, bx - 1, by + 1, 3, 1, VINE);
  }
}

function waterfall(buf, x, top, bottom, t) {
  for (let y = top; y < bottom; y += 1) {
    const wob = Math.round(Math.sin(y / 6) * 0.6);
    box(buf, x + wob, y, 4, 1, WATER, 0.85);
    dot(buf, x + wob, y, "#1f8f7a", 0.8); dot(buf, x + wob + 3, y, "#8ff0d6", 0.7);
    if ((y - tick(t, 60) + 400) % 5 === 0) dot(buf, x + wob + 1, y, P.white, 0.9);
    if ((y - tick(t, 85) + 400) % 7 === 0) dot(buf, x + wob + 2, y, P.mint);
  }
  const s = tick(t, 110) % 3;
  dot(buf, x - 1 - s, bottom - 1, P.white, 0.8); dot(buf, x + 3 + s, bottom - 1 - (s % 2), P.white, 0.8); dot(buf, x + 1, bottom - 2 - s, P.mint, 0.7);
}

function stream(buf, t) {
  for (let x = 0; x < W; x += 1) {
    const y = 61 + Math.round(Math.sin(x / 11) * 1.2);
    dot(buf, x, y, "#1f8f7a", 0.85);
    dot(buf, x, y + 1, WATER, 0.7);
    if ((x - tick(t, 120) + 800) % 9 === 0) { dot(buf, x, y + 1, P.white, 0.8); dot(buf, x - 1, y + 1, P.mint, 0.8); }
    if ((x - tick(t, 170) + 800) % 13 === 4) dot(buf, x, y, P.mint, 0.7);
  }
}

function pipeH(buf, x0, x1, y) {
  box(buf, x0, y, x1 - x0, 1, B2); box(buf, x0, y + 1, x1 - x0, 1, B0);
  for (let x = x0 + 5; x < x1; x += 17) { box(buf, x, y - 1, 2, 4, B1); dot(buf, x, y - 1, B3); }
}

function pipeV(buf, x, y0, y1) {
  box(buf, x, y0, 1, y1 - y0, B2); box(buf, x + 1, y0, 1, y1 - y0, B0);
  box(buf, x - 1, y0 + 2, 4, 2, B1);
}

function gauge(buf, cx, cy, t, seed) {
  disc(buf, cx, cy, 3, B0); disc(buf, cx, cy, 2, P.cream);
  dot(buf, cx - 2, cy - 2, B3);
  const a = -Math.PI / 2 + Math.sin(t / 420 + seed) * 0.7 + (noise(tick(t, 130), seed) - 0.5) * 0.9;
  line(buf, cx, cy, cx + Math.cos(a) * 2, cy + Math.sin(a) * 2, P.red);
  dot(buf, cx, cy, P.ink);
}

function puff(buf, x, y, t, seed, period = 3200) {
  const cycle = (t + seed * 870) % period;
  if (cycle > 1500) return;
  const k = cycle / 1500;
  for (let i = 0; i < 3; i += 1) {
    const py = y - k * 9 - i * 2;
    const px = x + Math.sin(cycle / 200 + i * 2 + seed) * (1 + k * 2);
    disc(buf, Math.round(px), Math.round(py), k > 0.35 && i < 2 ? 1 : 0, P.white, 0.6 * (1 - k));
  }
  if (cycle < 250) { dot(buf, x, y, P.white); dot(buf, x, y - 1, P.white); }
}

function valve(buf, x, y, t, seed) {
  box(buf, x - 1, y - 1, 3, 4, B1);
  box(buf, x - 2, y - 3, 5, 1, P.red); dot(buf, x, y - 2, P.iron); dot(buf, x - 2, y - 3, P.coral);
  puff(buf, x + 3, y - 2, t, seed);
}

function boiler(buf, t) {
  box(buf, 8, 27, 15, 27, B1);
  box(buf, 9, 25, 13, 2, B2); box(buf, 11, 24, 9, 1, B2);
  box(buf, 8, 27, 2, 27, B2); box(buf, 9, 27, 1, 27, B3); box(buf, 20, 27, 3, 27, B0);
  for (const y of [31, 41]) { box(buf, 8, y, 15, 1, B0); for (let x = 9; x < 22; x += 3) dot(buf, x, y - 1, B3); }
  gauge(buf, 15, 36, t, 2);
  box(buf, 10, 44, 10, 6, P.ink);
  const f = tick(t, 95) % 4;
  box(buf, 11, 46 - (f % 2), 8, 3 + (f % 2), P.orange); box(buf, 12 + f, 46, 3, 3, P.gold); dot(buf, 13 + ((f * 2) % 5), 45, P.cream);
  for (let x = 12; x < 19; x += 2) box(buf, x, 44, 1, 6, P.ink);
  glow(buf, 15, 47, 12, P.orange, 0.22 + (f % 2) * 0.05);
  pipeV(buf, 15, 17, 24);
  box(buf, 10, 22, 2, 3, B1); dot(buf, 10, 21, B3);
  puff(buf, 10, 20, t, 5, 4100);
}

function hopper(buf, t) {
  const shake = tick(t, 140) % 2;
  box(buf, 31, 8, 5, 16, P.iron); box(buf, 31, 8, 1, 16, P.slate); for (let y = 11; y < 24; y += 5) box(buf, 30, y, 7, 1, B1);
  for (let j = 0; j < 11; j += 1) {
    const half = 8 - Math.floor(j / 2);
    box(buf, 33 - half + shake, 25 + j, half * 2 + 1, 1, j === 0 ? B3 : B1);
    dot(buf, 33 - half + shake, 25 + j, B2); dot(buf, 33 + half + shake, 25 + j, B0);
  }
  box(buf, 26 + shake, 30, 15, 1, B0);
  for (let i = 0; i < 4; i += 1) { box(buf, 27 + i * 4 + shake, 23 - (i % 2), 3, 2 + (i % 2), "#62756b"); dot(buf, 27 + i * 4 + shake, 23 - (i % 2), "#9fb3a6"); }
  dot(buf, 32 + shake, 23, em.gem[1]);
}

function belt(buf, x0, x1, t, dir = 1) {
  box(buf, x0, BELT_Y, x1 - x0, 1, "#1c2226");
  for (let x = x0; x < x1; x += 1) if ((x - dir * tick(t, PACE) + 4000) % 4 === 0) dot(buf, x, BELT_Y, "#5c676c");
  box(buf, x0, BELT_Y + 1, x1 - x0, 1, B2); box(buf, x0, BELT_Y + 2, x1 - x0, 1, B1); box(buf, x0, BELT_Y + 3, x1 - x0, 1, B0);
  for (let x = x0; x < x1; x += 1) if ((x + dir * tick(t, PACE) + 4000) % 4 === 0) dot(buf, x, BELT_Y + 3, "#2a1c0c");
  for (const x of [x0, x1 - 1]) { disc(buf, x, BELT_Y + 1, 2, B0); disc(buf, x, BELT_Y + 1, 1, B2); const a = (t / 160) * dir; dot(buf, x + Math.round(Math.cos(a)), BELT_Y + 1 + Math.round(Math.sin(a)), P.ink); }
  for (let x = x0 + 6; x < x1 - 4; x += 8) dot(buf, x, BELT_Y + 2, B3);
}

function legs(buf, xs) {
  for (const x of xs) { box(buf, x, BELT_Y + 3, 1, FLOOR - BELT_Y - 2, B0); box(buf, x + 1, BELT_Y + 3, 1, FLOOR - BELT_Y - 2, "#2a1c0c"); box(buf, x - 1, FLOOR, 4, 1, B1); dot(buf, x, BELT_Y + 9, B2); }
}

function lump(buf, x, y, good, lit) {
  box(buf, x - 2, y - 2, 4, 3, "#b4c2b8"); box(buf, x - 1, y - 3, 2, 1, "#b4c2b8");
  dot(buf, x - 2, y - 2, P.white); dot(buf, x - 1, y - 3, P.white); box(buf, x - 2, y, 4, 1, "#6a7a72"); dot(buf, x + 1, y - 2, "#8c9c92");
  if (good) { box(buf, x - 1, y - 2, 2, 2, lit ? em.gem[2] : em.gem[1]); dot(buf, x, y - 1, em.gem[1]); dot(buf, x + 1, y - 1, em.gem[0]); if (lit) { glow(buf, x, y - 1, 5, P.lime, 0.35); dot(buf, x - 1, y - 2, P.white); } }
  else { dot(buf, x - 1, y - 1, "#4a5a52"); dot(buf, x, y - 2, "#4a5a52"); }
}

function sorter(buf, t) {
  const travel = t / PACE;
  const offset = travel % STEP;
  const base = Math.floor(travel / STEP);
  let verdict = 0;
  let scanning = false;
  let open = false;
  const lumps = [];
  for (let n = 0; n < 6; n += 1) {
    const x = 34 + offset + n * STEP;
    const good = noise(base - n, 77) > 0.38;
    if (x >= SCAN_X - 2 && x < GAP_X + 4) verdict = good ? 1 : 2;
    if (Math.abs(x - SCAN_X) <= 2) scanning = true;
    if (!good && x > GAP_X - 4 && x < GAP_X + 14) open = true;
    lumps.push([x, good]);
  }
  legs(buf, [34, 50, 63, 77, 96, 114]);
  line(buf, 51, 46, 62, 55, B0); line(buf, 97, 46, 113, 55, B0); line(buf, 113, 46, 97, 55, "#2a1c0c");
  box(buf, 65, 51, 11, 8, P.iron); box(buf, 65, 51, 11, 1, P.steel); box(buf, 65, 52, 1, 7, P.slate); box(buf, 75, 52, 1, 7, P.ink);
  for (let i = 0; i < 4; i += 1) { box(buf, 66 + i * 2, 50 - (i % 2), 3, 2, "#55665d"); dot(buf, 66 + i * 2, 50 - (i % 2), "#93a69a"); }
  line(buf, 66, 43, 68, 48, B1); line(buf, 74, 43, 72, 48, B0); box(buf, 68, 48, 1, 3, B1); box(buf, 72, 48, 1, 3, B0);
  belt(buf, 30, GAP_X, t);
  belt(buf, 74, END_X, t);
  if (open) { line(buf, 68, BELT_Y, 70, BELT_Y + 4, B3); dot(buf, 67, BELT_Y, P.red); }
  else { box(buf, 67, BELT_Y, 7, 1, B3); dot(buf, 67, BELT_Y, P.iron); }
  for (const [x, good] of lumps) {
    if (x <= GAP_X || (good && x < END_X)) lump(buf, Math.round(x), BELT_Y - 1 - (x < 36 ? Math.round(36 - x) * 2 : 0), good, x > SCAN_X);
    else if (good) { const p = x - END_X; if (p < 5) lump(buf, END_X + Math.round(p), BELT_Y - 1 + Math.round(p * p * 0.35), true, true); }
    else { const p = x - GAP_X; const y = BELT_Y - 1 + p * p * 0.3; if (y < 51) lump(buf, 69 + Math.min(1, Math.round(p / 2)), Math.round(y), false, false); else if (y < 58) { dot(buf, 68, 49, P.fog, 0.6); dot(buf, 72, 48, P.fog, 0.5); dot(buf, 70, 47, P.fog, 0.5); } }
  }
  pipeV(buf, 56, 18, 22);
  box(buf, 50, 29, 2, 11, B1); box(buf, 50, 29, 1, 11, B2); box(buf, 61, 29, 2, 11, B0); dot(buf, 61, 29, B1);
  box(buf, 48, 21, 17, 9, B1); box(buf, 48, 21, 17, 1, B3); box(buf, 48, 29, 17, 1, B0); box(buf, 48, 22, 1, 7, B2); box(buf, 64, 22, 1, 8, B0);
  for (const [x, y] of [[49, 22], [63, 22], [49, 28], [63, 28]]) dot(buf, x, y, B3);
  const tone = verdict === 1 ? P.lime : verdict === 2 ? P.red : P.teal;
  disc(buf, SCAN_X, 26, 4, B0); disc(buf, SCAN_X, 26, 3, P.ink); disc(buf, SCAN_X, 26, 2, scanning ? P.white : tone);
  dot(buf, SCAN_X - 1, 25, P.white); dot(buf, SCAN_X + 1, 27, verdict === 2 ? P.wine : P.moss);
  dot(buf, 50, 24, verdict === 1 ? P.lime : "#17402a"); dot(buf, 50, 26, verdict === 2 ? P.red : "#4a1a22");
  dot(buf, 62, 24 + (tick(t, 240) % 3), P.gold);
  box(buf, 54, 30, 5, 2, B0); box(buf, 55, 32, 3, 1, P.ink);
  if (scanning) {
    for (let y = 33; y < BELT_Y; y += 1) { const half = Math.floor((y - 31) / 3); box(buf, SCAN_X - half, y, half * 2 + 1, 1, tone, 0.6); }
    glow(buf, SCAN_X, 34, 13, tone, 0.5);
    star(buf, SCAN_X, 26, tone);
  } else { dot(buf, SCAN_X, 33 + (tick(t, 120) % 6), tone, 0.7); if (verdict) glow(buf, SCAN_X, 26, 8, tone, 0.35); }
}

function scales(buf, t) {
  const tilt = Math.round(Math.sin(t / 1250) * 2 + Math.sin(t / 430) * 0.6);
  box(buf, 94, 32, 9, 1, B2); box(buf, 95, 31, 7, 1, B1); box(buf, 98, 20, 1, 11, B2); box(buf, 99, 21, 1, 10, B0);
  disc(buf, 98, 19, 1, B3);
  line(buf, 90, 21 + tilt, 106, 21 - tilt, B2); dot(buf, 98, 21, B3);
  for (const [x, dy, good] of [[90, tilt, true], [106, -tilt, false]]) {
    const y = 21 + dy;
    line(buf, x, y, x - 2, y + 5, B0); line(buf, x, y, x + 2, y + 5, B0);
    box(buf, x - 3, y + 6, 7, 1, B2); box(buf, x - 2, y + 7, 5, 1, B0); dot(buf, x - 3, y + 6, B3);
    if (good) { box(buf, x - 1, y + 4, 3, 2, em.gem[1]); dot(buf, x - 1, y + 4, em.gem[2]); dot(buf, x + 1, y + 5, em.gem[0]); }
    else { box(buf, x - 1, y + 4, 2, 2, P.iron); dot(buf, x - 1, y + 4, P.steel); dot(buf, x + 1, y + 5, P.slate); }
  }
  if (tick(t, 210) % 11 < 2) star(buf, 89, 25 + tilt, em.gem[2]);
}

function panel(buf, t) {
  pipeV(buf, 147, 18, 29);
  box(buf, 145, 48, 4, 11, B0); box(buf, 145, 48, 1, 11, B1); box(buf, 143, 58, 8, 1, B1);
  box(buf, 138, 29, 18, 19, B1); box(buf, 138, 29, 18, 1, B3); box(buf, 138, 29, 1, 19, B2); box(buf, 155, 30, 1, 18, B0); box(buf, 138, 47, 18, 1, B0);
  box(buf, 140, 31, 14, 15, "#15231e");
  for (let i = 0; i < 4; i += 1) {
    const on = noise(tick(t, 330 + i * 70), i + 20) > 0.45;
    const tone = [P.lime, P.gold, P.red, P.mint][i];
    dot(buf, 141 + i * 3, 33, on ? tone : P.iron); if (on) glow(buf, 141 + i * 3, 33, 3, tone, 0.35);
  }
  gauge(buf, 151, 41, t, 9);
  for (let i = 0; i < 3; i += 1) {
    const x = 141 + i * 3;
    const up = tick(t + i * 900, 2300 + i * 500) % 2 === 0;
    box(buf, x, 36, 1, 9, P.ink); box(buf, x, up ? 37 : 41, 1, 4, P.steel);
    box(buf, x - 1 + (i === 0 ? 1 : 0), up ? 36 : 44, 2, 2, i === 1 ? P.cream : P.red);
  }
  for (const [x, y] of [[139, 30], [154, 30], [139, 46], [154, 46]]) dot(buf, x, y, B3);
}

function ledge(buf, x, y, w) {
  box(buf, x, y, w, 2, rock.rock[2]); box(buf, x + 1, y + 2, w - 2, 1, rock.rock[0]); box(buf, x + 3, y + 3, w - 7, 1, rock.rock[0], 0.7);
  for (let i = 0; i < w; i += 1) if (noise(i, x) > 0.35) dot(buf, x + i, y, noise(i, x + 1) > 0.6 ? P.green : P.moss);
  dot(buf, x + 2, y + 2, P.moss); dot(buf, x + w - 4, y + 3, VINE);
}

function fireflies(buf, t) {
  for (let i = 0; i < 7; i += 1) {
    const x = (noise(i, 510) * W + Math.sin(t / (900 + i * 130) + i) * 9 + t / (260 + i * 40)) % W;
    const y = 20 + noise(i, 511) * 34 + Math.sin(t / (700 + i * 90) + i * 2) * 5;
    const on = 0.5 + 0.5 * Math.sin(t / (300 + i * 37) + i);
    dot(buf, x, y, "#d8ffb0", 0.35 + on * 0.6);
    if (on > 0.6) glow(buf, Math.round(x), Math.round(y), 3, P.lime, 0.3);
  }
}

function corner(buf, x0, x1, peak, seed, top = false) {
  for (let x = x0; x < x1; x += 1) {
    const k = (x - x0) / (x1 - x0 - 1);
    const fall = seed % 2 ? k : 1 - k;
    const h = Math.round(peak * fall * fall + noise(Math.floor(x / 2), seed) * 2);
    if (h <= 0) continue;
    if (top) { box(buf, x, 0, 1, h, SHADE); dot(buf, x, h, SHADE, 0.5); }
    else { box(buf, x, H - h, 1, h, SHADE); dot(buf, x, H - h, "#1b3a2c"); }
  }
}

export default {
  name: "emerald",
  title: "Emerald assay cave",
  mineral: "Emerald",
  door: { side: "right", y: 77 },
  stations: [
    { x: 80, y: 76, pose: "mine" },
    { x: 124, y: 76, pose: "mine", flip: true },
    { x: 16, y: 76, pose: "mine" },
    { x: 60, y: 76, pose: "mine", flip: true },
    { x: 144, y: 78, pose: "act" },
  ],
  back(buf, t) {
    cavern(buf, rock, { seed: 5, ceiling: 9 });
    moss(buf);
    seam(buf, 38, 34, 10, em, t, 0.1);
    seam(buf, 108, 30, 22, em, t, 0.15);
    seam(buf, 60, 12, 20, em, t, 0.1);
    for (const [x, y, len, lean] of [[42, 22, 5, -1], [46, 23, 7, 1], [44, 23, 4, 0], [134, 40, 6, -1], [137, 41, 4, 1], [118, 47, 5, 0], [84, 50, 5, 1], [87, 51, 4, -1]]) shard(buf, x, y, len, -1, t, lean);
    glow(buf, 44, 20, 8, em.gem[1], 0.18);
    for (const [x, top, len] of [[24, 9, 7], [70, 10, 6], [112, 9, 8], [154, 8, 11]]) stalactite(buf, x, top, len, rock);
    for (const [x, y, len, lean] of [[66, 9, 9, 1], [63, 9, 6, -1], [69, 9, 5, 2], [128, 8, 10, -1], [132, 8, 13, 1], [136, 8, 7, 2], [90, 9, 6, 0], [3, 8, 8, 1]]) shard(buf, x, y, len, 1, t, lean);
    glow(buf, 132, 14, 12, em.gem[1], 0.2);
    glow(buf, 66, 13, 9, em.gem[1], 0.18);
    waterfall(buf, 2, 9, 60, t);
    pipeH(buf, 16, 148, 16);
    gauge(buf, 38, 20, t, 1);
    gauge(buf, 112, 20, t, 4);
    valve(buf, 78, 16, t, 1);
    valve(buf, 138, 16, t, 3);
    boiler(buf, t);
    hopper(buf, t);
    ledge(buf, 74, 33, 36);
    cluster(buf, 80, 33, em, t, 1);
    scales(buf, t);
    ledge(buf, 118, 53, 18);
    crate(buf, 121, 53, em);
    lantern(buf, 122, 24, t, P.gold, 7);
    ground(buf, rock, { seed: 5 });
    for (let x = 0; x < W; x += 1) if (noise(x, 420) > 0.55) dot(buf, x, FLOOR + Math.round(Math.sin(x / 13 + 5) * 1.2), noise(x, 421) > 0.7 ? P.green : P.moss);
    stream(buf, t);
    sorter(buf, t);
    panel(buf, t);
    stalagmite(buf, 132, FLOOR + 2, 6, rock, 4);
    stalagmite(buf, 50, FLOOR + 1, 4, rock, 3);
    for (const [x, top, len, seed] of [[9, 8, 13, 1], [27, 10, 9, 2], [46, 10, 7, 3], [84, 10, 8, 4], [104, 9, 6, 5], [118, 10, 9, 6], [143, 9, 11, 7], [157, 12, 20, 8]]) vine(buf, x, top, len, t, seed);
    root(buf, 20, 9, 8, t, 1); root(buf, 96, 9, 9, t, 2); root(buf, 150, 9, 7, t, 3);
    fungus(buf, 104, 32, t, 1); fungus(buf, 76, 32, t, 2); fungus(buf, 134, 52, t, 3, true); fungus(buf, 153, 58, t, 6, true); fungus(buf, 52, 58, t, 9);
    bracket(buf, 28, 44, t, 4); bracket(buf, 90, 44, t, 5); bracket(buf, 114, 24, t, 7); bracket(buf, 6, 36, t, 8); bracket(buf, 157, 30, t, 10);
    for (const [x, y, len, lean] of [[151, 27, 8, 1], [154, 27, 5, 2], [149, 27, 5, -1]]) shard(buf, x, y, len, -1, t, lean);
    glow(buf, 44, 30, 22, P.green, 0.12);
    ore(buf, 16, 76, em, t); ore(buf, 80, 76, em, t);
    drip(buf, 70, 17, t, P.mint);
    drip(buf, 112, 18, t, P.mint);
    glow(buf, 80, 36, 34, P.green, 0.08);
  },
  front(buf, t) {
    fireflies(buf, t);
    corner(buf, 0, 13, 9, 3);
    corner(buf, 148, 160, 8, 4);
    corner(buf, 0, 20, 7, 5, true);
    corner(buf, 138, 160, 8, 6, true);
    fungus(buf, 3, 73, t, 11, true); fungus(buf, 156, 74, t, 12);
    for (let i = 0; i < 6; i += 1) { box(buf, i, 0, 1, H, SHADE, 0.4 * (1 - i / 6)); box(buf, W - 1 - i, 0, 1, H, SHADE, 0.4 * (1 - i / 6)); }
  },
};
