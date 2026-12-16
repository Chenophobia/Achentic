import { H, P, W, box, disc, dot, glow, line, noise, tick } from "../core.mjs";
import { FLOOR, MINERALS, cavern, crate, dust, ground, stalactite, stalagmite } from "../cavekit.mjs";

const O = { ...MINERALS.opal, rock: ["#33213d", "#4d3152", "#6c486c"] };
const BOULDER = ["#45304f", "#6f5076", "#96739a"];
const SHEEN = ["#f4a6c0", "#73d9c8", "#ffe9a0"];
const MILK = "#fff6d8";
const WATER = ["#1c7f8c", "#35bdbb", "#8ff0e0", "#e8fff8"];
const LIME = ["#f3ddc6", "#d9a9aa", "#a57a92"];
const PAPER = [P.pink, P.gold, P.mint, P.coral, P.lilac, P.rose, P.gold, P.mint, P.pink];
const FLECKS = [];
for (let band = 0; band < 5; band += 1) for (let i = 0; i < 20; i += 1) {
  const x = Math.floor(noise(i, 201 + band) * W);
  const y = Math.round(13 + band * 9.5 + Math.sin(x / 13 + band * 2.1) * 4 + (noise(i, 211 + band) - 0.5) * 4);
  if (y < 57) FLECKS.push([x, y, noise(i, 221 + band)]);
}
const NODES = [[22, 40], [88, 24], [34, 14], [100, 44], [150, 26], [8, 46], [78, 14], [96, 34]];

function sheen(buf, x, y, phase, alpha = 1) {
  const k = ((phase % 3) + 3) % 3;
  const index = Math.floor(k);
  const part = Math.round((k - index) * 4) / 4;
  dot(buf, x, y, SHEEN[index], alpha);
  if (part > 0) dot(buf, x, y, SHEEN[(index + 1) % 3], part * alpha);
}

function opalWall(buf, t) {
  const wave = t / 1500;
  for (const [x, y, n] of FLECKS) {
    const phase = x * 0.045 + y * 0.06 - wave + n * 0.6;
    const bright = 0.55 + 0.45 * Math.sin(phase * 2.1 + n * 6);
    sheen(buf, x, y, phase, 0.45 + bright * 0.5);
    if (n > 0.55) sheen(buf, x + 1, y, phase + 0.4, 0.6);
    if (n > 0.8) sheen(buf, x, y + 1, phase + 0.8, 0.5);
    if (bright > 0.97 && n > 0.3) dot(buf, x, y, P.white);
  }
  NODES.forEach(([x, y], index) => {
    box(buf, x + 1, y - 1, 4, 1, O.rock[0]); box(buf, x, y + 3, 5, 1, O.rock[0]); dot(buf, x + 5, y + 1, O.rock[0]); dot(buf, x - 1, y + 1, O.rock[2]);
    for (let j = 0; j < 3; j += 1) for (let i = 0; i < 5; i += 1) {
      if ((i === 0 || i === 4) && j !== 1) continue;
      dot(buf, x + i, y + j, MILK);
      sheen(buf, x + i, y + j, (x + i) * 0.045 + (y + j) * 0.3 - wave + i * 0.22 + index, 0.75);
    }
    dot(buf, x + 1, y, P.white, 0.8);
    glow(buf, x + 2, y + 1, 6, SHEEN[tick(t + index * 700, 1500) % 3], 0.16);
    if (tick(t + index * 330, 200) % 17 === 0) { dot(buf, x + 3, y, P.white); dot(buf, x + 4, y, P.white, 0.6); dot(buf, x + 3, y - 1, P.white, 0.6); dot(buf, x + 3, y + 1, P.white, 0.6); dot(buf, x + 2, y, P.white, 0.6); }
  });
}

