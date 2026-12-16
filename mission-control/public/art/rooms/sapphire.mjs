import { H, P, W, box, checker, disc, dot, glow, line, noise, tick } from "../core.mjs";
import { MINERALS, REACH, bat, cavern, drip, ground, ore, seam, stalactite } from "../cavekit.mjs";

const sapphire = MINERALS.sapphire;
const DARK = "#060b1a";
const FAR = ["#12277a", "#2458c4", "#6fb4f6"];
const MID = ["#1d3fa8", "#41a6f6", "#c8f0ff"];
const PALE = ["#2a6fd8", "#7fd0ff", "#ffffff"];
const UNDER = ["#143a92", "#2260c0", "#4f9ae8"];
const CYAN = "#5fe0ff";
const WATER = ["#1c4c9e", "#163d86", "#102e6c", "#0b2152"];
const SHORE = 38;

function nearShore(x) {
  return 64 + Math.round(Math.sin(x / 11 + 1) * 1.6 + noise(x >> 2, 17) * 2);
}

function shard(buf, x, base, tall, wide, lean, tones) {
  const half = Math.floor(wide / 2);
  for (let j = 0; j < tall; j += 1) {
    const reach = Math.min(half, Math.floor(j * 0.75));
    const cx = x + Math.round((lean * (tall - j)) / tall);
    const y = base - tall + 1 + j;
    for (let i = -reach; i <= reach; i += 1) dot(buf, cx + i, y, i < 0 ? tones[1] : i === 0 ? (j < tall * 0.6 ? tones[2] : tones[1]) : tones[0]);
    if (reach > 1) { dot(buf, cx - reach, y, tones[2], 0.55); dot(buf, cx + reach, y, DARK, 0.35); }
    if (reach === half && j === Math.ceil(half / 0.75)) for (let i = -reach; i < 0; i += 1) dot(buf, cx + i, y, tones[2], 0.7);
  }
}

function twinkle(buf, x, y, t, seed, color = P.white) {
  const phase = tick(t + seed * 613, 150) % 17;
  if (phase > 3) return;
  dot(buf, x, y, color);
  if (phase === 1 || phase === 2) {
    dot(buf, x - 1, y, color, 0.6); dot(buf, x + 1, y, color, 0.6); dot(buf, x, y - 1, color, 0.6); dot(buf, x, y + 1, color, 0.6);
    if (phase === 1) { dot(buf, x - 2, y, color, 0.3); dot(buf, x + 2, y, color, 0.3); dot(buf, x, y - 2, color, 0.3); dot(buf, x, y + 2, color, 0.3); }
  }
}

function lake(buf, t) {
  for (let y = SHORE + 1; y < 69; y += 1) {
    const k = (y - SHORE - 1) / 7;
    const band = Math.min(3, Math.floor(k));
    if (y < 61) {
      box(buf, 0, y, W, 1, WATER[band]);
      if (k - band > 0.84 && band < 3) checker(buf, 0, y, W, 1, WATER[band + 1], y);
    } else for (let x = 0; x < W; x += 1) if (y < nearShore(x)) dot(buf, x, y, WATER[3]);
  }
  box(buf, 0, SHORE + 1, W, 1, "#4f9ae8", 0.55);
  box(buf, 0, SHORE + 2, W, 1, "#4f9ae8", 0.2);
  for (let j = 0; j < 14; j += 1) {
    const wob = Math.round(Math.sin(t / 260 + j * 0.8) * 1.5);
    box(buf, 52 + wob, SHORE + 3 + j, 8 - (j >> 2), 1, j % 3 === 0 ? P.white : "#9fdcff", 0.4 - j * 0.026);
  }
  for (let i = 0; i < 30; i += 1) {
    const y = SHORE + 3 + Math.floor(noise(i, 1) * 22);
    const long = 2 + Math.floor(noise(i, 3) * 4);
    const speed = (220 + i * 37) * (i % 2 ? 1 : -1);
    const x = (((noise(i, 2) * W + t / speed) % W) + W) % W;
    const a = 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(t / 500 + i * 1.3));
    box(buf, Math.round(x), y, long, 1, i % 3 === 0 ? "#c8f0ff" : "#4f9ae8", a);
  }
}

