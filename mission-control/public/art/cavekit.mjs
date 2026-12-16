import { H, P, W, box, checker, disc, dot, glow, line, noise, tick } from "./core.mjs";

export const FLOOR = 58;
export const REACH = 22;

export const MINERALS = {
  gold: { name: "Gold", rock: ["#3a2a22", "#54392b", "#6e4c36"], gem: ["#b8741a", "#ffcd75", "#fff2b8"], shape: "nugget" },
  coal: { name: "Coal", rock: ["#2b2a33", "#3d3c48", "#52515e"], gem: ["#0d0b14", "#262433", "#5b5a72"], shape: "nugget" },
  copper: { name: "Copper", rock: ["#33302b", "#4a443a", "#63594a"], gem: ["#8c3f1e", "#d9702a", "#73d9c8"], shape: "vein" },
  amethyst: { name: "Amethyst", rock: ["#2a2038", "#3b2c4e", "#4f3b66"], gem: ["#5d275d", "#8b5fbf", "#e3c8ff"], shape: "crystal" },
  sapphire: { name: "Sapphire", rock: ["#162036", "#1f2f4f", "#2b4169"], gem: ["#1d3fa8", "#41a6f6", "#c8f0ff"], shape: "crystal" },
  emerald: { name: "Emerald", rock: ["#1b2a26", "#263c35", "#345046"], gem: ["#17603a", "#38b764", "#c2ffb0"], shape: "crystal" },
  diamond: { name: "Diamond", rock: ["#2a3040", "#3c4558", "#525d73"], gem: ["#7fb5d6", "#cfefff", "#ffffff"], shape: "crystal" },
  ruby: { name: "Ruby", rock: ["#301c24", "#472833", "#5f3644"], gem: ["#7a1530", "#e0354f", "#ffb0b8"], shape: "crystal" },
  silver: { name: "Silver", rock: ["#262a33", "#373d49", "#4b5361"], gem: ["#7f8ba0", "#c9d1e0", "#ffffff"], shape: "vein" },
  obsidian: { name: "Obsidian", rock: ["#1c1014", "#2e171a", "#452022"], gem: ["#0a0608", "#2a1a2e", "#ef7d57"], shape: "nugget" },
  opal: { name: "Opal", rock: ["#2b2a3a", "#403e55", "#57546f"], gem: ["#73d9c8", "#f4a6c0", "#fff6d8"], shape: "nugget" },
};

function ridge(x, seed, depth, rough = 1) {
  return Math.round(depth + Math.sin(x / 9 + seed) * 2.5 * rough + Math.sin(x / 3.7 + seed * 2.3) * 1.5 * rough + noise(Math.floor(x / 4), seed) * 3 * rough);
}

export function cavern(buf, mineral, options = {}) {
  const [dark, mid, light] = mineral.rock;
  const { seed = 1, ceiling = 9, glint = true } = options;
  box(buf, 0, 0, W, H, mid);
  for (let band = 0; band < 5; band += 1) {
    const top = 6 + band * 11;
    for (let x = 0; x < W; x += 1) {
      const y = top + Math.round(Math.sin(x / 17 + band * 1.7 + seed) * 2 + Math.sin(x / 6.1 + band) * 1);
      dot(buf, x, y, band % 2 ? dark : light, 0.55);
      if (band % 2 === 0) dot(buf, x, y + 1, dark, 0.3);
    }
  }
  for (let i = 0; i < 46; i += 1) {
    const x = Math.floor(noise(i, seed * 3 + 1) * W);
    const y = 8 + Math.floor(noise(i, seed * 3 + 2) * (FLOOR - 12));
    const w = 3 + Math.floor(noise(i, seed * 3 + 3) * 6);
    const h = 2 + Math.floor(noise(i, seed * 3 + 4) * 3);
    box(buf, x, y, w, h, light, 0.5);
    box(buf, x, y + h, w, 1, dark, 0.7);
    box(buf, x + w, y + 1, 1, h, dark, 0.5);
    dot(buf, x, y, light);
  }
  for (let i = 0; i < 7; i += 1) {
    let x = 10 + Math.floor(noise(i, seed + 40) * (W - 20));
    let y = 8 + Math.floor(noise(i, seed + 41) * 20);
    for (let step = 0; step < 9; step += 1) {
      dot(buf, x, y, dark);
      x += noise(i * 9 + step, seed + 42) > 0.5 ? 1 : -1;
      y += 1;
    }
  }
  if (glint) for (let i = 0; i < 16; i += 1) dot(buf, Math.floor(noise(i, seed + 60) * W), 10 + Math.floor(noise(i, seed + 61) * (FLOOR - 16)), mineral.gem[1], 0.7);
  for (let x = 0; x < W; x += 1) {
    const drop = ridge(x, seed, ceiling);
    box(buf, x, 0, 1, drop, dark);
    dot(buf, x, drop, P.ink, 0.5);
    if (drop > 2) dot(buf, x, drop - 2, P.ink, 0.35);
  }
  box(buf, 0, 0, W, 3, P.ink, 0.6);
}