function hammock(buf, t) {
  const sway = Math.sin(t / 1150) * 2.6;
  const at = (u) => [Math.round(7 + u * 31 + sway * 4 * u * (1 - u)), Math.round(22 + 11 * 4 * u * (1 - u) * 0.9 + u)];
  const [sx, sy] = at(0);
  const [ex, ey] = at(1);
  for (const n of [0, 2, 4]) { line(buf, 2, 16, sx + 1, sy + n, P.sand); line(buf, 43, 17, ex - 1, ey + n, P.sand); }
  dot(buf, 2, 16, P.steel); dot(buf, 43, 17, P.steel);
  for (let n = 0; n <= 31; n += 1) {
    const [x, y] = at(n / 31);
    const stripe = Math.floor(n / 2) % 4;
    const main = stripe === 0 ? P.pink : stripe === 1 ? P.rose : stripe === 2 ? P.pink : P.mint;
    box(buf, x, y - 1, 1, 1, P.cream);
    box(buf, x, y, 1, 4, main);
    dot(buf, x, y + 1, stripe === 3 ? "#d8fff4" : P.rose);
    dot(buf, x, y + 4, stripe === 3 ? P.teal : P.wine);
    if (n % 4 === 1) dot(buf, x, y + 5 + (tick(t + n * 90, 500) % 2), P.gold);
  }
  const [px, py] = at(0.17);
  box(buf, px - 2, py - 3, 6, 3, P.white); box(buf, px - 2, py - 1, 6, 1, P.fog); dot(buf, px - 2, py - 3, P.fog);
  const [bx, by] = at(0.6);
  box(buf, bx - 5, by - 2, 11, 2, P.gold); box(buf, bx - 5, by - 3, 11, 1, P.cream);
  const hang = Math.round(Math.sin(t / 1150 - 0.6) * 1);
  box(buf, bx + 1 + hang, by + 4, 6, 5, P.amber); box(buf, bx + 1 + hang, by + 8, 6, 1, P.orange); box(buf, bx + 3 + hang, by + 4, 1, 4, P.gold);
}

function lanternRope(buf, t) {
  let n = 0;
  for (let i = 0; i <= 108; i += 1) {
    const u = i / 108;
    const x = 46 + i;
    const y = 14 + Math.round(6 * 4 * u * (1 - u) * 0.8 + Math.sin(u * 9) * 0.6);
    dot(buf, x, y, "#8a6a58");
    if (i % 12 !== 6) continue;
    const color = PAPER[n % PAPER.length];
    const swing = Math.round(Math.sin(t / 800 + n * 1.3) * 0.7);
    const lit = 0.75 + 0.25 * Math.sin(t / (500 + n * 60) + n * 2);
    dot(buf, x + swing, y + 1, P.brown);
    box(buf, x - 1 + swing, y + 2, 3, 4, color);
    box(buf, x + swing, y + 3, 1, 2, lit > 0.8 ? P.white : P.cream);
    dot(buf, x + swing, y + 6, P.gold);
    glow(buf, x + swing, y + 4, 9, color, 0.46 * lit);
    n += 1;
  }
  dot(buf, 46, 13, P.steel); dot(buf, 154, 13, P.steel);
}

function rack(buf, t) {
  box(buf, 42, 20, 27, 2, P.wood); box(buf, 42, 20, 27, 1, P.tan); box(buf, 42, 22, 27, 1, P.ink, 0.4);
  [[46, P.gold, P.amber], [53, P.sky, P.blue]].forEach(([x, top, brim], index) => {
    dot(buf, x, 22, P.iron);
    box(buf, x - 1, 23, 3, 1, top); box(buf, x - 2, 24, 5, 2, top); box(buf, x - 3, 26, 7, 1, brim);
    dot(buf, x - 1, 24, P.white, 0.6);
    dot(buf, x, 25, tick(t + index * 800, 600) % 6 === 0 ? P.white : P.cream);
  });
  dot(buf, 63, 22, P.iron);
  line(buf, 58, 38, 67, 26, P.wood); line(buf, 68, 38, 59, 26, P.tan);
  for (const n of [0, 1]) { line(buf, 55, 28 + n, 59, 24 + n, P.steel); line(buf, 59, 24 + n, 64, 26 + n, n ? P.slate : P.fog); line(buf, 71, 28 + n, 67, 24 + n, n ? P.slate : P.steel); line(buf, 67, 24 + n, 62, 26 + n, n ? P.slate : P.fog); }
  dot(buf, 54, 30, P.fog); dot(buf, 72, 30, P.fog);
  if (tick(t, 270) % 14 === 0) dot(buf, 59, 24, P.white);
}

