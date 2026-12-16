import { H, P, W, box, disc, dot, glow, line, noise, stamp, text, tick } from "../core.mjs";
import { FLOOR, MINERALS, cavern, ground, rails, stalactite, stalagmite } from "../cavekit.mjs";

const O = { ...MINERALS.obsidian, rock: ["#170d12", "#2a1519", "#40201f"], gem: ["#0a0608", "#3b2d52", "#ef7d57"] };
const GLASS = ["#0c0710", "#2c2140", "#5b4a7a", "#a797c9"];
const STONE = ["#22131a", "#4a2a2d", "#6e3f3c", "#9a5d4c"];
const LAVA = ["#5a1610", "#b8321a", "#e8601e", P.gold, P.cream];
const CRACKS = [
  [[20, 11], [24, 17], [22, 22], [27, 28], [25, 33]],
  [[114, 9], [118, 15], [116, 19], [122, 26], [120, 32], [125, 37]],
  [[137, 12], [134, 18], [139, 23], [136, 30]],
  [[40, 30], [43, 35], [41, 40], [45, 44]],
  [[155, 10], [152, 16], [153, 22], [151, 26]],
  [[6, 16], [9, 21], [7, 26]],
];
const heapTop = (x) => Math.round(17 + 36 * Math.min(1, Math.max(0, (86 - x) / 34)) ** 1.15 + (x > 104 ? (x - 104) * 1.5 : 0));
const HEAP = [];
for (let gx = 53; gx < 110; gx += 5) for (let gy = heapTop(gx) + 2; gy < 62; gy += 5) {
  const id = gx * 7 + gy;
  HEAP.push([gx + Math.round(noise(id, 11) * 3), gy + Math.round(noise(id, 12) * 3), 2 + Math.floor(noise(id, 13) * 3.4), id]);
}
for (const [x, y, r] of [[91, 25, 6], [101, 36, 5], [77, 44, 5], [97, 51, 6], [65, 55, 5], [84, 34, 4]]) HEAP.push([x, y, r, x + y]);
HEAP.sort((a, b) => a[1] - b[1]);
const RUBBLE = [];
for (let i = 0; i < 16; i += 1) RUBBLE.push([46 + Math.round(noise(i, 61) * 66), 63 + Math.round(noise(i, 62) * 9), noise(i, 63) > 0.7 ? 2 : 1, i]);

function rock(buf, x, y, r, seed) {
  const outer = r + 1;
  for (let j = -outer; j <= outer; j += 1) for (let i = -outer; i <= outer; i += 1) {
    const far = i * i + j * j;
    if (far > outer * outer + outer * 0.6) continue;
    if (far > r * r + r * 0.6) dot(buf, x + i, y + j, "#0a0608");
    else if (i + j < -r * 0.7) dot(buf, x + i, y + j, STONE[2]);
    else if (i + j > r * 0.9) dot(buf, x + i, y + j, STONE[0]);
    else dot(buf, x + i, y + j, STONE[1]);
  }
  dot(buf, x - Math.ceil(r / 2), y - Math.ceil(r / 2), STONE[3]);
  if (r > 3) line(buf, x - 1, y - 1, x + 1 + Math.round(noise(seed, 3) * 2), y + r - 1, STONE[0]);
  if (x > 76 && noise(seed, 5) > 0.35) { dot(buf, x + r, y + 1, P.orange, 0.6); dot(buf, x + r - 1, y + 2, P.orange, 0.45); if (r > 2) dot(buf, x + r, y, "#8c3f1e"); }
}

function plank(buf, x0, y0, x1, y1, thick = 4) {
  for (let n = 0; n < thick; n += 1) line(buf, x0, y0 + n, x1, y1 + n, n === 0 ? P.tan : n === thick - 1 ? P.brown : P.wood);
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 4; i < steps; i += 7) dot(buf, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps + 1, P.brown);
}

