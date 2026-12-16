import { P, W, box, disc, dot, edge, glow, line, noise, tick } from "../core.mjs";
import { FLOOR, chair, desk, door, lamp, planks, plant, rug, wall } from "../kit.mjs";

const SEATS = [60, 96];
const SPINES = [P.wine, P.moss, P.teal, P.navy, P.amber, P.plum, "#7a4a2a", P.red, P.sand, "#2f6b4f", P.purple, P.orange, "#3f5a8a", P.tan];
const LAND = [
  "..##....###.....#.......",
  ".####..#####...###......",
  ".###...######..####..#..",
  "..##....####....###.###.",
  "..#......###.....#..###.",
  "..##......##.........#..",
  "...##.....#....##.......",
  "...#...........###......",
  "..........#.....#.......",
];

function pool(buf, cx, cy, rx, ry, color, strength) {
  for (let j = -ry; j <= ry; j += 1) for (let i = -rx; i <= rx; i += 1) {
    const far = Math.sqrt((i * i) / (rx * rx) + (j * j) / (ry * ry));
    if (far < 1) dot(buf, cx + i, cy + j, color, strength * (1 - far));
  }
}

function books(buf, x, y, w, rows, seed, t, gap) {
  box(buf, x - 2, y - 2, w + 4, rows * 9 + 3, "#2a1a12");
  box(buf, x - 2, y - 2, w + 4, 1, P.wood);
  box(buf, x - 1, y - 1, w + 2, 1, P.brown);
  box(buf, x, y, w, rows * 9, "#1a100b");
  const wiggle = tick(t, 7000);
  for (let row = 0; row < rows; row += 1) {
    const base = y + row * 9 + 8;
    box(buf, x, base, w, 1, P.wood);
    box(buf, x, base, w, 1, P.tan, 0.35);
    box(buf, x, base - 8, w, 1, P.ink, 0.5);
    let at = x;
    let n = 0;
    while (at < x + w - 1) {
      const id = seed * 131 + row * 37 + n;
      n += 1;
      if (gap && gap.row === row && at >= gap.from && at < gap.to) { at = gap.to; continue; }
      const kind = noise(id, 1);
      const color = SPINES[Math.floor(noise(id, 4) * SPINES.length)];
      if (kind > 0.93 && at < x + w - 7) {
        for (let k = 0; k < 3; k += 1) {
          const c = SPINES[Math.floor(noise(id, 20 + k) * SPINES.length)];
          box(buf, at + (k % 2), base - 2 - k * 2, 5, 2, c);
          box(buf, at + (k % 2), base - 2 - k * 2, 5, 1, P.white, 0.18);
          dot(buf, at + 1 + (k % 2), base - 1 - k * 2, P.gold);
        }
        at += 7;
        continue;
      }
      if (kind < 0.05 && at < x + w - 5) {
        box(buf, at + 1, base - 4, 3, 4, P.steel);
        box(buf, at + 1, base - 4, 1, 4, P.fog);
        box(buf, at, base - 5, 5, 1, P.fog);
        dot(buf, at + 2, base - 6, P.lime); dot(buf, at + 3, base - 7, P.green); dot(buf, at + 1, base - 7, P.green);
        at += 6;
        continue;
      }
      const wide = at >= x + w - 2 ? 1 : 1 + Math.floor(noise(id, 3) * 2.4);
      const tall = 5 + Math.floor(noise(id, 2) * 3);
      if (kind > 0.86 && kind <= 0.93 && at < x + w - 4) {
        line(buf, at, base - 1, at + 2, base - tall, color);
        line(buf, at + 1, base - 1, at + 3, base - tall, color);
        dot(buf, at + 2, base - tall, P.white, 0.3);
        at += 4;
        continue;
      }
      const out = noise(wiggle, seed) * 40 < 1 + n && noise(wiggle, seed) * 40 > n - 1 && row === wiggle % rows && t % 7000 < 1400 ? 1 : 0;
      box(buf, at, base - tall - out, wide, tall, color);
      box(buf, at, base - tall - out, wide, 1, P.white, 0.22);
      if (wide > 1) { box(buf, at + wide - 1, base - tall + 1 - out, 1, tall - 1, P.ink, 0.3); box(buf, at, base - 3, wide - 1, 1, P.gold, 0.8); }
      else if (noise(id, 6) > 0.6) dot(buf, at, base - tall + 2, P.gold, 0.8);
      at += wide;
      if (noise(id, 5) > 0.9) at += 1;
    }
  }
  const spark = tick(t, 900);
  const sx = x + 1 + Math.floor(noise(spark, seed + 3) * (w - 2));
  const sy = y + Math.floor(noise(spark, seed + 4) * rows) * 9 + 3;
  if (t % 900 < 350) { dot(buf, sx, sy, P.cream); dot(buf, sx - 1, sy, P.gold, 0.5); dot(buf, sx + 1, sy, P.gold, 0.5); dot(buf, sx, sy - 1, P.gold, 0.5); dot(buf, sx, sy + 1, P.gold, 0.5); }
}