function guitar(buf, t) {
  crate(buf, 44, 62);
  box(buf, 45, 50, 6, 3, "#7a5a78"); box(buf, 45, 50, 6, 1, P.rose); box(buf, 46, 49, 4, 1, P.cream);
  line(buf, 55, 51, 58, 40, P.ink); line(buf, 57, 51, 60, 40, P.ink);
  line(buf, 56, 51, 59, 40, P.brown);
  for (let n = 0; n < 4; n += 1) dot(buf, 56 + Math.round(n * 0.8), 49 - n * 3, P.cream);
  box(buf, 58, 36, 4, 5, P.ink); box(buf, 59, 37, 2, 3, P.wood); dot(buf, 58, 38, P.cream); dot(buf, 61, 37, P.cream); dot(buf, 61, 39, P.cream);
  disc(buf, 55, 54, 3, P.ink); disc(buf, 54, 59, 4, P.ink);
  disc(buf, 55, 54, 2, "#e09a4a"); disc(buf, 54, 59, 3, "#e09a4a");
  box(buf, 53, 55, 4, 3, "#e09a4a");
  disc(buf, 54, 59, 1, P.gold); dot(buf, 53, 53, P.gold); dot(buf, 52, 58, P.cream);
  dot(buf, 55, 56, P.ink); dot(buf, 54, 57, P.ink); dot(buf, 55, 57, P.brown);
  box(buf, 53, 61, 3, 1, P.brown);
  dot(buf, 56, 61, "#b8741a"); dot(buf, 57, 59, "#b8741a"); dot(buf, 57, 54, "#b8741a");
  if (tick(t, 250) % 16 === 0) { dot(buf, 57, 46, P.white); dot(buf, 53, 53, P.white); }
}

function props(buf, t) {
  box(buf, 87, 73, 11, 3, P.brown); box(buf, 87, 73, 11, 1, P.wood); disc(buf, 87, 74, 1, P.tan); dot(buf, 87, 74, P.brown);
  box(buf, 89, 71, 9, 2, P.wood); box(buf, 89, 71, 9, 1, P.tan); disc(buf, 89, 72, 1, P.sand); dot(buf, 89, 72, P.wood);
  box(buf, 44, 69, 9, 3, P.wood); box(buf, 44, 69, 9, 1, P.tan); box(buf, 44, 71, 9, 1, P.brown); disc(buf, 44, 70, 1, P.sand); dot(buf, 44, 70, P.wood);
  box(buf, 100, 72, 2, 3, P.brown); box(buf, 100, 74, 4, 1, P.brown); dot(buf, 100, 72, P.tan);
  box(buf, 105, 73, 2, 2, P.brown); box(buf, 105, 74, 4, 1, P.brown);
  box(buf, 136, 72, 5, 3, P.cream); box(buf, 136, 72, 5, 1, P.white); box(buf, 136, 74, 5, 1, P.rose); box(buf, 137, 71, 3, 1, P.mint);
  if (tick(t, 330) % 12 === 0) dot(buf, 138, 71, P.white);
}