function splinters(buf, x, y, dir, seed) {
  for (let i = 0; i < 5; i += 1) {
    const reach = 2 + Math.floor(noise(i, seed) * 4);
    line(buf, x, y + i - 1, x + dir * reach, y + i - 2 + Math.round(noise(i, seed + 1) * 3), i % 2 ? P.sand : P.tan);
  }
  dot(buf, x + dir * 5, y - 2, P.cream);
}

function tunnel(buf, t) {
  for (let y = 13; y < 60; y += 1) {
    const half = y < 25 ? Math.round(30 - (25 - y) ** 1.6 * 0.5) : 30 + Math.round(noise(y, 3) * 1.5);
    box(buf, 80 - half, y, half * 2, 1, "#07040a");
    dot(buf, 80 - half - 1, y, O.rock[2]); dot(buf, 80 + half, y, O.rock[0]);
    dot(buf, 80 + half - 1, y, "#8c3f1e", 0.5);
  }
  for (let x = 51; x < 110; x += 1) { const top = heapTop(x); box(buf, x, top, 1, 61 - top, STONE[0]); }
  plank(buf, 110, 17, 86, 30, 4);
  const back = HEAP.filter((one) => one[1] < 34);
  const fore = HEAP.filter((one) => one[1] >= 34);
  for (const [x, y, r, seed] of back) rock(buf, x, y, r, seed);
  splinters(buf, 86, 31, -1, 9);
  box(buf, 50, 36, 4, 25, P.wood); box(buf, 50, 36, 1, 25, P.tan); box(buf, 53, 36, 1, 25, P.brown);
  for (let i = 0; i < 4; i += 1) box(buf, 50 + i, 36 - [3, 1, 4, 2][i], 1, [3, 1, 4, 2][i], i % 2 ? P.sand : P.tan);
  for (let y = 41; y < 60; y += 8) box(buf, 51, y, 2, 1, P.brown);
  plank(buf, 46, 15, 70, 31, 4);
  splinters(buf, 71, 32, 1, 4);
  box(buf, 45, 13, 4, 6, P.wood); dot(buf, 46, 15, P.steel); dot(buf, 109, 18, P.steel);
  line(buf, 57, 22, 55, 36, P.brown); line(buf, 58, 22, 56, 36, P.wood);
  for (const [x, y, r, seed] of fore) rock(buf, x, y, r, seed);
  plank(buf, 62, 52, 80, 45, 3);
  splinters(buf, 81, 46, 1, 14); splinters(buf, 61, 53, -1, 15);
  for (const [x, rate] of [[60, 23], [67, 31], [76, 19], [82, 41]]) {
    for (let i = 0; i < 6; i += 1) {
      const fall = (t / rate + i * 7 + x) % 34;
      dot(buf, x + Math.round(Math.sin(fall / 5 + i) * 1), 15 + fall, i % 2 ? P.sand : "#b08a70", 0.8 * (1 - fall / 40));
    }
    dot(buf, x, 14, "#b08a70", 0.7);
  }
  for (let i = 0; i < 4; i += 1) {
    const life = (t / 900 + i * 0.25) % 1;
    disc(buf, 62 + i * 13, 57 - Math.round(life * 6), 2 + Math.round(life * 3), "#6b4a44", 0.16 * (1 - life));
  }
}

function pebbles(buf, t) {
  for (let i = 0; i < 6; i += 1) {
    const span = 1700 + i * 330;
    const turn = tick(t + i * 500, span);
    const life = ((t + i * 500) % span) / span;
    const x = 30 + Math.floor(noise(turn, i + 20) * 90);
    const land = 60 + Math.floor(noise(turn, i + 21) * 10);
    const start = 10;
    if (life < 0.55) {
      const k = life / 0.55;
      const y = start + (land - start) * k * k;
      box(buf, x, y, 2, 2, STONE[2]); dot(buf, x, y, STONE[3]); dot(buf, x, y - 2, STONE[2], 0.4);
    } else if (life < 0.8) {
      const k = (life - 0.55) / 0.25;
      const y = land - Math.sin(k * Math.PI) * 4;
      box(buf, x + Math.round(k * 4), y, 2, 2, STONE[2]); dot(buf, x + Math.round(k * 4), y, STONE[3]);
      if (k < 0.4) { dot(buf, x - 2, land + 1, "#8a6a58", 0.6); dot(buf, x + 3, land, "#8a6a58", 0.6); dot(buf, x, land - 1, P.sand, 0.4); }
    } else box(buf, x + 4, land, 2, 2, STONE[1], 1 - (life - 0.8) * 5);
  }
}