function ladder(buf, t) {
  const lx = 31 + Math.round(8 * Math.sin(t / 4200));
  box(buf, 23, 6, 40, 1, P.amber);
  box(buf, 23, 7, 40, 1, P.ink, 0.5);
  box(buf, lx - 1, 5, 2, 3, P.steel); box(buf, lx + 5, 5, 2, 3, P.steel);
  for (let y = 8; y < 59; y += 1) {
    const lean = Math.floor((y - 8) / 13);
    dot(buf, lx - lean, y, P.tan); dot(buf, lx + 6 - lean, y, P.wood);
    dot(buf, lx - lean - 1, y, P.ink, 0.35);
    if ((y - 8) % 6 === 4) { box(buf, lx + 1 - lean, y, 5, 1, P.sand); box(buf, lx + 1 - lean, y + 1, 5, 1, P.ink, 0.4); }
  }
  const spin = tick(t, 200) % 2;
  disc(buf, lx - 3, 59, 1, P.ink); disc(buf, lx + 3, 59, 1, P.ink);
  dot(buf, lx - 3 + (Math.cos(t / 4200) > 0 ? spin : -spin), 59, P.steel); dot(buf, lx + 3, 59 - spin, P.steel);
}

function owl(buf, x, y, t) {
  const blink = t % 4300 < 180 || (t % 9700 > 5000 && t % 9700 < 5160);
  const turn = t % 12000 > 9000 && t % 12000 < 10500 ? 1 : 0;
  box(buf, x, y + 2, 7, 6, "#7a4a2a");
  box(buf, x + 1, y + 1, 5, 1, "#7a4a2a");
  dot(buf, x, y, "#7a4a2a"); dot(buf, x + 6, y, "#7a4a2a");
  dot(buf, x, y + 1, P.wood); dot(buf, x + 6, y + 1, P.wood);
  box(buf, x + 2, y + 5, 3, 3, P.sand);
  dot(buf, x + 2, y + 6, P.tan); dot(buf, x + 4, y + 7, P.tan);
  box(buf, x, y + 4, 1, 4, P.brown); box(buf, x + 6, y + 4, 1, 4, P.brown);
  const ex = x + 1 + turn;
  if (blink) { box(buf, ex, y + 3, 2, 1, P.brown); box(buf, ex + 3, y + 3, 2, 1, P.brown); }
  else {
    box(buf, ex, y + 2, 2, 2, P.gold); box(buf, ex + 3, y + 2, 2, 2, P.gold);
    dot(buf, ex + (turn ? 1 : 0), y + 3, P.ink); dot(buf, ex + 3 + (turn ? 1 : 0), y + 3, P.ink);
    dot(buf, ex, y + 2, P.cream); dot(buf, ex + 3, y + 2, P.cream);
  }
  dot(buf, ex + 2, y + 4, P.orange);
  dot(buf, x + 2, y + 8, P.amber); dot(buf, x + 4, y + 8, P.amber);
}