function campfire(buf, t) {
  const f = tick(t, 100);
  line(buf, 70, 35, 61, 67, P.brown); line(buf, 70, 35, 79, 67, P.brown); line(buf, 71, 35, 80, 67, "#3a2a22");
  line(buf, 70, 35, 70, 30, P.brown); dot(buf, 69, 36, P.sand); dot(buf, 71, 36, P.sand);
  line(buf, 70, 37, 70, 43, P.steel);
  for (let y = 38; y < 43; y += 2) dot(buf, 70, y, P.iron);
  line(buf, 66, 45, 70, 43, P.iron); line(buf, 74, 45, 70, 43, P.iron);
  box(buf, 65, 45, 11, 1, P.steel);
  box(buf, 66, 46, 9, 4, "#252330"); box(buf, 67, 50, 7, 1, "#252330");
  box(buf, 66, 46, 1, 4, P.slate); box(buf, 74, 46, 1, 4, P.ink);
  box(buf, 67, 46, 7, 1, "#c98a3a"); dot(buf, 68 + (f % 5), 46, P.cream);
  dot(buf, 67 + ((f * 3) % 7), 45, P.gold, 0.8);
  box(buf, 67, 50, 7, 1, P.orange, 0.45);
  for (let i = 0; i < 3; i += 1) {
    const rise = (t / 140 + i * 4) % 12;
    dot(buf, 69 + i + Math.sin(rise / 2 + i * 2) * 1.6, 43 - rise, P.white, 0.45 * (1 - rise / 12));
  }
  for (let i = 0; i < 9; i += 1) { const x = 62 + i * 2; disc(buf, x, 67, 1, i % 2 ? "#6b5a78" : "#84728f"); dot(buf, x, 66, "#a593ae"); }
  line(buf, 64, 65, 76, 63, P.brown); line(buf, 64, 63, 76, 65, "#3a2a22"); box(buf, 67, 64, 7, 2, P.brown);
  for (let i = 0; i < 4; i += 1) dot(buf, 66 + i * 3, 65, noise(i, tick(t, 260)) > 0.4 ? P.orange : P.red);
  for (let i = -4; i <= 4; i += 1) {
    const tall = Math.max(1, Math.round(8 - Math.abs(i) * 1.6 + noise(i, f) * 4));
    box(buf, 70 + i, 64 - tall, 1, tall, Math.abs(i) > 2 ? P.red : P.orange);
    if (Math.abs(i) < 4 && tall > 3) box(buf, 70 + i, 64 - tall + 2 + (Math.abs(i) > 1 ? 1 : 0), 1, tall - 2 - (Math.abs(i) > 1 ? 1 : 0), P.orange);
    if (Math.abs(i) < 3 && tall > 4) box(buf, 70 + i, 64 - tall + 3, 1, tall - 3, P.gold);
    if (Math.abs(i) < 2 && tall > 5) box(buf, 70 + i, 61, 1, 3, P.cream);
  }
  dot(buf, 69 + (f % 3), 52 - (f % 2), P.orange, 0.8);
  for (let i = 0; i < 5; i += 1) {
    const rise = (t / (60 + i * 9) + i * 7) % 26;
    const lap = tick(t / (60 + i * 9) + i * 7, 26);
    dot(buf, 66 + noise(i, lap) * 8 + Math.sin(rise / 4 + i) * 2, 56 - rise, rise < 12 ? P.gold : P.orange, 1 - rise / 28);
  }
  const flick = 0.85 + noise(f, 2) * 0.3;
  glow(buf, 70, 58, 34, P.amber, 0.34 * flick);
  glow(buf, 70, 60, 16, P.coral, 0.18 * flick);
  glow(buf, 70, 60, 12, P.gold, 0.32 * flick);
  for (let j = 0; j < 5; j += 1) box(buf, 52 + j * 2, 67 + j, 37 - j * 4, 1, P.amber, 0.2 * flick);
}

function cat(buf, t) {
  const breath = tick(t, 1100) % 2;
  const x = 85;
  const y = 69;
  box(buf, x - 1, y, 12, 1, P.ink, 0.4);
  box(buf, x, y - 3, 10, 3, P.fog);
  box(buf, x + 2, y - 4 - breath, 7, 1 + breath, P.fog);
  box(buf, x + 3, y - 4 - breath, 5, 1, P.white);
  box(buf, x + 5, y - 3, 2, 2, P.steel); box(buf, x + 8, y - 2, 1, 2, P.steel);
  box(buf, x - 2, y - 4, 5, 4, P.fog); box(buf, x - 2, y - 4, 5, 1, P.white);
  const twitch = tick(t, 300) % 23 === 0 ? 1 : 0;
  dot(buf, x - 2, y - 5 - twitch, P.fog); dot(buf, x + 2, y - 5, P.fog); dot(buf, x - 2, y - 4, P.rose);
  dot(buf, x - 1, y - 2, P.iron); dot(buf, x + 1, y - 2, P.iron); dot(buf, x, y - 1, P.pink);
  const tail = [0, 0, 0, 1, 0, 0, 0, 0, -1, 0][tick(t, 400) % 10];
  line(buf, x + 9, y - 1, x + 3, y - 1 + (tail > 0 ? 0 : 0), P.steel); dot(buf, x + 2, y - 1 - tail, P.white); dot(buf, x + 10, y - 2, P.fog);
  const zed = (t % 3200) / 3200;
  if (zed < 0.8) { const zx = x + 1 + Math.round(zed * 5); const zy = y - 8 - Math.round(zed * 9); box(buf, zx, zy, 2, 1, P.white, 1 - zed); dot(buf, zx, zy + 1, P.white, 1 - zed); box(buf, zx - 1, zy + 2, 2, 1, P.white, 1 - zed); }
}