function shoreline(buf, t) {
  const f = tick(t, 420);
  for (let x = 0; x < W; x += 1) {
    const s = nearShore(x);
    dot(buf, x, s, "#5a7cc0");
    dot(buf, x, s + 1, "#3a5590", 0.8);
    dot(buf, x, s - 1, "#0b2152", 0.6);
    if (noise(x, f) > 0.8) dot(buf, x, s - 1, "#c8f0ff", 0.65);
    if (noise(x, f + 7) > 0.9) dot(buf, x, s - 2, "#7fd0ff", 0.4);
  }
  for (let x = 0; x < W; x += 1) {
    const lip = SHORE - Math.round(noise(x >> 1, 23) * 1.6);
    box(buf, x, lip, 1, SHORE + 1 - lip, "#0d1730");
    dot(buf, x, lip, "#31508c", 0.9);
  }
}

function waterfall(buf, x, top, t) {
  const wide = 12;
  box(buf, x - 2, top - 3, wide + 4, 4, DARK); box(buf, x - 1, top - 4, wide + 2, 1, DARK);
  box(buf, x - 3, top + 1, 2, 6, "#0d1730", 0.8); box(buf, x + wide + 1, top + 1, 2, 8, "#0d1730", 0.8);
  for (let i = 0; i < wide; i += 1) {
    const rim = i === 0 || i === wide - 1;
    const speed = 34 + (i % 3) * 9;
    const slide = t / speed;
    for (let y = top; y <= SHORE + 1; y += 1) {
      const run = noise(i, Math.floor((y - slide) / 4));
      const color = run > 0.72 ? P.white : run > 0.45 ? "#9fdcff" : rim ? "#2a6fd0" : i % 2 ? "#3f8fe4" : "#5fb0f4";
      dot(buf, x + i + (y > top + 20 && rim ? (i === 0 ? -1 : 1) : 0), y, color, rim ? 0.8 : 1);
    }
  }
  const f = tick(t, 110);
  for (let i = 0; i < 9; i += 1) {
    const fx = x - 3 + Math.floor(noise(i, f) * (wide + 6));
    const fy = SHORE - 1 + Math.floor(noise(i, f + 3) * 4);
    box(buf, fx, fy, 2 + (i % 2), 1 + (i % 2), P.white, 0.9);
  }
  box(buf, x - 2, SHORE + 2, wide + 4, 1, "#c8f0ff", 0.7);
  for (let k = 0; k < 3; k += 1) {
    const r = ((t / 95 + k * 9) % 27) + 4;
    const a = 0.75 * (1 - r / 31);
    for (let s = 0; s <= 16; s += 1) {
      const angle = (s / 16) * Math.PI;
      if ((s + k) % 4 === 3) continue;
      dot(buf, x + wide / 2 + Math.cos(angle) * r, SHORE + 3 + Math.sin(angle) * r * 0.36, "#c8f0ff", a);
    }
  }
  for (let i = 0; i < 9; i += 1) {
    const life = ((t + i * 470) % 4200) / 4200;
    const mx = x + wide / 2 + (noise(i, 31) - 0.5) * 22 + Math.sin(life * 4 + i) * 3 + (i % 2 ? 1 : -1) * life * 8;
    const my = SHORE - life * 12;
    const a = 0.5 * (1 - life);
    box(buf, Math.round(mx), Math.round(my), 3, 2, P.white, a);
    dot(buf, mx - 1, my + 1, P.white, a * 0.6); dot(buf, mx + 3, my, P.white, a * 0.6);
  }
  glow(buf, x + wide / 2, SHORE - 2, 16, "#9fdcff", 0.28);
  glow(buf, x + wide / 2, top + 12, 14, "#41a6f6", 0.14);
}