function inArch(i, j, w, h) {
  const r = w / 2;
  if (j >= r) return j < h && i >= 0 && i < w;
  const dx = i + 0.5 - r;
  const dy = j + 0.5 - r;
  return dx * dx + dy * dy <= r * r;
}

function rainWindow(buf, t) {
  const x = 96;
  const y = 5;
  const w = 18;
  const h = 34;
  const strike = t % 17000;
  const flash = strike < 110 || (strike > 260 && strike < 340);
  for (let j = -2; j < h + 1; j += 1) for (let i = -2; i < w + 2; i += 1) if (inArch(i + 2, j + 2, w + 4, h + 3)) dot(buf, x + i, y + j, i < 0 || j < 0 ? P.sand : P.tan);
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
    if (!inArch(i, j, w, h)) continue;
    const shade = j < 12 ? "#141a3a" : j < 24 ? "#1b2450" : P.navy;
    dot(buf, x + i, y + j, flash ? P.ice : shade);
  }
  const bend = Math.round(Math.sin(t / 700) * 1);
  line(buf, x + w - 1, y + 22, x + 11 + bend, y + 14, P.ink);
  line(buf, x + 12 + bend, y + 15, x + 9 + bend, y + 17, P.ink);
  line(buf, x + 14, y + 18, x + 13 + bend, y + 11, P.ink);
  for (let i = 0; i < w; i += 2) box(buf, x + i, y + h - 3 - Math.floor(noise(i, 61) * 5), 2, 8, "#0f1228");
  dot(buf, x + 4, y + h - 5, P.gold); dot(buf, x + 5, y + h - 3, P.amber, 0.6);
  glow(buf, x + 4, y + h - 5, 4, P.gold, 0.3);
  for (let i = 0; i < 16; i += 1) {
    const fall = (t / (38 + noise(i, 8) * 30) + noise(i, 9) * h) % h;
    const rx = Math.floor(noise(i, 10) * w);
    for (let k = 0; k < 3; k += 1) if (inArch(rx, Math.floor(fall) - k, w, h)) dot(buf, x + rx, y + Math.floor(fall) - k, P.ice, 0.35 - k * 0.1);
  }
  for (let i = 0; i < 7; i += 1) {
    const speed = 420 + noise(i, 12) * 900;
    const run = (t / speed + noise(i, 13)) % 1;
    const dx = 1 + Math.floor(noise(i, 14) * (w - 2));
    const wobble = Math.round(Math.sin(run * 14 + i) * 0.6);
    const dy = Math.floor(run * run * (h - 2));
    for (let k = 0; k < 5; k += 1) if (inArch(dx + wobble, dy - k, w, h)) dot(buf, x + dx + wobble, y + dy - k, P.ice, k === 0 ? 0.95 : 0.4 - k * 0.07);
  }
  box(buf, x + w / 2 - 1, y, 1, h, P.tan);
  box(buf, x, y + 12, w, 1, P.tan);
  box(buf, x, y + 24, w, 1, P.tan);
  box(buf, x + w / 2, y, 1, h, P.wood);
  box(buf, x - 3, y + h, w + 6, 2, P.sand);
  box(buf, x - 3, y + h + 1, w + 6, 1, P.wood);
  box(buf, x - 2, y + h + 2, w + 4, 1, P.ink, 0.4);
  return flash;
}

function shaft(buf, t, flash) {
  const strength = flash ? 0.26 : 0.13;
  for (let y = 12; y < 78; y += 1) {
    const x = 100 + Math.round((y - 12) * 0.55);
    const fade = strength * (1 - (y - 12) / 90);
    box(buf, x, y, 7, 1, P.ice, fade);
    box(buf, x + 8, y, 7, 1, P.ice, fade);
  }
  for (let i = 0; i < 16; i += 1) {
    const life = (t / (9000 + noise(i, 31) * 9000) + noise(i, 32)) % 1;
    const y = 16 + life * 56;
    const x = 101 + (y - 12) * 0.55 + noise(i, 33) * 13 + Math.sin(t / 1500 + i * 1.7) * 1.5;
    const twinkle = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t / 420 + i * 2.3));
    dot(buf, x, y, P.cream, twinkle);
  }
}