export function ground(buf, mineral, options = {}) {
  const [dark, mid, light] = mineral.rock;
  const { seed = 1 } = options;
  for (let x = 0; x < W; x += 1) {
    const top = FLOOR + Math.round(Math.sin(x / 13 + seed) * 1.2);
    box(buf, x, top, 1, H - top, mid);
    dot(buf, x, top, light);
    dot(buf, x, top + 1, light, 0.5);
    dot(buf, x, top - 1, dark, 0.8);
  }
  box(buf, 0, FLOOR + 2, W, H - FLOOR - 2, dark, 0.35);
  for (let i = 0; i < 40; i += 1) {
    const x = Math.floor(noise(i, seed + 80) * W);
    const y = FLOOR + 4 + Math.floor(noise(i, seed + 81) * (H - FLOOR - 6));
    const w = 2 + Math.floor(noise(i, seed + 82) * 4);
    box(buf, x, y, w, 1, light, 0.55);
    box(buf, x, y + 1, w + 1, 1, dark, 0.6);
    if (noise(i, seed + 83) > 0.8) dot(buf, x + 1, y, mineral.gem[1]);
  }
  box(buf, 0, H - 3, W, 3, P.ink, 0.35);
}

export function stalactite(buf, x, top, length, mineral, wide = 5) {
  const [dark, mid, light] = mineral.rock;
  for (let j = 0; j < length; j += 1) {
    const half = Math.max(0, Math.round((wide / 2) * (1 - j / length)));
    box(buf, x - half, top + j, half * 2 + 1, 1, mid);
    dot(buf, x - half, top + j, light);
    if (half > 0) dot(buf, x + half, top + j, dark);
  }
  dot(buf, x, top + length, dark);
}

export function stalagmite(buf, x, baseY, length, mineral, wide = 6) {
  const [dark, mid, light] = mineral.rock;
  for (let j = 0; j < length; j += 1) {
    const half = Math.max(0, Math.round((wide / 2) * (j / length)));
    box(buf, x - half, baseY - length + j, half * 2 + 1, 1, mid);
    dot(buf, x - half, baseY - length + j, light);
    if (half > 0) dot(buf, x + half, baseY - length + j, dark);
  }
  box(buf, x - Math.round(wide / 2), baseY, wide + 1, 1, dark, 0.6);
}

export function crystal(buf, x, baseY, tall, mineral, t = 0, lean = 0) {
  const [deep, body, shine] = mineral.gem;
  const wide = Math.max(2, Math.round(tall / 3));
  for (let j = 0; j < tall; j += 1) {
    const taper = j < 3 ? 3 - j : 0;
    const cx = x + Math.round((lean * (tall - j)) / tall);
    const half = Math.max(0, Math.floor(wide / 2) - Math.ceil(taper / 2));
    box(buf, cx - half, baseY - tall + j, half * 2 + 1, 1, body);
    dot(buf, cx - half, baseY - tall + j, shine);
    if (half > 0) dot(buf, cx + half, baseY - tall + j, deep);
  }
  const blink = tick(t + x * 97, 180) % 14;
  if (blink < 2) { dot(buf, x + lean, baseY - tall + 2, P.white); dot(buf, x + lean - 1, baseY - tall + 2, P.white, 0.6); dot(buf, x + lean + 1, baseY - tall + 2, P.white, 0.6); dot(buf, x + lean, baseY - tall + 1, P.white, 0.6); dot(buf, x + lean, baseY - tall + 3, P.white, 0.6); }
}