function shoreCluster(buf, x, t, size, seed) {
  shard(buf, x - 5, SHORE, Math.round(7 * size), 3, -2, FAR);
  shard(buf, x + 5, SHORE, Math.round(9 * size), 5, 2, FAR);
  shard(buf, x, SHORE, Math.round(14 * size), size > 1 ? 7 : 5, 0, MID);
  shard(buf, x - 2, SHORE, Math.round(6 * size), 3, -1, PALE);
  shard(buf, x + 3, SHORE, Math.round(5 * size), 3, 1, MID);
  const pulse = 0.5 + 0.5 * Math.sin(t / 800 + seed);
  glow(buf, x, SHORE - Math.round(6 * size), Math.round(11 * size), "#41a6f6", 0.2 + pulse * 0.14);
  twinkle(buf, x, SHORE - Math.round(14 * size) + 3, t, seed);
  twinkle(buf, x + 5, SHORE - Math.round(9 * size) + 2, t, seed + 4, CYAN);
  for (let j = 0; j < Math.round(7 * size); j += 1) {
    const wob = Math.round(Math.sin(t / 380 + j * 0.9 + seed) * 1.2);
    const a = 0.6 - j * (0.6 / (7 * size));
    dot(buf, x + wob, SHORE + 2 + j, "#7fd0ff", a);
    if (j < 4 * size) { dot(buf, x - 1 + wob, SHORE + 2 + j, "#41a6f6", a * 0.8); dot(buf, x + 5 + wob, SHORE + 2 + j, "#2458c4", a); }
  }
}

function sunken(buf, x, y, tall, t, seed) {
  const pulse = 0.5 + 0.5 * Math.sin(t / 700 + seed * 2);
  shard(buf, x - 3, y, tall - 3, 3, -1, UNDER);
  shard(buf, x + 3, y, tall - 2, 3, 1, UNDER);
  shard(buf, x, y, tall, 5, 0, UNDER);
  box(buf, x - 5, y - tall, 11, tall + 1, WATER[2], 0.3);
  const wob = Math.round(Math.sin(t / 450 + seed));
  box(buf, x - 3 + wob, y - tall + 2, 4, 1, "#7fd0ff", 0.35);
  box(buf, x - 1 - wob, y - Math.floor(tall / 2), 5, 1, "#7fd0ff", 0.25);
  glow(buf, x, y - tall / 2, tall + 5, CYAN, 0.18 + pulse * 0.2);
  dot(buf, x, y - tall + 1, "#c8f0ff", 0.4 + pulse * 0.5);
}

function boat(buf, x, y, t) {
  const bob = Math.round(Math.sin(t / 650) * 0.8);
  const by = y + bob;
  for (let j = 0; j < 6; j += 1) { const wob = Math.round(Math.sin(t / 300 + j) * 1); box(buf, x + 2 + j + wob, y + 7 + j, 20 - j * 2, 1, "#050f28", 0.65 - j * 0.1); }
  box(buf, x, by, 24, 1, "#e0b888");
  box(buf, x - 1, by - 1, 2, 1, "#e0b888"); box(buf, x + 23, by - 1, 2, 1, "#e0b888"); dot(buf, x + 24, by - 2, P.tan); dot(buf, x - 1, by - 2, P.tan);
  box(buf, x, by + 1, 24, 1, P.tan);
  box(buf, x + 1, by + 2, 22, 2, P.wood);
  box(buf, x + 2, by + 4, 20, 1, P.brown);
  box(buf, x + 4, by + 5, 16, 1, "#3b2519");
  for (let i = 0; i < 5; i += 1) dot(buf, x + 3 + i * 4, by + 3, P.brown);
  box(buf, x + 2, by + 2, 20, 1, "#a8744c");
  box(buf, x + 7, by - 1, 5, 1, P.brown); box(buf, x + 17, by - 1, 4, 1, P.brown);
  line(buf, x + 3, by - 6, x + 14, by, P.sand); box(buf, x + 1, by - 8, 3, 3, P.tan); dot(buf, x + 1, by - 8, P.cream);
  box(buf, x + 12, by - 3, 4, 3, MID[1]); box(buf, x + 12, by - 3, 2, 1, MID[2]); dot(buf, x + 15, by - 1, MID[0]); dot(buf, x + 14, by - 4, PALE[1]);
  for (let i = 0; i < 2; i += 1) {
    const r = (tick(t, 240) + i * 3) % 6;
    dot(buf, x - 2 - r, y + 7, "#c8f0ff", 0.7 - r * 0.1); dot(buf, x + 26 + r, y + 7, "#c8f0ff", 0.7 - r * 0.1);
  }
  box(buf, x + 1, y + 6, 22, 1, "#c8f0ff", 0.35);
  return by;
}