function fireplace(buf, t) {
  const x = 65;
  const flick = 0.8 + 0.2 * noise(tick(t, 120), 91);
  box(buf, x - 1, 0, 28, 34, "#33221a");
  box(buf, x - 1, 0, 1, 34, P.brown); box(buf, x + 26, 0, 1, 34, "#1a100b");
  edge(buf, x + 2, 3, 22, 28, "#281912");
  box(buf, x + 5, 8, 16, 14, P.amber);
  box(buf, x + 5, 8, 16, 1, P.gold); box(buf, x + 5, 8, 1, 14, P.gold);
  box(buf, x + 6, 9, 14, 12, "#1b2450");
  box(buf, x + 6, 15, 14, 3, P.navy);
  disc(buf, x + 16, 12, 1, P.cream);
  line(buf, x + 6, 18, x + 10, 13, P.slate); line(buf, x + 10, 13, x + 14, 18, P.slate);
  line(buf, x + 12, 18, x + 15, 15, P.iron); line(buf, x + 15, 15, x + 19, 19, P.iron);
  box(buf, x + 6, 18, 14, 3, P.moss);
  dot(buf, x + 10, 13, P.white);
  box(buf, x, 36, 26, 21, P.slate);
  for (let j = 0; j < 5; j += 1) for (let i = 0; i < 5; i += 1) {
    const bx = x + i * 6 - (j % 2) * 3;
    const by = 36 + j * 4;
    box(buf, Math.max(x, bx), by, 5, 3, noise(i, j + 50) > 0.5 ? P.iron : "#465068");
    box(buf, Math.max(x, bx), by, 5, 1, P.steel, 0.35);
  }
  box(buf, x + 26, 36, 1, 21, P.ink);
  box(buf, x - 3, 33, 32, 3, P.wood);
  box(buf, x - 3, 33, 32, 1, P.tan);
  box(buf, x - 2, 36, 30, 1, P.ink, 0.6);
  box(buf, x + 4, 40, 18, 17, P.ink);
  box(buf, x + 5, 41, 16, 16, "#1a0d0d");
  box(buf, x + 5, 41, 16, 16, P.orange, 0.12 * flick);
  box(buf, x + 6, 54, 14, 2, P.brown);
  box(buf, x + 7, 53, 5, 2, "#7a4a2a"); box(buf, x + 13, 53, 6, 2, P.wood);
  dot(buf, x + 7, 53, P.tan); dot(buf, x + 18, 53, P.tan);
  const step = tick(t, 110);
  for (let i = 0; i < 14; i += 1) {
    const mid = 1 - Math.abs(i - 6.5) / 7;
    const tall = Math.round(2 + mid * 6 + noise(i, step) * 4 * mid + Math.sin(t / 170 + i) * 1.2);
    for (let k = 0; k < tall; k += 1) {
      const heat = k / tall;
      const color = heat < 0.3 ? P.cream : heat < 0.55 ? P.gold : heat < 0.8 ? P.orange : P.red;
      dot(buf, x + 6 + i, 53 - k, color);
    }
  }
  for (let i = 0; i < 4; i += 1) dot(buf, x + 8 + i * 3 + (step % 2), 54, i % 2 === step % 2 ? P.gold : P.red);
  for (let i = 0; i < 9; i += 1) {
    const life = (t / (1500 + noise(i, 71) * 1600) + noise(i, 72)) % 1;
    const ex = x + 8 + noise(i, 73) * 10 + Math.sin(life * 8 + i) * 2;
    const ey = 50 - life * (i % 3 === 0 ? 20 : 9);
    if (ey > 41 || i % 3 === 0) dot(buf, ex, ey, life < 0.5 ? P.gold : P.orange, 1 - life);
  }
  box(buf, x + 3, 40, 20, 1, P.ink);
  for (const gx of [x + 9, x + 13, x + 17]) box(buf, gx, 49, 1, 8, P.ink, 0.75);
  box(buf, x + 5, 49, 16, 1, P.ink, 0.75);
  glow(buf, x + 13, 50, 24, P.orange, 0.3 * flick);
  pool(buf, x + 13, 62, 26, 7, P.orange, 0.3 * flick);
  for (const cx of [x, x + 24]) {
    box(buf, cx, 29, 2, 4, P.cream);
    box(buf, cx, 29, 1, 4, P.white);
    const tip = noise(tick(t, 150), cx) > 0.5 ? 0 : 1;
    dot(buf, cx + tip, 27, P.gold); dot(buf, cx, 28, P.amber); dot(buf, cx + 1, 28, P.cream);
    glow(buf, cx, 28, 5, P.gold, 0.3);
  }
  box(buf, x + 9, 25, 8, 8, P.brown);
  box(buf, x + 10, 24, 6, 1, P.wood);
  disc(buf, x + 12, 28, 2, P.cream);
  dot(buf, x + 12, 28, P.ink); dot(buf, x + 12, 27, P.ink); dot(buf, x + 13, 28, P.ink);
  const swing = Math.round(Math.sin(t / 380) * 1.4);
  dot(buf, x + 12 + swing, 32, P.gold); dot(buf, x + 12, 31, P.amber);
}