function bedrolls(buf) {
  box(buf, 15, 64, 15, 3, "#3f6f8f"); box(buf, 15, 64, 15, 1, "#6fa3c2"); box(buf, 15, 67, 15, 1, P.ink, 0.5);
  for (let x = 18; x < 30; x += 4) box(buf, x, 64, 1, 3, P.cream);
  box(buf, 12, 63, 5, 3, P.white); box(buf, 12, 65, 5, 1, P.fog);
  box(buf, 20, 62, 8, 3, P.pink); box(buf, 20, 62, 8, 1, P.rose);
  disc(buf, 5, 64, 3, P.wine); disc(buf, 5, 64, 2, P.pink); dot(buf, 5, 64, P.wine); dot(buf, 4, 63, P.rose);
  box(buf, 6, 61, 6, 7, P.pink); box(buf, 6, 61, 6, 1, P.rose); box(buf, 8, 61, 1, 7, P.cream); box(buf, 6, 67, 6, 1, P.wine);
  box(buf, 32, 66, 2, 3, P.brown); box(buf, 32, 68, 4, 1, P.brown); dot(buf, 32, 66, P.tan);
}

function mug(buf, t) {
  box(buf, 58, 70, 3, 3, P.cream); dot(buf, 61, 71, P.fog); box(buf, 58, 70, 3, 1, P.brown);
  const rise = (t / 180) % 7;
  dot(buf, 59 + Math.sin(rise) * 1, 68 - rise, P.white, 0.4 * (1 - rise / 7));
}

function basin(buf, x, y, w, t, seed) {
  box(buf, x - 2, y - 1, w + 4, 1, LIME[1]);
  for (let i = 0; i < w + 4; i += 3) dot(buf, x - 2 + i + Math.floor(noise(i, seed) * 2), y - 1, LIME[0]);
  box(buf, x, y, w, 1, WATER[2]);
  box(buf, x - 1, y + 1, w + 2, 2, WATER[1]);
  box(buf, x + 2, y + 2, w - 4, 1, WATER[0], 0.6);
  const run = tick(t, 240);
  for (let i = 0; i < 4; i += 1) {
    const sx = x + 1 + Math.floor(((noise(i, seed + 3) * w + run * (i % 2 ? 1 : 0.5)) % (w - 3)));
    box(buf, sx, y + 1 + (i % 2), 2 + (i % 2), 1, WATER[3], 0.8);
  }
  box(buf, x - 3, y + 3, w + 6, 1, LIME[0]);
  box(buf, x - 2, y + 4, w + 4, 1, LIME[1]);
  for (let i = 0; i < w + 4; i += 1) {
    const hang = Math.floor(noise(i, seed + 7) * 4.5);
    for (let j = 0; j < hang; j += 1) dot(buf, x - 2 + i, y + 5 + j, j === 0 ? LIME[1] : LIME[2], j === 0 ? 1 : 0.8);
    if (hang === 4 && i % 2) dot(buf, x - 2 + i, y + 4, LIME[0]);
  }
}

function cascade(buf, x, top, bottom, t, wide = 2) {
  const f = tick(t, 80);
  for (let y = top; y < bottom; y += 1) {
    for (let i = 0; i < wide; i += 1) {
      const beat = (y - f + i * 3 + 400) % 5;
      dot(buf, x + i, y, beat === 0 ? WATER[3] : beat < 3 ? WATER[2] : WATER[1]);
    }
  }
  const s = f % 3;
  dot(buf, x - 1 - s, bottom - 1, WATER[3], 0.9); dot(buf, x + wide + s, bottom - 1, WATER[3], 0.9);
  box(buf, x - 1, bottom, wide + 2, 1, WATER[3], 0.8);
  dot(buf, x + (s % 2), bottom - 2 - s, WATER[3], 0.6);
}

function spring(buf, t) {
  for (let j = 0; j < 12; j += 1) box(buf, 106 - j, 46 + j, 44 + j * 2, 1, O.rock[0], 0.35);
  basin(buf, 120, 34, 24, t, 3);
  basin(buf, 110, 47, 36, t, 9);
  cascade(buf, 124, 38, 47, t);
  cascade(buf, 138, 38, 47, t, 3);
  cascade(buf, 116, 51, 61, t, 3);
  cascade(buf, 131, 51, 61, t);
  cascade(buf, 142, 51, 61, t, 2);
  dot(buf, 133, 33, WATER[3], tick(t, 300) % 2 ? 0.9 : 0.4); dot(buf, 131, 32, WATER[2], 0.7);
}