function jetty(buf, t) {
  const y = 44;
  for (const px of [121, 136, 151]) {
    box(buf, px, y - 5, 2, 12, P.brown); dot(buf, px, y - 5, P.tan); box(buf, px, y - 5, 1, 12, P.wood);
    for (let j = 0; j < 6; j += 1) dot(buf, px + Math.round(Math.sin(t / 330 + j + px) * 1), y + 8 + j, "#071634", 0.6 - j * 0.09);
    dot(buf, px - 1, y + 7, "#c8f0ff", 0.5); dot(buf, px + 2, y + 7, "#c8f0ff", 0.5);
  }
  box(buf, 118, y, 42, 1, P.tan); box(buf, 118, y + 1, 42, 1, P.wood); box(buf, 118, y + 2, 42, 1, P.brown);
  for (let x = 120; x < W; x += 5) dot(buf, x, y, P.brown);
  box(buf, 118, y + 3, 42, 1, "#071634", 0.5);
  line(buf, 122, y + 3, 135, y + 6, "#3b2519"); line(buf, 137, y + 3, 150, y + 6, "#3b2519");
  box(buf, 121, y - 12, 2, 7, P.brown); box(buf, 121, y - 12, 5, 1, P.brown);
  const sway = Math.round(Math.sin(t / 900) * 0.7);
  dot(buf, 125, y - 11, P.iron);
  box(buf, 123 + sway, y - 10, 5, 1, P.iron); box(buf, 123 + sway, y - 9, 5, 4, P.amber); box(buf, 124 + sway, y - 8, 3, 2, noise(tick(t, 120), 2) > 0.3 ? P.cream : P.gold); box(buf, 123 + sway, y - 5, 5, 1, P.iron);
  const flick = 0.85 + noise(tick(t, 120), 5) * 0.3;
  glow(buf, 125 + sway, y - 7, 17, P.gold, 0.3 * flick);
  glow(buf, 125 + sway, y - 7, 6, P.cream, 0.35 * flick);
  for (let j = 0; j < 7; j += 1) dot(buf, 125 + Math.round(Math.sin(t / 300 + j) * 1.3), y + 5 + j, P.gold, 0.5 - j * 0.06);
  box(buf, 141, y - 6, 7, 6, P.wood); box(buf, 141, y - 6, 7, 1, P.tan); box(buf, 147, y - 6, 1, 6, P.brown); box(buf, 142, y - 8, 2, 2, MID[1]); dot(buf, 142, y - 8, MID[2]); box(buf, 145, y - 9, 2, 3, PALE[1]); dot(buf, 145, y - 9, P.white);
  disc(buf, 155, y - 2, 2, P.sand); dot(buf, 155, y - 2, P.brown); box(buf, 153, y - 1, 5, 1, P.tan);
  line(buf, 132, y - 1, 139, y - 14, P.wood); dot(buf, 139, y - 14, P.tan);
  const dip = (t % 5200) < 500 ? 1 : 0;
  const fx = 114;
  line(buf, 139, y - 14, 128, y - 16, P.tan);
  line(buf, 128, y - 16, fx + 1, y + 11 + dip, "#c8d8f0", 0.5);
  box(buf, fx, y + 11 + dip, 2, 2, P.red); dot(buf, fx, y + 10 + dip, P.white);
  if (dip) { dot(buf, fx - 2, y + 13, "#c8f0ff", 0.8); dot(buf, fx + 3, y + 13, "#c8f0ff", 0.8); }
  else { const r = Math.floor(((t % 5200) - 500) / 260); if (r < 5) { dot(buf, fx - 2 - r, y + 13, "#c8f0ff", 0.7 - r * 0.14); dot(buf, fx + 3 + r, y + 13, "#c8f0ff", 0.7 - r * 0.14); } }
}