function cracks(buf, t) {
  CRACKS.forEach((points, index) => {
    const pulse = 0.5 + 0.5 * Math.sin(t / 520 + index * 1.7);
    for (let n = 0; n < points.length - 1; n += 1) {
      const [x0, y0] = points[n];
      const [x1, y1] = points[n + 1];
      line(buf, x0 - 1, y0, x1 - 1, y1, "#12080a");
      line(buf, x0, y0, x1, y1, "#8a1c1c");
      line(buf, x0, y0, x1, y1, P.red, 0.3 + pulse * 0.7);
      if (pulse > 0.7) dot(buf, x1, y1, P.coral, (pulse - 0.7) * 3);
    }
    const [mx, my] = points[Math.floor(points.length / 2)];
    glow(buf, mx, my, 7, P.red, 0.14 + pulse * 0.3);
    const [bx, by] = points[1];
    line(buf, bx, by, bx + (index % 2 ? 4 : -4), by + 3, "#8a1c1c");
    line(buf, bx, by, bx + (index % 2 ? 4 : -4), by + 3, P.red, pulse * 0.8);
  });
}

function shard(buf, x, baseY, tall, lean, t, warm = 0.8) {
  const wide = Math.max(2, Math.round(tall / 3.2));
  for (let j = 0; j < tall; j += 1) {
    const cx = x + Math.round((lean * (tall - j)) / tall);
    const half = Math.max(0, Math.min(Math.floor(wide / 2), Math.floor(j / 1.6)));
    box(buf, cx - half - 1, baseY - tall + j, half * 2 + 3, 1, "#050307");
    box(buf, cx - half, baseY - tall + j, half * 2 + 1, 1, GLASS[0]);
    dot(buf, cx - half, baseY - tall + j, j % 5 === 2 ? GLASS[3] : GLASS[2]);
    if (half > 1) dot(buf, cx - half + 1, baseY - tall + j, GLASS[1]);
    if (half > 0) dot(buf, cx + half, baseY - tall + j, j > tall * 0.3 ? P.orange : "#8c3f1e", warm);
    if (half > 1 && j > tall * 0.6) dot(buf, cx + half - 1, baseY - tall + j, "#8c3f1e", warm * 0.7);
  }
  const blink = tick(t + x * 91, 190) % 16;
  if (blink < 2) { dot(buf, x + lean, baseY - tall + 2, P.white); dot(buf, x + lean - 1, baseY - tall + 3, P.peach, 0.7); dot(buf, x + lean, baseY - tall + 1, P.peach, 0.6); }
}

function lavafall(buf, t) {
  const f = tick(t, 70);
  box(buf, 147, 24, 8, 4, "#07040a");
  for (let y = 26; y < 61; y += 1) {
    const wob = Math.round(Math.sin(y / 5 + 1) * 1);
    box(buf, 148 + wob, y, 6, 1, LAVA[1]);
    box(buf, 149 + wob, y, 4, 1, LAVA[2]);
    const streak = (y - f * 2 + 400) % 9;
    if (streak < 4) box(buf, 150 + wob, y, 2, 1, LAVA[3]);
    if (streak === 1) dot(buf, 150 + wob + (y % 2), y, LAVA[4]);
    if ((y - f + 300) % 13 === 0) dot(buf, 149 + wob, y, LAVA[3]);
  }
  dot(buf, 146, 26, P.red); dot(buf, 155, 27, P.red); dot(buf, 147, 28, "#8a1c1c");
  for (let i = 0; i < 5; i += 1) {
    const life = (t / 70 + i * 3) % 9;
    const dir = i % 2 ? 1 : -1;
    dot(buf, 151 + dir * (2 + life), 60 - Math.round(Math.sin((life / 9) * Math.PI) * 5), life < 5 ? LAVA[4] : LAVA[3], 1 - life / 10);
  }
  for (let y = 31; y < 60; y += 1) {
    const x = 136 + Math.round(Math.sin(y / 4) * 0.7);
    dot(buf, x, y, LAVA[2]); dot(buf, x + 1, y, (y - f + 300) % 6 < 2 ? LAVA[4] : LAVA[3]);
    dot(buf, x - 1, y, LAVA[0], 0.7);
  }
  glow(buf, 137, 46, 9, P.orange, 0.25);
  glow(buf, 151, 42, 15, P.orange, 0.3);
  glow(buf, 151, 60, 12, P.gold, 0.3);
}