export function cluster(buf, x, baseY, mineral, t = 0, size = 1) {
  crystal(buf, x - 4 * size, baseY, 6 * size, mineral, t, -2);
  crystal(buf, x + 4 * size, baseY, 7 * size, mineral, t, 2);
  crystal(buf, x, baseY, 11 * size, mineral, t, 0);
  crystal(buf, x - 2 * size, baseY, 4 * size, mineral, t, -1);
  glow(buf, x, baseY - 5 * size, 9 * size, mineral.gem[1], 0.16);
}

export function ore(buf, x, feetY, mineral, t, flip = false) {
  const [dark, mid, light] = mineral.rock;
  const dir = flip ? -1 : 1;
  const cx = x + dir * REACH;
  const top = feetY - 24;
  const half = (j) => Math.round(5 + 4 * Math.sin((j / 25) * Math.PI) + noise(j, x) * 2);
  for (let j = -1; j < 26; j += 1) {
    const wide = half(Math.min(24, Math.max(0, j))) + 1;
    box(buf, cx - wide, top + j, wide * 2 + 1, 1, P.ink);
  }
  for (let j = 0; j < 25; j += 1) {
    const wide = half(j);
    box(buf, cx - wide, top + j, wide * 2 + 1, 1, light);
    box(buf, cx - wide, top + j, 3, 1, flip ? mid : P.fog, flip ? 1 : 0.45);
    box(buf, cx + wide - 2, top + j, 3, 1, flip ? P.fog : mid, flip ? 0.45 : 1);
    if (j > 20) box(buf, cx - wide, top + j, wide * 2 + 1, 1, dark, 0.45);
    if (j % 7 === 3) box(buf, cx - wide + 3, top + j, wide, 1, mid, 0.7);
  }
  box(buf, cx - 8, feetY, 17, 1, dark, 0.7);
  for (let i = 0; i < 9; i += 1) {
    const gx = cx - 5 + Math.floor(noise(i, x + 5) * 11);
    const gy = top + 3 + Math.floor(noise(i, x + 6) * 19);
    if (mineral.shape === "crystal") crystal(buf, gx, gy + 3, 4 + Math.floor(noise(i, x + 7) * 4), mineral, t, i % 3 - 1);
    else if (mineral.shape === "vein") { line(buf, gx - 2, gy, gx + 2, gy + 2, mineral.gem[1]); dot(buf, gx, gy, mineral.gem[2]); dot(buf, gx + 2, gy + 3, mineral.gem[0]); }
    else { box(buf, gx, gy, 3, 2, mineral.gem[1]); dot(buf, gx, gy, mineral.gem[2]); box(buf, gx + 1, gy + 2, 2, 1, mineral.gem[0]); }
  }
  const spark = tick(t + x * 53, 140) % 9;
  const sx = cx - 4 + Math.floor(noise(spark, x) * 9);
  const sy = top + 4 + Math.floor(noise(spark, x + 1) * 16);
  if (spark < 5) { dot(buf, sx, sy, P.white); dot(buf, sx + 1, sy, mineral.gem[2], 0.7); dot(buf, sx, sy - 1, mineral.gem[2], 0.7); }
  for (let i = 0; i < 5; i += 1) { const px = cx - dir * (9 + i * 2) + Math.floor(noise(i, x + 9) * 2); box(buf, px, feetY - 1 - (i % 2), 2, 1 + (i % 2), i % 2 ? mineral.gem[1] : mid); dot(buf, px, feetY - 1 - (i % 2), i % 2 ? mineral.gem[2] : light); }
  glow(buf, cx, top + 12, 13, mineral.gem[1], 0.1);
}

export function seam(buf, x, y, length, mineral, t = 0, slope = 0.3) {
  for (let i = 0; i < length; i += 1) {
    const sy = y + Math.round(i * slope + Math.sin(i / 3 + x) * 1.2);
    const thick = 1 + Math.round(noise(i, x + y) * 2);
    box(buf, x + i, sy, 1, thick, mineral.gem[1]);
    dot(buf, x + i, sy, i % 3 === 0 ? mineral.gem[2] : mineral.gem[1]);
    dot(buf, x + i, sy + thick, mineral.gem[0]);
  }
  const at = tick(t + x * 31, 160) % (length + 10);
  if (at < length) dot(buf, x + at, y + Math.round(at * slope + Math.sin(at / 3 + x) * 1.2), P.white);
}