function stones(buf, t) {
  const f = tick(t, 500);
  for (const [x, y, w] of [[69, 61, 9], [73, 56, 7], [77, 51, 6], [80, 47, 5], [82, 43, 4], [83, 41, 3]]) {
    box(buf, x + 1, y + 2, w, 1, "#071634", 0.55);
    box(buf, x, y, w, 2, "#3a5590"); box(buf, x + 1, y - 1, w - 2, 1, "#5a7cc0");
    dot(buf, x + 1, y - 1, "#9fc0f0"); dot(buf, x + w - 1, y + 1, "#22386a");
    if (noise(x, f) > 0.5) { dot(buf, x - 1, y + 1, "#c8f0ff", 0.6); dot(buf, x + w, y + 1, "#c8f0ff", 0.5); }
  }
}

function tunnel(buf, x, t) {
  for (let j = 0; j < 12; j += 1) {
    const half = j < 4 ? 2 + j : 5;
    box(buf, x - half, SHORE - 12 + j, half * 2 + 1, 1, "#050a18");
  }
  for (let j = 0; j < 12; j += 1) { const half = j < 4 ? 2 + j : 5; dot(buf, x - half - 1, SHORE - 12 + j, "#35589a", 0.8); dot(buf, x + half + 1, SHORE - 12 + j, "#101c3c"); }
  const pulse = 0.5 + 0.5 * Math.sin(t / 1300);
  glow(buf, x, SHORE - 4, 6, CYAN, 0.16 + pulse * 0.14);
  dot(buf, x - 1, SHORE - 6, CYAN, 0.4 + pulse * 0.5); dot(buf, x + 2, SHORE - 8, CYAN, 0.9 - pulse * 0.5); dot(buf, x + 1, SHORE - 3, "#c8f0ff", pulse);
  box(buf, x - 3, SHORE - 1, 7, 1, "#22386a");
}

function worms(buf, t) {
  for (let i = 0; i < 19; i += 1) {
    const x = Math.round(5 + i * 8.3 + noise(i, 41) * 5);
    if (x > 46 && x < 68) continue;
    const top = 8 + Math.floor(noise(i, 42) * 4);
    const long = 5 + Math.floor(noise(i, 43) * 15);
    const sway = Math.sin(t / 1500 + i);
    for (let j = 0; j < long; j += 1) {
      const px = x + Math.round((sway * j) / 14);
      if (j % 2 === 0) { dot(buf, px, top + j, "#2f78b8", 0.5); continue; }
      const beat = 0.5 + 0.5 * Math.sin(t / (260 + (i % 5) * 60) - j * 0.7 + i * 2);
      dot(buf, px, top + j, beat > 0.8 ? P.white : beat > 0.4 ? "#8ff0ff" : "#3fb0d8", 0.45 + beat * 0.55);
    }
    const tipX = x + Math.round((sway * long) / 14);
    const glowBeat = 0.5 + 0.5 * Math.sin(t / 700 + i * 1.7);
    dot(buf, tipX, top + long, "#c8ffff");
    glow(buf, tipX, top + long, 4, CYAN, 0.2 + glowBeat * 0.3);
    if (i % 2 === 0) dot(buf, tipX + Math.round(Math.sin(t / 400 + i)), SHORE + 3 + Math.floor((SHORE - top - long) * 0.25), CYAN, 0.25 + glowBeat * 0.35);
  }
}