function floorPool(buf, t) {
  const insets = [7, 3, 1, 0, 0, 0, 0, 1, 3, 7];
  insets.forEach((inset, j) => {
    const x0 = 98 + inset;
    const span = 53 - inset * 2;
    box(buf, x0 - 1, 60 + j, span + 2, 1, j < 5 ? LIME[1] : LIME[2]);
    box(buf, x0, 60 + j, span, 1, j < 1 ? WATER[2] : j < 6 ? WATER[1] : WATER[0]);
    if (j > 0 && j < 9) for (let i = (j * 5) % 7; i < span; i += 7) dot(buf, x0 + i, 60 + j, j < 5 ? WATER[2] : WATER[1], 0.7);
    if (j === 0) box(buf, x0, 59, span, 1, LIME[0]);
    if (j === insets.length - 1) box(buf, x0 - 2, 70, span + 4, 1, LIME[2]);
    dot(buf, x0 - 2, 60 + j, LIME[0]); dot(buf, x0 + span + 1, 60 + j, LIME[2]);
  });
  box(buf, 108, 65, 34, 2, WATER[0], 0.4);
  for (let i = 0; i < 3; i += 1) {
    const span = 2600 + i * 500;
    const life = ((t + i * 900) % span) / span;
    const cx = [110, 126, 141][i] + Math.round(noise(tick(t + i * 900, span), i) * 6);
    const cy = 64 + i;
    const r = Math.round(1 + life * 8);
    box(buf, cx - r, cy, 2, 1, WATER[3], 0.9 * (1 - life)); box(buf, cx + r - 1, cy, 2, 1, WATER[3], 0.9 * (1 - life));
    if (r > 2) { box(buf, cx - r + 2, cy - 1, r * 2 - 4, 1, WATER[2], 0.7 * (1 - life)); box(buf, cx - r + 2, cy + 1, r * 2 - 4, 1, WATER[3], 0.5 * (1 - life)); }
  }
  const run = tick(t, 300);
  for (let i = 0; i < 6; i += 1) box(buf, 104 + ((i * 9 + run * (1 + (i % 2))) % 40), 62 + ((i * 3) % 6), 3, 1, WATER[3], 0.5);
  for (const [x, y] of [[99, 63], [151, 66], [103, 69], [148, 61], [114, 70], [128, 71], [140, 70], [151, 63]]) { disc(buf, x, y, 1, LIME[1]); dot(buf, x, y - 1, LIME[0]); }
  glow(buf, 124, 64, 26, WATER[1], 0.3);
  glow(buf, 128, 44, 22, WATER[2], 0.14);
}

function steam(buf, t, left, wide, from, count, seed, tall = 24) {
  for (let i = 0; i < count; i += 1) {
    const span = 3400 + noise(i, seed) * 2600;
    const clock = t + noise(i, seed + 1) * span;
    const life = (clock % span) / span;
    const lap = tick(clock, span);
    const x = left + noise(i + lap * 13, seed + 2) * wide + Math.sin(life * 6 + i) * 2.5;
    const y = from - life * tall;
    const fade = Math.sin(life * Math.PI) * 0.42;
    disc(buf, Math.round(x), Math.round(y), 1 + Math.round(life * 1.8), WATER[3], fade * (y < 30 ? 0.5 : 1));
    dot(buf, Math.round(x) + 1, Math.round(y) - 2, P.white, fade);
  }
}

function towels(buf, t) {
  const rope = (x) => 23 + Math.round(3 * 4 * ((x - 104) / 46) * (1 - (x - 104) / 46) * 0.8);
  for (let x = 104; x <= 150; x += 1) dot(buf, x, rope(x), P.sand);
  dot(buf, 104, 22, P.iron); dot(buf, 150, 22, P.iron);
  [[109, 6, 9, P.pink, P.rose], [120, 5, 7, P.mint, P.white], [129, 7, 10, P.gold, P.cream], [141, 5, 8, P.lilac, P.white]].forEach(([x, w, h, main, band], index) => {
    const top = rope(x + 2);
    for (let j = 0; j < h; j += 1) {
      const drift = Math.round(Math.sin(t / 760 + index * 1.4) * (j / h) * 1.6);
      box(buf, x + drift, top + j, w, 1, j % 4 === 1 ? band : main);
      dot(buf, x + drift + w - 1, top + j, P.ink, 0.25);
      if (j === h - 1) for (let i = 0; i < w; i += 2) dot(buf, x + drift + i, top + j + 1, band);
    }
    dot(buf, x + 1, top - 1, P.wood); dot(buf, x + w - 2, top - 1, P.wood);
  });
}