function lavaTop(x) {
  return 60 + Math.round(Math.sin(x / 6) * 1.2);
}

function lavaDeep(x) {
  if (x < 104) return Math.max(0, x - 98);
  if (x < 128) return 5 + Math.round(Math.sin(x / 5) * 0.6);
  return Math.round(5 + Math.min(6, (x - 128) / 2.5) + Math.sin(x / 7 + 2) * 0.8);
}

function river(buf, t) {
  for (let y = 38; y < 60; y += 1) box(buf, 104, y, 56, 1, P.orange, ((y - 38) / 22) ** 2 * 0.16);
  const flow = t / 75;
  for (let x = 99; x < W; x += 1) {
    const top = lavaTop(x);
    const deep = lavaDeep(x);
    box(buf, x, top - 1, 1, deep + 3, "#12080a");
    for (let j = 0; j < deep; j += 1) {
      const lane = noise(Math.floor((x + flow * (1 + j * 0.15)) / 4), j);
      let color = LAVA[2];
      if (j === 0) color = LAVA[1];
      else if (lane > 0.72) color = LAVA[4];
      else if (lane > 0.45) color = LAVA[3];
      else if (lane < 0.12) color = LAVA[1];
      dot(buf, x, top + j, color);
    }
    dot(buf, x, top + deep, LAVA[0]);
    if (noise(Math.floor((x + flow * 0.6) / 3), 77) > 0.86) { dot(buf, x, top + Math.floor(deep / 2), "#3a1210"); dot(buf, x, top + Math.floor(deep / 2) + 1, LAVA[0]); }
    dot(buf, x, top - 2, STONE[2], noise(x, 4) > 0.5 ? 0.9 : 0.3);
    dot(buf, x, top + deep + 2, P.orange, 0.3);
  }
  for (let i = 0; i < 6; i += 1) {
    const span = 1500 + i * 370;
    const turn = tick(t + i * 300, span);
    const life = ((t + i * 300) % span) / span;
    const x = (i < 2 ? 102 : 132) + Math.floor(noise(turn, i + 50) * (i < 2 ? 9 : 26));
    const y = lavaTop(x) + 1 + Math.floor(noise(turn, i + 51) * Math.max(1, lavaDeep(x) - 2));
    if (life < 0.35) dot(buf, x, y, LAVA[4]);
    else if (life < 0.6) { box(buf, x - 1, y - 1, 3, 2, LAVA[3]); dot(buf, x, y - 1, LAVA[4]); }
    else if (life < 0.78) { box(buf, x - 1, y - 2, 3, 1, LAVA[4]); dot(buf, x - 2, y - 1, LAVA[3]); dot(buf, x + 2, y - 1, LAVA[3]); box(buf, x - 1, y, 3, 1, LAVA[1]); dot(buf, x, y - 1, LAVA[0]); }
    else if (life < 0.92) { const k = Math.round((life - 0.78) * 30); dot(buf, x - 2 - k / 2, y - 2 - k, LAVA[4]); dot(buf, x + 2 + k / 2, y - 2 - k, LAVA[3]); dot(buf, x, y - 3 - k, LAVA[4]); }
  }
  glow(buf, 140, 63, 28, P.orange, 0.36);
  glow(buf, 106, 62, 12, P.orange, 0.3);
  glow(buf, 146, 64, 16, P.gold, 0.22);
}