function catalogue(buf, t) {
  const x = 134;
  const y = 38;
  box(buf, x - 1, y - 1, 25, 20, "#2a1a12");
  box(buf, x - 2, y - 2, 27, 2, P.wood);
  box(buf, x - 2, y - 2, 27, 1, P.tan);
  box(buf, x, y, 23, 18, P.brown);
  const open = tick(t, 3100) % 16;
  const phase = (t % 3100) / 3100;
  for (let row = 0; row < 4; row += 1) for (let col = 0; col < 4; col += 1) {
    const dx = x + 1 + col * 6 - (col > 1 ? 1 : 0);
    const dy = y + 1 + row * 4;
    const pulled = row * 4 + col === (open * 7) % 16 && phase > 0.15 && phase < 0.8;
    box(buf, dx, dy, 5, 3, pulled ? P.tan : P.wood);
    box(buf, dx, dy, 5, 1, pulled ? P.sand : P.tan);
    box(buf, dx + 1, dy + 1, 2, 1, P.cream);
    dot(buf, dx + 3, dy + 1, P.gold);
    if (pulled) { box(buf, dx, dy + 3, 5, 1, P.ink, 0.6); dot(buf, dx + 1, dy - 1, P.white); dot(buf, dx + 3, dy - 1, P.cream); }
  }
  box(buf, x + 1, y - 5, 7, 1, P.wine); box(buf, x + 2, y - 4, 7, 1, P.cream); box(buf, x + 1, y - 3, 8, 1, P.teal);
  box(buf, x + 1, y - 6, 6, 1, P.amber);
}

function globe(buf, cx, cy, t) {
  const r = 5;
  const shift = t / 450;
  box(buf, cx - 3, cy + 8, 7, 1, P.brown);
  box(buf, cx - 2, cy + 7, 5, 1, P.wood);
  box(buf, cx, cy + 5, 1, 2, P.amber);
  for (let j = -r; j <= r; j += 1) for (let i = -r; i <= r; i += 1) {
    if (i * i + j * j > r * r + 2) continue;
    const span = Math.sqrt(Math.max(1, r * r + 2 - j * j));
    const lon = Math.asin(Math.max(-1, Math.min(1, i / span))) / Math.PI + 0.5;
    const u = Math.floor(lon * 12 + shift) % 24;
    const v = Math.max(0, Math.min(8, Math.round((j + r) * 0.8)));
    const land = LAND[v][(u + 24) % 24] === "#";
    dot(buf, cx + i, cy + j, land ? P.green : P.blue);
    if (land && noise(u, v) > 0.6) dot(buf, cx + i, cy + j, P.lime);
    if (i + j > 3) dot(buf, cx + i, cy + j, P.ink, 0.35);
    if (i + j < -5) dot(buf, cx + i, cy + j, P.white, 0.3);
  }
  for (let a = -1.9; a < 1.9; a += 0.12) dot(buf, cx + Math.cos(a) * (r + 2), cy + Math.sin(a) * (r + 2), P.amber);
  dot(buf, cx - 2, cy - 7, P.gold); dot(buf, cx - 2, cy + 6, P.gold);
}