function shroom(buf, x, y, size, t, seed) {
  const pulse = 0.5 + 0.5 * Math.sin(t / 900 + seed * 1.9);
  box(buf, x, y - size, 1, size, P.cream);
  const half = size > 3 ? 2 : 1;
  box(buf, x - half, y - size - 1, half * 2 + 1, 1, "#3fb3a6");
  box(buf, x - half + 1, y - size - 2, half * 2 - 1, 1, P.mint);
  if (half > 1) dot(buf, x, y - size - 3, P.mint);
  dot(buf, x - half + 1, y - size - 2, "#d8fff4", 0.5 + pulse * 0.5);
  dot(buf, x + half, y - size - 1, P.pink, 0.8);
  glow(buf, x, y - size - 1, 6, P.mint, 0.14 + pulse * 0.22);
}

function mushrooms(buf, t) {
  for (const [x, y, size, seed] of [[3, 59, 4, 1], [7, 60, 2, 2], [0, 60, 2, 3], [91, 59, 3, 4], [95, 60, 2, 5], [156, 60, 4, 6], [152, 61, 2, 7], [159, 61, 2, 8], [35, 49, 2, 9], [84, 43, 2, 10], [87, 43, 3, 11]]) shroom(buf, x, y, size, t, seed);
  box(buf, 82, 43, 8, 1, O.rock[2]); box(buf, 83, 44, 6, 1, O.rock[0]);
  box(buf, 33, 49, 5, 1, O.rock[2]);
}

function doorway(buf) {
  for (let y = 30; y < 60; y += 1) {
    const inset = y < 34 ? 34 - y : 0;
    box(buf, 154 + inset, y, 6 - inset, 1, "#140f1d");
  }
  box(buf, 152, 28, 2, 32, P.wood); box(buf, 152, 28, 1, 32, P.tan);
  box(buf, 150, 26, 10, 3, P.wood); box(buf, 150, 26, 10, 1, P.tan);
}

function boulder(buf, cx, feetY, t) {
  const [dark, mid, light] = BOULDER;
  const top = feetY - 24;
  const half = (j) => Math.round(5 + 4 * Math.sin((j / 25) * Math.PI) + noise(j, cx) * 2);
  for (let j = -1; j < 26; j += 1) {
    const wide = half(Math.min(24, Math.max(0, j))) + 1;
    box(buf, cx - wide, top + j, wide * 2 + 1, 1, P.ink);
  }
  for (let j = 0; j < 25; j += 1) {
    const wide = half(j);
    box(buf, cx - wide, top + j, wide * 2 + 1, 1, mid);
    box(buf, cx - wide, top + j, 2, 1, light);
    box(buf, cx + wide - 1, top + j, 2, 1, dark);
    if (j < 2) box(buf, cx - wide + 1, top + j, wide * 2 - 1, 1, light);
    if (j > 21) box(buf, cx - wide, top + j, wide * 2 + 1, 1, dark, 0.5);
  }
  const wave = t / 700;
  [[-6, 3, 7, 5], [1, 2, 6, 4], [-3, 9, 8, 6], [3, 15, 5, 5], [-7, 16, 6, 5]].forEach(([dx, dy, w, h], index) => {
    for (let j = 0; j < h; j += 1) {
      const cut = (j === 0 || j === h - 1 ? 2 : 0) + (j === 1 || j === h - 2 ? 1 : 0);
      const cutEnd = j === 0 || j === h - 1 ? 1 : 0;
      const x0 = cx + dx + cut - (cut > 1 ? 1 : 0);
      const span = w - cut - cutEnd;
      box(buf, x0 - 1, top + dy + j, span + 2, 1, dark);
      for (let i = 0; i < span; i += 1) {
        dot(buf, x0 + i, top + dy + j, MILK);
        sheen(buf, x0 + i, top + dy + j, (i + j * 1.5) * 0.22 - wave + index * 0.8 + cx, 0.8);
      }
      if (j === 1) { dot(buf, x0, top + dy + j, P.white); dot(buf, x0 + 1, top + dy + j, P.white, 0.7); }
    }
  });
  box(buf, cx - 9, feetY, 19, 1, dark, 0.7);
  const spark = tick(t + cx * 53, 160) % 11;
  if (spark < 5) {
    const sx = cx - 5 + Math.floor(noise(spark, cx) * 11);
    const sy = top + 4 + Math.floor(noise(spark, cx + 1) * 16);
    dot(buf, sx, sy, P.white); dot(buf, sx - 1, sy, P.white, 0.6); dot(buf, sx + 1, sy, P.white, 0.6); dot(buf, sx, sy - 1, P.white, 0.6); dot(buf, sx, sy + 1, P.white, 0.6);
  }
  for (let i = 0; i < 4; i += 1) for (const dir of [-1, 1]) {
    const px = cx + dir * (10 + i * 2) + Math.floor(noise(i, cx + dir) * 2);
    box(buf, px, feetY - 1 - (i % 2), 2, 1 + (i % 2), i % 2 ? MILK : mid);
    if (i % 2) sheen(buf, px + 1, feetY - 1, wave + i + dir, 0.9); else dot(buf, px, feetY - 1, light);
  }
  glow(buf, cx, top + 12, 14, SHEEN[tick(t + cx * 40, 1400) % 3], 0.14);
}