function embers(buf, t, count, seed, left = 104, wide = 54) {
  for (let i = 0; i < count; i += 1) {
    const speed = 38 + noise(i, seed) * 40;
    const rise = (t / speed + noise(i, seed + 1) * 50) % 50;
    const lap = tick(t / speed + noise(i, seed + 1) * 50, 50);
    const x = left + noise(i + lap * 17, seed + 2) * wide + Math.sin(rise / 6 + i) * 2.5;
    const color = rise < 14 ? LAVA[4] : rise < 30 ? P.orange : P.red;
    dot(buf, x, 60 - rise, color, 1 - rise / 55);
    if (rise < 10) dot(buf, x, 61 - rise, P.orange, 0.4);
  }
}

function smoke(buf, t) {
  for (let i = 0; i < 9; i += 1) {
    const life = (t / (5200 + i * 500) + i * 0.137) % 1;
    const home = i < 5 ? 66 + i * 8 : 124 + (i - 5) * 9;
    const from = i < 5 ? 26 : 50;
    const x = home + Math.sin(life * 5 + i) * 4 + life * (i < 5 ? 6 : -10);
    const y = from - life * (from - 4);
    disc(buf, Math.round(x), Math.round(y), 2 + Math.round(life * 4), i % 2 ? "#4a3a40" : "#2a2026", 0.2 * (1 - life) + 0.04);
  }
}

function tippedCart(buf, t) {
  const cx = 93;
  const cy = 56;
  const a = 2.0;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const at = (px, py) => [cx + px * cos - py * sin, cy + px * sin + py * cos];
  for (let j = -4.5; j <= 4.5; j += 0.5) for (let i = -9; i <= 9; i += 0.5) {
    const [x, y] = at(i, j);
    let color = "#4d5f78";
    if (j < -3) color = P.steel;
    else if (j > 3.5) color = P.iron;
    else if (Math.abs(i) > 8) color = P.iron;
    else if (Math.abs(Math.abs(i) - 4) < 0.6) color = P.iron;
    dot(buf, x, y, color);
  }
  for (let i = -9; i <= 9; i += 0.5) { const [x, y] = at(i, -4.5); dot(buf, x, y, P.fog); }
  for (let i = -7; i <= 7; i += 0.5) { const [x, y] = at(i, -5.5); dot(buf, x, y, "#07040a", 0.7); }
  [[-5, 7], [5, 7]].forEach(([wx, wy], index) => {
    const [x, y] = at(wx, wy);
    disc(buf, Math.round(x), Math.round(y), 3, "#050307");
    disc(buf, Math.round(x), Math.round(y), 2, P.slate);
    disc(buf, Math.round(x), Math.round(y), 1, P.ink);
    const turn = index === 0 ? tick(t, 170) % 4 : 0;
    const [sx, sy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][turn];
    dot(buf, Math.round(x) + sx, Math.round(y) + sy, P.steel);
    dot(buf, Math.round(x), Math.round(y), P.iron);
  });
  box(buf, 86, 66, 12, 1, P.ink, 0.5);
  const spill = [[98, 66, 3], [102, 68, 2], [100, 70, 3], [105, 67, 2], [95, 69, 2], [108, 70, 2], [104, 71, 3], [110, 68, 2]];
  spill.forEach(([x, y, size], index) => {
    box(buf, x - 1, y - 1, size + 2, size + 1, "#050307");
    box(buf, x, y, size, size - 1, GLASS[0]);
    dot(buf, x, y, GLASS[index % 2 ? 3 : 2]); dot(buf, x + size - 1, y + size - 2, P.orange, 0.8);
  });
  if (tick(t, 230) % 9 < 2) dot(buf, 99 + (tick(t, 230) % 5) * 2, 66 + (tick(t, 920) % 4), P.white);
}