export function timber(buf, x, span, t = 0, top = 12) {
  const post = (px) => { box(buf, px, top, 4, FLOOR - top + 2, P.wood); box(buf, px, top, 1, FLOOR - top + 2, P.tan); box(buf, px + 3, top, 1, FLOOR - top + 2, P.brown); for (let y = top + 5; y < FLOOR; y += 9) box(buf, px + 1, y, 2, 1, P.brown); };
  post(x); post(x + span);
  box(buf, x - 3, top - 4, span + 10, 5, P.wood);
  box(buf, x - 3, top - 4, span + 10, 1, P.tan);
  box(buf, x - 3, top, span + 10, 1, P.brown);
  line(buf, x + 4, top + 8, x + 11, top + 1, P.wood); line(buf, x + span - 1, top + 8, x + span - 8, top + 1, P.wood);
  for (const px of [x - 1, x + span + 4]) { dot(buf, px, top - 2, P.steel); dot(buf, px, top - 1, P.iron); }
}

export function lantern(buf, x, y, t, color = P.gold, hang = 6) {
  const sway = Math.round(Math.sin(t / 900 + x) * 1);
  line(buf, x, y - hang, x + sway, y, P.ink);
  const lx = x + sway;
  box(buf, lx - 2, y, 5, 1, P.iron);
  box(buf, lx - 2, y + 1, 5, 5, P.amber);
  box(buf, lx - 1, y + 2, 3, 3, noise(tick(t, 110), x) > 0.25 ? P.cream : color);
  box(buf, lx - 2, y + 1, 1, 5, P.iron); box(buf, lx + 2, y + 1, 1, 5, P.iron);
  box(buf, lx - 2, y + 6, 5, 1, P.iron);
  const flicker = 0.85 + noise(tick(t, 110), x + 3) * 0.3;
  glow(buf, lx, y + 3, 22, color, 0.26 * flicker);
  glow(buf, lx, y + 3, 9, P.cream, 0.3 * flicker);
}

export function torch(buf, x, y, t) {
  box(buf, x, y, 2, 7, P.wood); box(buf, x - 1, y - 1, 4, 2, P.iron);
  const f = tick(t + x * 13, 90) % 4;
  box(buf, x - 1, y - 4 - (f % 2), 4, 3 + (f % 2), P.orange);
  box(buf, x, y - 5 - (f === 1 ? 1 : 0), 2, 3, P.gold);
  dot(buf, x + (f > 1 ? 1 : 0), y - 6 - (f % 3), P.cream);
  dot(buf, x - 1 + f, y - 8 - f, P.orange, 0.7);
  glow(buf, x + 1, y - 3, 20, P.orange, 0.24 + (f % 2) * 0.04);
}

export function rails(buf, y, from = 0, to = W) {
  for (let x = from - (from % 6); x < to; x += 6) { box(buf, x, y - 1, 3, 4, P.brown); box(buf, x, y - 1, 3, 1, P.wood); }
  box(buf, from, y, to - from, 1, P.steel); box(buf, from, y + 1, to - from, 1, P.iron);
}

export function cart(buf, x, y, mineral, t, moving = false) {
  const jolt = moving && tick(t, 120) % 2 ? 1 : 0;
  const top = y - 13 - jolt;
  if (mineral) {
    for (let i = 0; i < 6; i += 1) { const px = x - 7 + i * 3; const ph = 2 + Math.floor(noise(i, 5) * 3); box(buf, px, top - ph, 3, ph + 1, mineral.gem[1]); dot(buf, px, top - ph, mineral.gem[2]); dot(buf, px + 2, top - 1, mineral.gem[0]); }
    if (tick(t + x * 7, 200) % 6 < 2) dot(buf, x - 5 + (tick(t, 200) % 9), top - 3, P.white);
  }
  box(buf, x - 9, top, 19, 9, P.slate);
  box(buf, x - 9, top, 19, 2, P.steel); box(buf, x - 9, top, 19, 1, P.fog);
  box(buf, x - 8, top + 8, 17, 1, P.iron);
  box(buf, x - 9, top + 2, 1, 7, P.steel); box(buf, x + 9, top + 2, 1, 7, P.iron);
  for (const px of [x - 4, x + 3]) box(buf, px, top + 2, 1, 6, P.iron);
  for (const px of [x - 6, x + 5]) { disc(buf, px, y - 2, 2, P.ink); dot(buf, px + (moving ? (tick(t, 90) % 2 ? 1 : -1) : 0), y - 2, P.steel); }
}