function fish(buf, t, i) {
  const lap = 150 + i * 20;
  const way = i % 2 ? 1 : -1;
  const along = ((t / (70 + i * 23) + i * 61) % lap);
  const x = way > 0 ? along - 10 : W + 10 - along;
  const y = 45 + i * 5 + Math.round(Math.sin(t / 900 + i * 2) * 1.5);
  if (y >= nearShore(Math.max(0, Math.min(W - 1, Math.round(x)))) - 1) return;
  const flick = tick(t, 180) % 2;
  box(buf, Math.round(x) - 2, y, 4, 1, "#d8e8ff", 0.6);
  dot(buf, x, y - 1, "#d8e8ff", 0.35); dot(buf, x - way * 3, y + (flick ? 1 : -1), "#d8e8ff", 0.5); dot(buf, x + way * 2, y, P.white, 0.8);
  const cycle = (t + i * 1700) % 6400;
  if (cycle < 1500) {
    const r = 1 + Math.floor(cycle / 250);
    const a = 0.7 * (1 - cycle / 1500);
    dot(buf, x - r - 1, y - 2, "#c8f0ff", a); dot(buf, x + r + 1, y - 2, "#c8f0ff", a);
    box(buf, Math.round(x) - r + 1, y - 3, Math.max(1, r * 2 - 2), 1, "#c8f0ff", a * 0.6);
    box(buf, Math.round(x) - r + 1, y - 1, Math.max(1, r * 2 - 2), 1, "#c8f0ff", a * 0.4);
  }
}

function blueOre(buf, x, y, t, flip) {
  ore(buf, x, y, sapphire, t, flip);
  const cx = x + (flip ? -REACH : REACH);
  const top = y - 24;
  shard(buf, cx - 5, top + 6, 8, 5, -2, FAR);
  shard(buf, cx + 5, top + 6, 10, 5, 2, MID);
  shard(buf, cx, top + 7, 13, 7, 0, MID);
  shard(buf, cx - 3, top + 15, 8, 5, -1, PALE);
  shard(buf, cx + 3, top + 18, 9, 5, 1, MID);
  shard(buf, cx - 2, top + 22, 6, 3, 0, FAR);
  twinkle(buf, cx, top - 3, t, x);
  twinkle(buf, cx + 4, top + 10, t, x + 3, CYAN);
  twinkle(buf, cx - 4, top + 9, t, x + 6);
  glow(buf, cx, top + 6, 13, MID[1], 0.2);
}