function brokenRails(buf) {
  rails(buf, FLOOR + 6, 0, 76);
  line(buf, 76, 64, 83, 60, P.steel); line(buf, 76, 65, 83, 61, P.iron);
  line(buf, 83, 60, 86, 56, P.steel);
  box(buf, 70, 67, 5, 2, P.brown); line(buf, 68, 69, 74, 66, P.wood);
  dot(buf, 78, 66, P.steel); dot(buf, 80, 67, P.iron);
}

function doorway(buf) {
  for (let y = 31; y < 62; y += 1) {
    const inset = y < 35 ? 35 - y : 0;
    box(buf, 0, y, 9 - inset, 1, "#07040a");
  }
  box(buf, 9, 29, 3, 33, P.wood); box(buf, 9, 29, 1, 33, P.tan); box(buf, 11, 29, 1, 33, P.brown);
  box(buf, 0, 27, 14, 3, P.wood); box(buf, 0, 27, 14, 1, P.tan); box(buf, 0, 29, 14, 1, P.brown);
  dot(buf, 10, 28, P.steel);
  line(buf, 4, 30, 9, 35, P.brown);
}

function dangerSign(buf, t) {
  box(buf, 22, 40, 2, 21, P.brown); dot(buf, 22, 44, P.wood); dot(buf, 22, 52, P.wood);
  box(buf, 13, 24, 21, 17, P.ink);
  box(buf, 14, 25, 19, 15, P.amber);
  box(buf, 14, 25, 19, 1, P.gold);
  for (let i = 0; i < 19; i += 1) if (Math.floor((i + 1) / 3) % 2 === 0) box(buf, 14 + i, 37, 1, 3, P.ink);
  stamp(buf, 16, 27, [".kkkkk.", "kwwwwwk", "kwkwkwk", "kwwwwwk", ".kwkwk.", ".kwwwk.", "..kkk.."], { k: P.ink, w: P.white });
  dot(buf, 19, 30, P.ink);
  box(buf, 26, 27, 4, 7, P.ink);
  text(buf, 26, 28, "!", P.red);
  dot(buf, 27, 28, P.red); dot(buf, 28, 29, P.red);
  dot(buf, 15, 26, P.steel); dot(buf, 31, 26, P.steel);
  const on = tick(t, 420) % 2 === 0;
  box(buf, 22, 21, 3, 3, on ? P.red : "#5a1218"); dot(buf, 23, 21, on ? P.rose : P.wine);
  if (on) glow(buf, 23, 22, 8, P.red, 0.5);
}

function warningLantern(buf, t) {
  const angle = Math.sin(t / 620) * 0.55;
  const hx = 37;
  const hy = 9;
  const lx = Math.round(hx + Math.sin(angle) * 13);
  const ly = Math.round(hy + Math.cos(angle) * 13);
  box(buf, hx - 1, hy - 2, 3, 2, P.iron);
  line(buf, hx, hy, lx, ly, P.steel);
  for (let i = 1; i < 13; i += 2) dot(buf, hx + Math.sin(angle) * i, hy + Math.cos(angle) * i, P.iron);
  const beat = (Math.sin(t / 210) + 1) / 2;
  box(buf, lx - 3, ly, 7, 1, P.iron); box(buf, lx - 1, ly - 1, 3, 1, P.steel);
  box(buf, lx - 2, ly + 1, 5, 6, "#7a1530");
  box(buf, lx - 1, ly + 2, 3, 4, beat > 0.5 ? P.red : "#a02034");
  if (beat > 0.6) { box(buf, lx - 1, ly + 3, 3, 2, P.coral); dot(buf, lx, ly + 4, P.cream); }
  dot(buf, lx - 2, ly + 1, P.iron); dot(buf, lx + 2, ly + 1, P.iron); dot(buf, lx - 2, ly + 6, P.iron); dot(buf, lx + 2, ly + 6, P.iron);
  box(buf, lx - 3, ly + 7, 7, 1, P.iron);
  glow(buf, lx, ly + 4, 16, P.red, 0.22 + beat * 0.24);
  glow(buf, lx, ly + 4, 7, P.coral, 0.2 + beat * 0.3);
}