function corner(buf, left, seed, tall) {
  for (let i = 0; i < 22; i += 1) {
    const x = left ? i : W - 1 - i;
    const h = Math.round(tall * (1 - i / 22) ** 1.3 + noise(i, seed) * 2);
    if (h <= 0) continue;
    box(buf, x, H - h, 1, h, "#15101f");
    dot(buf, x, H - h, "#584868");
  }
}

export default {
  name: "opal",
  title: "Opal hot spring",
  mineral: "Opal",
  door: { side: "right", y: 77 },
  stations: [
    { x: 16, y: 76, pose: "mine" },
    { x: 60, y: 76, pose: "mine", flip: true },
    { x: 80, y: 76, pose: "mine" },
    { x: 124, y: 76, pose: "mine", flip: true },
    { x: 144, y: 77, pose: "act" },
  ],
  back(buf, t) {
    cavern(buf, O, { seed: 5, ceiling: 8, glint: false });
    opalWall(buf, t);
    for (const [x, top, length] of [[2, 8, 9], [42, 8, 10], [24, 9, 5], [76, 9, 5], [98, 8, 7], [134, 8, 4], [157, 8, 6]]) stalactite(buf, x, top, length, O);
    doorway(buf);
    hammock(buf, t);
    lanternRope(buf, t);
    rack(buf, t);
    towels(buf, t);
    spring(buf, t);
    ground(buf, O, { seed: 5 });
    floorPool(buf, t);
    mushrooms(buf, t);
    bedrolls(buf);
    guitar(buf, t);
    campfire(buf, t);
    cat(buf, t);
    mug(buf, t);
    props(buf, t);
    boulder(buf, 38, 76, t);
    boulder(buf, 102, 76, t);
    steam(buf, t, 104, 42, 60, 9, 1, 26);
    steam(buf, t, 112, 32, 46, 5, 2, 16);
    steam(buf, t, 121, 22, 33, 4, 3, 14);
    dust(buf, t, P.gold, 7, 8);
    box(buf, 0, 0, 4, H, P.ink, 0.25);
    box(buf, W - 4, 0, 4, H, P.ink, 0.25);
  },
  front(buf, t) {
    corner(buf, true, 3, 8);
    corner(buf, false, 5, 8);
    stalagmite(buf, 2, H, 9, { rock: ["#15101f", "#15101f", "#584868"] }, 4);
    shroom(buf, 10, H - 3, 3, t, 21);
    shroom(buf, 14, H - 1, 2, t, 22);
    shroom(buf, 150, H - 2, 3, t, 23);
    shroom(buf, 146, H - 1, 2, t, 24);
    dust(buf, t, P.rose, 4, 14);
  },
};