export default {
  name: "sapphire",
  title: "Sapphire grotto",
  mineral: "Sapphire",
  door: { side: "right", y: 77 },
  stations: [
    { x: 16, y: 76, pose: "mine" },
    { x: 126, y: 76, pose: "mine", flip: true },
    { x: 60, y: 76, pose: "mine", flip: true },
    { x: 82, y: 76, pose: "mine" },
    { x: 144, y: 77, pose: "act" },
  ],
  back(buf, t) {
    cavern(buf, sapphire, { seed: 14, ceiling: 8 });
    box(buf, 0, 0, W, SHORE, "#0a1430", 0.25);
    seam(buf, 4, 20, 34, sapphire, t, 0.2);
    seam(buf, 96, 16, 40, sapphire, t, -0.08);
    seam(buf, 126, 28, 30, sapphire, t, 0.1);
    for (const [x, top, long, wide] of [[14, 8, 12, 7], [36, 9, 7, 5], [72, 9, 6, 5], [94, 8, 15, 7], [118, 9, 6, 5], [150, 8, 13, 7]]) stalactite(buf, x, top, long, sapphire, wide);
    shard(buf, 30, 30, 6, 3, -2, FAR); shard(buf, 34, 31, 5, 3, 1, MID); shard(buf, 110, 27, 6, 3, 2, FAR); shard(buf, 106, 28, 5, 3, -1, MID);
    tunnel(buf, 86, t);
    waterfall(buf, 50, 10, t);
    ground(buf, sapphire, { seed: 14 });
    lake(buf, t);
    shoreCluster(buf, 9, t, 1.5, 1);
    shoreCluster(buf, 28, t, 0.9, 2);
    shoreCluster(buf, 74, t, 0.8, 3);
    shoreCluster(buf, 146, t, 1.2, 4);
    shoreCluster(buf, 103, t, 0.7, 5);
    shoreline(buf, t);
    sunken(buf, 24, 56, 9, t, 1);
    sunken(buf, 50, 60, 8, t, 2);
    sunken(buf, 98, 59, 10, t, 3);
    sunken(buf, 138, 61, 8, t, 4);
    sunken(buf, 116, 52, 6, t, 5);
    stones(buf, t);
    for (let i = 0; i < 4; i += 1) fish(buf, t, i);
    jetty(buf, t);
    const by = boat(buf, 86, 43, t);
    line(buf, 111, by - 1, 121, 42, P.sand); dot(buf, 116, by + 1, P.sand);
    worms(buf, t);
    for (let i = 0; i < 5; i += 1) box(buf, 0, SHORE - 1 + i, W, 1, P.white, 0.05 - Math.abs(i - 2) * 0.012);
    for (const [x, tall, tones] of [[4, 7, MID], [8, 4, PALE], [70, 5, MID], [152, 8, MID], [156, 5, FAR], [47, 4, FAR]]) shard(buf, x, nearShore(x) + 2, tall, 3, x % 2 ? 1 : -1, tones);
    blueOre(buf, 16, 76, t, false);
    blueOre(buf, 82, 76, t, false);
    drip(buf, 94, 24, t, "#c8f0ff");
    drip(buf, 14, 21, t, "#7fd0ff");
    bat(buf, t, 7, 14);
    box(buf, 0, 0, W, 4, P.ink, 0.35);
    box(buf, 0, H - 4, W, 4, P.ink, 0.3);
    box(buf, 0, 0, 6, H, P.ink, 0.25); box(buf, W - 6, 0, 6, H, P.ink, 0.25);
  },
  front(buf, t) {
    for (let x = 0; x < 22; x += 1) {
      const tall = Math.round(9 - x * 0.4 + noise(x >> 1, 61) * 2.4);
      box(buf, x, H - tall, 1, tall, DARK);
      dot(buf, x, H - tall, MID[1], 0.45);
    }
    for (let x = 0; x < 14; x += 1) {
      const tall = Math.round(5 - x * 0.36 + noise(x >> 1, 62) * 2);
      box(buf, W - 1 - x, H - tall, 1, tall, DARK);
      dot(buf, W - 1 - x, H - tall, MID[1], 0.45);
    }
    for (let x = 0; x < 16; x += 1) {
      const drop = Math.round(8 - x * 0.5 + noise(x >> 1, 63) * 2);
      box(buf, x, 0, 1, drop, DARK);
    }
    shard(buf, 4, H - 7, 9, 5, -1, MID); shard(buf, 9, H - 6, 6, 3, 1, PALE);
    twinkle(buf, 4, H - 14, t, 55);
    for (let i = 0; i < 6; i += 1) {
      const x = (noise(i, 71) * W + t / (150 + i * 30)) % W;
      const y = H - 3 - noise(i, 72) * 5 + Math.sin(t / 900 + i);
      box(buf, Math.round(x), Math.round(y), 4, 1, P.white, 0.1);
    }
    for (let i = 0; i < 7; i += 1) {
      const x = (noise(i, 81) * W + Math.sin(t / 1300 + i) * 4) % W;
      const y = 60 - ((noise(i, 82) * 50 + t / (240 + i * 31)) % 50);
      dot(buf, x, y, i % 2 ? CYAN : P.white, 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(t / 230 + i * 2)));
    }
  },
};