function boulder(buf, cx, feetY, t) {
  const top = feetY - 24;
  const half = (j) => Math.round(5 + 4 * Math.sin((j / 25) * Math.PI) + noise(j, cx) * 2);
  for (let j = -1; j < 26; j += 1) {
    const wide = half(Math.min(24, Math.max(0, j))) + 1;
    box(buf, cx - wide, top + j, wide * 2 + 1, 1, "#050307");
  }
  for (let j = 0; j < 25; j += 1) {
    const wide = half(j);
    box(buf, cx - wide, top + j, wide * 2 + 1, 1, STONE[1]);
    box(buf, cx - wide, top + j, 2, 1, STONE[3]);
    box(buf, cx + wide - 1, top + j, 2, 1, STONE[0]);
    if (j < 2) box(buf, cx - wide + 1, top + j, wide * 2 - 1, 1, STONE[2]);
    if (j > 21) box(buf, cx - wide, top + j, wide * 2 + 1, 1, STONE[0], 0.6);
  }
  const shimmer = tick(t, 240);
  for (let j = 1; j < 21; j += 1) {
    const wide = half(j) - (j < 3 ? 2 : 1);
    const jag = Math.round(noise(j, cx + 3) * 1.4);
    const x0 = cx - wide + jag;
    const span = wide * 2 + 1 - jag - Math.round(noise(j, cx + 4) * 1.4);
    box(buf, x0, top + j, span, 1, GLASS[0]);
    for (let i = 0; i < span; i += 1) {
      const band = (i - j * 0.8 + 40) % 11;
      if (band < 2.2 && i < span * 0.7) dot(buf, x0 + i, top + j, band < 1 ? GLASS[2] : GLASS[1]);
    }
    dot(buf, x0, top + j, j % 4 === 1 ? GLASS[3] : GLASS[2]);
    dot(buf, x0 + span - 1, top + j, P.orange);
    if (j > 6) dot(buf, x0 + span - 2, top + j, "#8c3f1e");
    if (j === 1) box(buf, x0, top + j, span, 1, GLASS[2]);
  }
  for (const [dx, dy, len] of [[1, 8, 4], [-2, 13, 5], [2, 17, 4], [-5, 18, 3]]) {
    const lit = noise(shimmer, dx + dy + cx) > 0.35;
    box(buf, cx + dx, top + dy, len, 1, lit ? P.orange : "#8c3f1e");
    if (lit) dot(buf, cx + dx + 1, top + dy, P.gold);
  }
  line(buf, cx - 4, top + 3, cx - 1, top + 9, GLASS[3]);
  line(buf, cx + 3, top + 2, cx + 5, top + 6, GLASS[2]);
  const blink = tick(t + cx * 61, 170) % 12;
  if (blink < 3) { const bx = cx - 4 + blink * 3; const by = top + 4 + blink * 4; dot(buf, bx, by, P.white); dot(buf, bx + 1, by, P.peach, 0.7); dot(buf, bx, by + 1, P.peach, 0.7); dot(buf, bx - 1, by, P.peach, 0.7); dot(buf, bx, by - 1, P.peach, 0.7); }
  box(buf, cx - 9, feetY, 19, 1, "#050307", 0.7);
  for (let i = 0; i < 4; i += 1) for (const dir of [-1, 1]) {
    const px = cx + dir * (10 + i * 2) + Math.floor(noise(i, cx + dir) * 2);
    box(buf, px, feetY - 1 - (i % 2), 2, 1 + (i % 2), i % 2 ? GLASS[0] : STONE[1]);
    dot(buf, px, feetY - 1 - (i % 2), i % 2 ? GLASS[3] : STONE[3]);
    if (i % 2) dot(buf, px + 1, feetY - 1, P.orange);
  }
  glow(buf, cx, top + 12, 13, P.orange, 0.1);
}