function lectern(buf, t) {
  const x = 120;
  box(buf, x + 4, 47, 2, 9, P.brown);
  box(buf, x + 4, 47, 1, 9, P.wood);
  box(buf, x + 1, 56, 8, 2, "#2a1a12");
  box(buf, x + 2, 56, 6, 1, P.brown);
  box(buf, x - 1, 45, 12, 2, P.wood);
  box(buf, x - 1, 45, 12, 1, P.tan);
  box(buf, x, 41, 5, 4, P.cream); box(buf, x + 5, 41, 5, 4, P.white);
  box(buf, x, 44, 10, 1, P.wine);
  dot(buf, x + 5, 41, P.sand); box(buf, x + 5, 42, 1, 3, P.sand);
  for (let j = 0; j < 2; j += 1) { box(buf, x + 1, 42 + j, 3, 1, P.slate, 0.5); box(buf, x + 6, 42 + j, 3, 1, P.slate, 0.5); }
  const flip = t % 5200;
  if (flip < 900) {
    const k = flip / 900;
    const tipX = Math.round(x + 9 - k * 9);
    const tipY = 41 - Math.round(Math.sin(k * Math.PI) * 5);
    line(buf, x + 5, 44, tipX, tipY, P.white);
    line(buf, x + 5, 43, tipX, tipY - 1, P.cream);
  }
  box(buf, x + 7, 45, 1, 5, P.red); dot(buf, x + 7, 50, P.wine);
}

function pile(buf, x, y) {
  const stack = [[P.wine, 9, 0], [P.teal, 8, 1], [P.amber, 9, 0], [P.plum, 7, 1], ["#2f6b4f", 8, 0]];
  stack.forEach(([color, wide, shift], index) => {
    const top = y - 2 - index * 2;
    box(buf, x + shift, top, wide, 2, color);
    box(buf, x + shift, top, wide, 1, P.white, 0.2);
    dot(buf, x + shift + wide - 1, top + 1, P.cream);
    dot(buf, x + shift + 1, top + 1, P.gold);
  });
  box(buf, x - 1, y, 12, 1, P.ink, 0.35);
  box(buf, x + 11, y - 5, 5, 5, P.cream); box(buf, x + 11, y - 5, 5, 1, P.white); box(buf, x + 11, y - 1, 5, 1, P.sand);
  line(buf, x + 13, y - 6, x + 15, y - 11, P.fog); dot(buf, x + 15, y - 12, P.white);
}

function sconce(buf, x, y, t) {
  const tip = noise(tick(t, 140), x) > 0.5 ? 0 : 1;
  box(buf, x - 1, y + 3, 3, 1, P.amber);
  box(buf, x, y + 4, 1, 3, P.amber);
  box(buf, x, y, 2, 3, P.cream);
  dot(buf, x + tip, y - 2, P.gold); dot(buf, x, y - 1, P.amber); dot(buf, x + 1, y - 1, P.cream);
  glow(buf, x, y - 1, 9, P.gold, 0.3 + tip * 0.05);
}

function wallpaper(buf) {
  for (let y = 3; y < 52; y += 6) for (let x = (y % 12 === 3 ? 2 : 5); x < W; x += 6) {
    dot(buf, x, y, "#3a6b55"); dot(buf, x, y + 1, "#2b5544");
  }
}