export function drip(buf, x, top, t, color = P.ice) {
  const cycle = (t + x * 211) % 2600;
  if (cycle < 900) { dot(buf, x, top + (cycle > 600 ? 1 : 0), color); return; }
  const fall = top + Math.floor(((cycle - 900) / 700) ** 2 * (FLOOR + 6 - top));
  if (fall < FLOOR + 6) { dot(buf, x, fall, color); dot(buf, x, fall - 1, color, 0.5); return; }
  const ring = Math.floor((cycle - 1600) / 150);
  if (ring < 4) { dot(buf, x - 1 - ring, FLOOR + 6, color, 0.8 - ring * 0.2); dot(buf, x + 1 + ring, FLOOR + 6, color, 0.8 - ring * 0.2); }
}

export function bat(buf, t, seed = 1, level = 18) {
  const span = W + 40;
  const x = ((t / 28 + seed * 77) % span) - 20;
  const y = level + Math.round(Math.sin(t / 260 + seed) * 4);
  const up = tick(t + seed * 50, 110) % 2;
  box(buf, x - 1, y, 3, 2, P.ink);
  dot(buf, x - 1, y - 1, P.ink); dot(buf, x + 1, y - 1, P.ink);
  line(buf, x - 2, y, x - 5, y + (up ? -2 : 2), P.ink); line(buf, x + 2, y, x + 5, y + (up ? -2 : 2), P.ink);
  dot(buf, x - 3, y + (up ? 0 : 1), P.ink); dot(buf, x + 3, y + (up ? 0 : 1), P.ink);
  dot(buf, x, y, P.red);
}

export function pile(buf, x, baseY, mineral, t = 0, size = 3) {
  for (let row = 0; row < size; row += 1) for (let i = 0; i < size - row; i += 1) {
    const px = x - (size - row) * 2 + i * 4 + row * 0;
    const py = baseY - 3 - row * 3;
    box(buf, px, py, 4, 3, mineral.gem[1]); box(buf, px, py, 3, 1, mineral.gem[2]); box(buf, px + 1, py + 2, 3, 1, mineral.gem[0]);
  }
  if (tick(t + x * 11, 170) % 8 < 2) dot(buf, x - size + (tick(t, 170) % (size * 2)), baseY - 4, P.white);
}

export function crate(buf, x, baseY, mineral) {
  box(buf, x, baseY - 9, 12, 9, P.wood); box(buf, x, baseY - 9, 12, 1, P.tan); box(buf, x, baseY - 1, 12, 1, P.brown);
  box(buf, x, baseY - 9, 1, 9, P.tan); box(buf, x + 11, baseY - 9, 1, 9, P.brown);
  line(buf, x + 1, baseY - 8, x + 10, baseY - 2, P.brown);
  if (mineral) for (let i = 0; i < 4; i += 1) { box(buf, x + 1 + i * 3, baseY - 11 - (i % 2), 2, 2 + (i % 2), mineral.gem[1]); dot(buf, x + 1 + i * 3, baseY - 11 - (i % 2), mineral.gem[2]); }
}

export function ladder(buf, x, top, bottom) {
  box(buf, x, top, 1, bottom - top, P.wood); box(buf, x + 6, top, 1, bottom - top, P.brown);
  for (let y = top + 2; y < bottom; y += 4) { box(buf, x + 1, y, 5, 1, P.tan); }
}

export function pool(buf, x, y, w, color = P.sky, t = 0) {
  for (let j = 0; j < 4; j += 1) { const inset = j === 0 || j === 3 ? 3 : 0; box(buf, x + inset, y + j, w - inset * 2, 1, color, 0.75); }
  box(buf, x + 3, y, w - 6, 1, P.white, 0.25);
  const shimmer = tick(t, 220) % (w - 8);
  box(buf, x + 4 + shimmer, y + 1, 3, 1, P.white, 0.7);
  box(buf, x + w - 8 - shimmer, y + 2, 2, 1, P.white, 0.4);
  checker(buf, x + 2, y + 3, w - 4, 1, P.ink, 0, 0.3);
}

export function dust(buf, t, color = P.cream, count = 10, seed = 1) {
  for (let i = 0; i < count; i += 1) {
    const x = (noise(i, seed + 90) * W + t / (90 + i * 7)) % W;
    const y = 12 + ((noise(i, seed + 91) * 40 + t / (300 + i * 20)) % (FLOOR - 14));
    dot(buf, x, y, color, 0.25 + noise(i, seed + 92) * 0.3);
  }
}