function corner(buf, left, seed, tall) {
  for (let i = 0; i < 24; i += 1) {
    const x = left ? i : W - 1 - i;
    const h = Math.round(tall * (1 - i / 24) ** 1.3 + noise(i, seed) * 2);
    if (h <= 0) continue;
    box(buf, x, H - h, 1, h, "#070406");
    dot(buf, x, H - h, left ? "#40201f" : "#8c3f1e");
  }
}

export default {
  name: "obsidian",
  title: "Cave-in",
  mineral: "Obsidian",
  door: { side: "left", y: 77 },
  stations: [
    { x: 36, y: 76, pose: "mine" },
    { x: 80, y: 76, pose: "mine", flip: true },
    { x: 100, y: 76, pose: "mine" },
    { x: 144, y: 76, pose: "mine", flip: true },
    { x: 16, y: 78, pose: "act" },
  ],
  back(buf, t) {
    cavern(buf, O, { seed: 11, ceiling: 8, glint: false });
    for (const [x, y, w, lean] of [[120, 44, 9, 1], [28, 46, 8, -1], [12, 15, 7, 1], [126, 17, 8, -1], [100, 9, 6, 1], [143, 34, 5, -1]]) {
      for (let j = 0; j < 5; j += 1) {
        const x0 = x + lean * j + (j === 0 || j === 4 ? 2 : 0);
        const span = w - (j === 0 || j === 4 ? 4 : j === 2 ? -1 : 0);
        box(buf, x0 - 1, y + j, span + 2, 1, "#050307");
        box(buf, x0, y + j, span, 1, GLASS[0]);
        if (j === 1) box(buf, x0, y + j, Math.ceil(span / 2), 1, GLASS[2]);
        if (j === 2) box(buf, x0, y + j, 2, 1, GLASS[1]);
        if (j === 3) box(buf, x0 + span - 3, y + j, 3, 1, P.orange, 0.75);
      }
      if (tick(t + x * 40, 210) % 15 === 0) dot(buf, x + 1, y + 1, P.white);
    }
    cracks(buf, t);
    for (const [x, top, length] of [[18, 8, 6], [28, 9, 9], [48, 8, 5], [118, 9, 8], [130, 8, 5], [142, 9, 10], [158, 8, 7]]) stalactite(buf, x, top, length, O);
    doorway(buf);
    tunnel(buf, t);
    lavafall(buf, t);
    ground(buf, O, { seed: 11 });
    brokenRails(buf);
    for (const [x, y, r, seed] of RUBBLE) rock(buf, x, y, r, seed);
    river(buf, t);
    box(buf, 126, 72, 34, 2, P.orange, 0.12);
    shard(buf, 142, 58, 15, -2, t);
    shard(buf, 146, 58, 9, 1, t);
    shard(buf, 130, 58, 8, -1, t);
    shard(buf, 158, 58, 13, -1, t);
    shard(buf, 114, 58, 7, 1, t);
    shard(buf, 44, 61, 12, 1, t, 0.35);
    shard(buf, 40, 61, 7, -1, t, 0.3);
    shard(buf, 28, 60, 6, -1, t, 0.2);
    tippedCart(buf, t);
    dangerSign(buf, t);
    warningLantern(buf, t);
    stalagmite(buf, 62, FLOOR + 5, 5, O, 4);
    boulder(buf, 58, 76, t);
    boulder(buf, 122, 76, t);
    pebbles(buf, t);
    smoke(buf, t);
    embers(buf, t, 16, 3);
    box(buf, 0, 0, 5, H, P.ink, 0.35);
    box(buf, W - 4, 0, 4, H, P.ink, 0.2);
    box(buf, 0, 0, W, 5, "#2a2026", 0.35);
  },
  front(buf, t) {
    corner(buf, true, 3, 9);
    corner(buf, false, 5, 7);
    stalagmite(buf, 4, H, 11, { rock: ["#070406", "#070406", "#40201f"] }, 5);
    shard(buf, 153, H, 9, 1, t);
    embers(buf, t, 5, 9, 60, 100);
  },
};