function bankers(buf, x, y, t) {
  const sway = Math.round(Math.sin(t / 500) * 0.8);
  box(buf, x, y - 1, 6, 1, P.amber);
  box(buf, x + 1, y - 1, 4, 1, P.gold);
  box(buf, x + 2, y - 5, 1, 4, P.amber);
  box(buf, x - 1, y - 8, 8, 3, P.moss);
  box(buf, x, y - 9, 6, 1, P.moss);
  box(buf, x, y - 8, 6, 1, P.green);
  dot(buf, x, y - 9, P.green);
  box(buf, x, y - 5, 6, 1, P.cream);
  dot(buf, x + 4 + sway, y - 4, P.gold); dot(buf, x + 4 + sway, y - 3, P.amber);
  glow(buf, x + 2, y - 4, 10, P.gold, 0.4);
  for (let j = 0; j < 3; j += 1) box(buf, x - 1 - j, y - 4 + j, 8 + j * 2, 1, P.gold, 0.16);
}

function openBook(buf, x, y, t) {
  box(buf, x, y - 2, 5, 2, P.cream); box(buf, x + 5, y - 2, 5, 2, P.white);
  box(buf, x, y, 10, 1, P.wine);
  dot(buf, x + 5, y - 2, P.sand);
  box(buf, x + 1, y - 1, 3, 1, P.slate, 0.5); box(buf, x + 6, y - 1, 3, 1, P.slate, 0.5);
  if (t % 6400 > 5800) line(buf, x + 5, y - 1, x + 5 + Math.round(Math.cos(((t % 6400) - 5800) / 600 * Math.PI) * 4), y - 3 - Math.round(Math.sin(((t % 6400) - 5800) / 600 * Math.PI) * 3), P.white);
}

export default {
  name: "library",
  title: "Library",
  door: { side: "left", y: 77 },
  stations: [
    { x: SEATS[0], y: 73, pose: "type" },
    { x: SEATS[1], y: 73, pose: "type" },
    { x: 30, y: 77, pose: "act" },
    { x: 128, y: 77, pose: "act" },
    { x: 148, y: 77, pose: "act" },
  ],
  back(buf, t) {
    wall(buf, ["#1d3a30", "#21423a", "#244a3f"], "#1a100b");
    wallpaper(buf);
    planks(buf, "#6b4630", "#4a2f20", "#24150e");
    door(buf, 2, t, false, "#4a2f20");
    sconce(buf, 10, 7, t);
    books(buf, 25, 3, 37, 6, 1, t, { row: 2, from: 50, to: 58 });
    owl(buf, 51, 21, t);
    lamp(buf, 44, 1, t, P.amber);
    ladder(buf, t);
    books(buf, 120, 3, 38, 6, 2, t);
    fireplace(buf, t);
    const flash = rainWindow(buf, t);
    plant(buf, 100, 39, "tiny", t);
    catalogue(buf, t);
    globe(buf, 150, 28, t);
    lectern(buf, t);
    rug(buf, 22, 62, 118, 15, "#173d30", P.moss, P.amber);
    pool(buf, 78, 64, 24, 6, P.orange, 0.22 * (0.8 + 0.2 * noise(tick(t, 120), 91)));
    pile(buf, 3, 70);
    shaft(buf, t, flash);
    for (const x of SEATS) chair(buf, x, 73, "#5a2233", P.wine);
  },
  front(buf, t) {
    desk(buf, SEATS[0], 73, t, { top: P.wood, side: P.brown, dark: "#2a1a12", device: "none", extra: "none" });
    desk(buf, SEATS[1], 73, t, { top: P.wood, side: P.brown, dark: "#2a1a12", device: "laptop", glowColor: P.amber, extra: "mug" });
    bankers(buf, SEATS[0] - 9, 64, t);
    openBook(buf, SEATS[0] + 7, 63, t);
  },
};
