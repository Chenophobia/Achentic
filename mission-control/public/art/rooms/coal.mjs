import { H, P, W, box, checker, disc, dot, glow, line, noise, text, tick } from "../core.mjs";
import { FLOOR, MINERALS, REACH, bat, cart, cavern, drip, ground, lantern, ore, rails, stalactite, stalagmite } from "../cavekit.mjs";

const coal = MINERALS.coal;
const [JET, PITCH, SHEEN] = coal.gem;
const SKY = ["#090c24", "#0f1538", "#17204e", "#213066", "#2d4284", "#4662a8"];
const SNOW = "#8fa4d8";
const SNOW_LIT = "#e6eeff";
const SNOW_DIM = "#6076b4";
const MOON = "#f4f1d6";
const FIRE_X = 89;

function inMouth(x, y) {
  return x >= 6 && x <= 46 && y >= 11 && y < 58;
}

function pine(buf, x, base, tall) {
  for (let j = 0; j < tall; j += 1) {
    const tier = j % 4;
    const half = Math.floor(j * 0.2 + tier * 0.75);
    const y = base - tall + j;
    for (let i = -half; i <= half; i += 1) if (inMouth(x + i, y)) dot(buf, x + i, y, i > 0 && tier < 2 ? "#16224a" : "#0a1024");
    if (tier === 3 && half > 0) for (let i = -half; i <= 0; i += 1) if (inMouth(x + i, y)) dot(buf, x + i, y, i === -half ? SNOW_LIT : SNOW, i === -half ? 0.95 : 0.75);
    if (tier === 0 && j > 0 && inMouth(x + half + 1, y)) dot(buf, x + half + 1, y, "#4a62a8", 0.9);
    if (j === 0 && inMouth(x, y - 1)) dot(buf, x, y - 1, SNOW, 0.9);
  }
  if (inMouth(x, base)) box(buf, x, base, 1, 2, "#0a1024");
}

function night(buf, t) {
  for (let y = 11; y < 50; y += 1) {
    const band = Math.min(5, Math.floor((y - 11) / 7));
    box(buf, 6, y, 41, 1, SKY[band]);
    if ((y - 11) % 7 === 6 && band < 5) checker(buf, 6, y, 41, 1, SKY[band + 1], y);
  }
  for (let i = 0; i < 26; i += 1) {
    const x = 6 + Math.floor(noise(i, 11) * 41);
    const y = 11 + Math.floor(noise(i, 12) * 30);
    const phase = tick(t + i * 370, 240) % 11;
    if (phase === 0) continue;
    if (phase === 1 && i % 3 === 0) {
      dot(buf, x, y, P.white);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMouth(x + dx, y + dy)) dot(buf, x + dx, y + dy, P.ice, 0.5);
    } else dot(buf, x, y, i % 4 === 0 ? P.cream : P.ice, 0.45 + noise(i, 13) * 0.5);
  }
  const streak = t % 9400;
  if (streak < 420) {
    const k = streak / 420;
    const sx = 10 + k * 22;
    const sy = 13 + k * 9;
    for (let i = 0; i < 5; i += 1) if (inMouth(Math.round(sx - i), Math.round(sy - i * 0.4))) dot(buf, sx - i, sy - i * 0.4, P.white, 1 - i * 0.2);
  }
  for (let j = -15; j <= 15; j += 1) for (let i = -15; i <= 15; i += 1) {
    const far = Math.sqrt(i * i + j * j) / 15;
    if (far < 1 && inMouth(29 + i, 22 + j)) dot(buf, 29 + i, 22 + j, "#8fa8ee", 0.42 * (1 - far) * (1 - far));
  }
  disc(buf, 29, 22, 5, MOON);
  disc(buf, 28, 21, 3, "#fffdf0");
  dot(buf, 31, 20, "#cfceb6"); dot(buf, 27, 24, "#cfceb6"); box(buf, 30, 24, 2, 1, "#cfceb6"); dot(buf, 26, 21, "#dddcc4"); dot(buf, 32, 23, "#cfceb6");
  const cloud = Math.floor((t / 420) % 70) - 14;
  for (let i = 0; i < 12; i += 1) {
    if (inMouth(6 + cloud + i, 27)) dot(buf, 6 + cloud + i, 27, "#3a4f92", 0.75);
    if (i > 2 && i < 10 && inMouth(6 + cloud + i, 26)) dot(buf, 6 + cloud + i, 26, "#4b63ac", 0.7);
  }
  for (let x = 6; x <= 46; x += 1) {
    const far = Math.round(4 + Math.abs(((x + 3) % 17) - 8.5) * -1.1 + 9.5 + Math.sin(x / 2.1) * 0.8);
    box(buf, x, 50 - far, 1, far, "#253370");
    if (far >= 9) { box(buf, x, 50 - far, 1, far - 8, "#c4d0f2"); dot(buf, x, 50 - far + (far - 8), "#7f93cc", 0.8); }
    const near = Math.round(3 + Math.sin(x / 4 + 3) * 1.6);
    box(buf, x, 50 - near, 1, near, "#141c44");
  }
  for (let x = 6; x <= 46; x += 1) {
    const top = 49 + Math.round(Math.sin(x / 7 + 0.5) * 1.1);
    box(buf, x, top, 1, 60 - top, SNOW);
    dot(buf, x, top, SNOW_LIT);
    dot(buf, x, top + 1, "#bccbf0");
    if (noise(x, 31) > 0.7) dot(buf, x, top + 3 + Math.floor(noise(x, 32) * 4), SNOW_DIM, 0.7);
  }
  for (let i = 0; i < 6; i += 1) { dot(buf, 20 + i * 2 + (i % 2), 51 + i, SNOW_DIM); dot(buf, 23 + i * 2 + (i % 2), 51 + i, SNOW_DIM, 0.7); }
  pine(buf, 9, 51, 24);
  pine(buf, 16, 52, 13);
  pine(buf, 38, 51, 11);
  pine(buf, 44, 52, 27);
  if (tick(t, 150) % 31 > 1) { dot(buf, 42, 37, P.gold); dot(buf, 44, 37, P.gold); }
  box(buf, 41, 38, 5, 1, "#1d274f", 0.9);
  for (let i = 0; i < 18; i += 1) {
    const x = 6 + ((noise(i, 21) * 41 + Math.sin(t / 700 + i) * 2 + t / (500 + i * 40)) % 41);
    const y = 11 + ((noise(i, 22) * 47 + t / (55 + i * 8)) % 47);
    if (inMouth(Math.round(x), Math.round(y))) dot(buf, x, y, P.white, i % 3 === 0 ? 0.95 : 0.55);
  }
}

function coalSeam(buf, x, y, length, slope, thick, t) {
  for (let i = 0; i < length; i += 1) {
    const edge = Math.min(1, i / 5, (length - 1 - i) / 5);
    const tall = Math.max(1, Math.round((thick + noise(i >> 1, x + y) * 2) * edge));
    const sy = y + Math.round(i * slope + Math.sin(i / 4 + x) * 1.4);
    box(buf, x + i, sy - 1, 1, 1, coal.rock[0], 0.8);
    box(buf, x + i, sy, 1, tall, JET);
    if (noise(i, y) > 0.45) dot(buf, x + i, sy, PITCH);
    if (i % 5 === 2 && tall > 2) { dot(buf, x + i, sy + 1, SHEEN); dot(buf, x + i + 1, sy + 2, SHEEN, 0.6); }
    if (i % 7 === 5 && tall > 3) box(buf, x + i, sy + 1, 1, tall - 2, PITCH);
    dot(buf, x + i, sy + tall, coal.rock[2], 0.55);
  }
  const at = tick(t + x * 31, 190) % (length + 14);
  if (at > 3 && at < length - 3) {
    const sy = y + Math.round(at * slope + Math.sin(at / 4 + x) * 1.4) + 1;
    dot(buf, x + at, sy, P.white); dot(buf, x + at + 1, sy, P.ice, 0.6); dot(buf, x + at, sy - 1, P.ice, 0.5);
  }
}

function frameSet(buf, t) {
  for (const px of [2, 47]) {
    box(buf, px, 10, 4, FLOOR - 7, P.wood);
    box(buf, px, 10, 1, FLOOR - 7, P.tan);
    box(buf, px + 3, 10, 1, FLOOR - 7, P.brown);
    for (let y = 15; y < FLOOR; y += 8) box(buf, px + 1, y, 2, 1, P.brown);
  }
  box(buf, 5, 10, 1, FLOOR - 7, "#7f93cc", 0.55);
  box(buf, 47, 10, 1, FLOOR - 7, "#7f93cc", 0.7);
  box(buf, 50, 10, 1, FLOOR - 7, P.orange, 0.45);
  box(buf, 0, 6, 56, 5, P.wood);
  box(buf, 0, 6, 56, 1, P.tan);
  box(buf, 0, 10, 56, 1, P.brown);
  for (let x = 3; x < 56; x += 9) box(buf, x, 8, 4, 1, P.brown, 0.7);
  for (const px of [3, 49]) { dot(buf, px, 8, P.steel); dot(buf, px + 1, 8, P.iron); }
  for (let i = 0; i < 2; i += 1) { line(buf, 6, 18 + i, 13 + i, 11, P.wood); line(buf, 46, 18 + i, 39 - i, 11, P.wood); }
  line(buf, 6, 17, 12, 11, "#7f93cc", 0.5); line(buf, 46, 17, 40, 11, P.brown);
  for (const [x, long] of [[15, 2], [18, 3], [22, 1], [26, 2], [33, 3], [36, 1]]) { box(buf, x, 11, 1, long, P.ice); dot(buf, x, 11, P.white); }
  drip(buf, 18, 14, t, P.ice);
  box(buf, 6, 5, 44, 1, SNOW_LIT, 0.9);
  box(buf, 9, 4, 30, 1, SNOW_LIT, 0.8);
}

function hangingSign(buf, t) {
  const sway = Math.round(Math.sin(t / 850) * 1.3);
  box(buf, 51, 15, 23, 1, P.iron); dot(buf, 73, 15, P.steel); dot(buf, 73, 14, P.steel);
  line(buf, 51, 21, 57, 16, P.iron);
  line(buf, 56, 16, 56 + sway, 20, P.steel); line(buf, 70, 16, 70 + sway, 20, P.steel);
  const x = 53 + sway;
  box(buf, x, 20, 21, 9, P.brown);
  box(buf, x + 1, 21, 19, 7, P.wood);
  box(buf, x + 1, 21, 19, 1, P.tan);
  text(buf, x + 3, 22, "COAL", P.cream);
  dot(buf, x + 1, 27, P.iron); dot(buf, x + 19, 27, P.iron);
  box(buf, x + 20, 21, 1, 7, P.orange, 0.5);
}

function cage(buf, x, y, t) {
  const sway = Math.round(Math.sin(t / 1300 + 2) * 0.8);
  line(buf, x, y - 5, x + sway, y, P.iron);
  const cx = x + sway;
  const wire = "#b8892e";
  box(buf, cx - 1, y, 3, 1, wire); box(buf, cx - 3, y + 1, 7, 1, wire); box(buf, cx - 4, y + 2, 9, 1, wire);
  box(buf, cx - 4, y + 3, 9, 8, "#17151f", 0.55);
  for (let i = -4; i <= 4; i += 2) box(buf, cx + i, y + 3, 1, 8, wire);
  box(buf, cx - 5, y + 11, 11, 2, P.brown); box(buf, cx - 5, y + 11, 11, 1, P.amber);
  box(buf, cx - 3, y + 9, 7, 1, P.wood);
  const beat = tick(t, 220) % 20;
  const hop = beat === 3 || beat === 4 || beat === 11 ? 1 : 0;
  const left = tick(t, 4400) % 2 === 0;
  const by = y + 6 - hop;
  box(buf, cx - 1, by, 3, 3, P.gold);
  box(buf, cx - 1, by + 2, 3, 1, P.amber);
  box(buf, cx + (left ? -1 : 0), by - 2, 2, 2, "#ffe58a");
  dot(buf, cx + (left ? -2 : 2), by - 1, P.orange);
  dot(buf, cx + (left ? -1 : 1), by - 2, P.ink);
  dot(buf, cx + (left ? 2 : -2), by + 1, P.amber);
  const sing = (t + 900) % 5200;
  if (sing < 1500) {
    const k = sing / 1500;
    const nx = cx + (left ? -7 : 7) + Math.round(Math.sin(k * 6) * 1);
    const ny = y + 4 - Math.round(k * 7);
    dot(buf, nx, ny, P.cream, 1 - k * 0.6); dot(buf, nx + 1, ny - 1, P.cream, 1 - k * 0.6); dot(buf, nx + 1, ny - 2, P.cream, 1 - k * 0.6); dot(buf, nx + 2, ny - 2, P.cream, 0.8 - k * 0.6);
  }
}

function timeClock(buf, x, y, t) {
  box(buf, x - 5, y - 6, 11, 19, P.brown);
  box(buf, x - 4, y - 5, 9, 17, P.wood);
  box(buf, x - 4, y - 5, 1, 17, P.tan);
  box(buf, x - 3, y - 8, 7, 2, P.brown); box(buf, x - 1, y - 9, 3, 1, P.wood);
  disc(buf, x, y, 3, P.ink); disc(buf, x, y - 0, 2, P.cream);
  box(buf, x - 3, y - 1, 7, 3, P.cream); box(buf, x - 1, y - 3, 3, 7, P.cream);
  dot(buf, x, y - 3, P.slate); dot(buf, x + 3, y, P.slate); dot(buf, x, y + 3, P.slate); dot(buf, x - 3, y, P.slate);
  const turn = (t / 9000) * Math.PI * 2;
  line(buf, x, y, x + Math.round(Math.sin(turn) * 3), y - Math.round(Math.cos(turn) * 3), P.red);
  line(buf, x, y, x + Math.round(Math.sin(turn / 12 + 1) * 2), y - Math.round(Math.cos(turn / 12 + 1) * 2), P.ink);
  box(buf, x - 3, y + 5, 7, 6, P.ink);
  const swing = [-2, -1, 0, 1, 2, 1, 0, -1][tick(t, 190) % 8];
  line(buf, x, y + 5, x + swing, y + 9, P.amber);
  dot(buf, x + swing, y + 9, P.gold); dot(buf, x + swing, y + 10, P.gold);
  box(buf, x + 5, y - 5, 1, 17, P.orange, 0.35);
}

function pickRack(buf, x, y, t) {
  box(buf, x, y, 45, 3, P.wood); box(buf, x, y, 45, 1, P.tan); box(buf, x, y + 2, 45, 1, P.brown);
  box(buf, x + 1, y + 3, 43, 1, P.ink, 0.35);
  for (const px of [x + 2, x + 42]) dot(buf, px, y + 1, P.steel);
  const pick = (px) => {
    box(buf, px, y + 3, 2, 2, P.iron);
    box(buf, px, y + 5, 1, 15, P.tan); box(buf, px + 1, y + 5, 1, 15, P.wood);
    box(buf, px - 3, y + 5, 8, 2, P.steel); box(buf, px - 3, y + 5, 8, 1, P.fog);
    box(buf, px - 5, y + 6, 2, 2, P.steel); box(buf, px + 5, y + 6, 2, 2, P.slate);
    dot(buf, px - 6, y + 8, P.fog); dot(buf, px - 6, y + 9, P.steel); dot(buf, px + 7, y + 8, P.steel); dot(buf, px + 7, y + 9, P.slate);
    dot(buf, px, y + 19, P.brown); dot(buf, px + 1, y + 19, P.brown);
  };
  const helmet = (px, color, dark) => {
    box(buf, px, y + 3, 1, 2, P.iron);
    box(buf, px - 2, y + 5, 5, 1, color); box(buf, px - 3, y + 6, 7, 3, color);
    box(buf, px - 3, y + 8, 7, 1, dark); box(buf, px - 4, y + 9, 9, 1, dark);
    box(buf, px - 2, y + 6, 2, 1, P.white, 0.6);
    const lit = tick(t + px * 91, 230) % 17 < 12;
    box(buf, px - 1, y + 7, 2, 2, lit ? P.cream : P.amber);
    if (lit) glow(buf, px, y + 8, 4, P.gold, 0.3);
  };
  pick(x + 8);
  helmet(x + 19, P.gold, P.amber);
  pick(x + 30);
  helmet(x + 40, P.coral, P.red);
}

function shovel(buf, x, y) {
  line(buf, x, y, x + 4, y - 17, P.tan);
  line(buf, x + 1, y, x + 5, y - 17, P.wood);
  box(buf, x + 3, y - 19, 4, 2, P.brown);
  box(buf, x - 2, y - 1, 5, 4, P.steel); box(buf, x - 2, y - 1, 1, 4, P.fog); box(buf, x - 1, y + 3, 3, 1, P.slate);
  box(buf, x + 7, y - 3, 6, 6, P.slate); box(buf, x + 7, y - 3, 6, 1, P.fog); box(buf, x + 12, y - 2, 1, 5, P.iron);
  line(buf, x + 7, y - 4, x + 9, y - 7, P.iron); line(buf, x + 12, y - 4, x + 10, y - 7, P.iron);
  box(buf, x + 8, y - 4, 4, 1, JET); dot(buf, x + 9, y - 5, PITCH);
}

function mound(buf, x, top, t) {
  const rows = [[5, 0], [9, 1], [13, 2], [17, 3], [17, 4]];
  for (const [wide, j] of rows) {
    const left = x - Math.floor(wide / 2);
    box(buf, left, top - 5 + j, wide, 1, PITCH);
    for (let i = 0; i < wide; i += 1) {
      const pick = noise(left + i, j + x);
      if (pick > 0.62) dot(buf, left + i, top - 5 + j, JET);
      else if (pick < 0.16) dot(buf, left + i, top - 5 + j, SHEEN);
    }
    dot(buf, left, top - 5 + j, SHEEN);
  }
  dot(buf, x - 1, top - 6, PITCH); dot(buf, x + 3, top - 5, JET);
  const blink = tick(t + x * 43, 210) % 13;
  if (blink < 2) { dot(buf, x - 4 + blink * 5, top - 3, P.white); dot(buf, x - 3 + blink * 5, top - 3, P.ice, 0.6); }
}

function brazier(buf, x, base, t) {
  const f = tick(t, 95);
  line(buf, x - 5, base, x - 3, base - 7, P.iron); line(buf, x + 5, base, x + 3, base - 7, P.iron); line(buf, x, base, x, base - 6, P.ink);
  box(buf, x - 4, base - 3, 9, 1, P.iron);
  box(buf, x - 5, base - 10, 11, 4, P.iron);
  box(buf, x - 6, base - 11, 13, 1, P.slate);
  box(buf, x - 4, base - 6, 9, 1, P.ink);
  for (let i = 0; i < 5; i += 1) dot(buf, x - 4 + i * 2, base - 8, noise(f, i) > 0.4 ? P.orange : P.red);
  for (let i = 0; i < 4; i += 1) dot(buf, x - 3 + i * 2, base - 9, noise(f, i + 9) > 0.5 ? P.gold : P.orange);
  for (let i = -4; i <= 4; i += 1) dot(buf, x + i, base - 12, noise(f, i + 20) > 0.5 ? P.amber : P.red);
  for (let i = -1; i <= 1; i += 1) {
    const tall = 6 + Math.floor(noise(f, i + 30) * 6) - Math.abs(i) * 2;
    const fx = x + i * 3 + Math.round(noise(f, i + 40) * 1.4 - 0.7);
    box(buf, fx - 1, base - 12 - tall, 3, tall, P.orange);
    box(buf, fx, base - 13 - tall, 1, 2, P.orange);
    box(buf, fx, base - 11 - tall, 1, tall - 1, P.gold);
    if (tall > 4) dot(buf, fx, base - 13, P.cream);
    dot(buf, fx - 1, base - 12 - tall, P.red, 0.8);
  }
  box(buf, x - 1, base - 15, 3, 3, P.gold); box(buf, x, base - 14, 1, 2, P.cream);
  for (let i = 0; i < 9; i += 1) {
    const life = ((t + i * 517) % 2300) / 2300;
    const ex = x + Math.sin(life * 7 + i * 2) * (2 + life * 4) + (i % 3) - 1;
    const ey = base - 16 - life * 34;
    dot(buf, ex, ey, life < 0.35 ? P.gold : life < 0.7 ? P.orange : P.red, 1 - life * 0.9);
  }
  for (let i = 0; i < 4; i += 1) {
    const life = ((t + i * 900) % 3600) / 3600;
    dot(buf, x - 1 + Math.sin(life * 5 + i) * 3, base - 22 - life * 26, P.fog, 0.22 * (1 - life));
    dot(buf, x + Math.sin(life * 5 + i) * 3, base - 23 - life * 26, P.fog, 0.16 * (1 - life));
  }
  const flick = 0.82 + noise(f, 3) * 0.3;
  glow(buf, x, base - 12, 38, P.orange, 0.3 * flick);
  glow(buf, x, base - 13, 14, P.gold, 0.4 * flick);
  for (let i = 0; i < 26; i += 1) dot(buf, x - 13 + i, base + 1 + (i % 2), P.orange, 0.16 * flick);
}

function dog(buf, x, y, t) {
  const breath = tick(t, 1300) % 2;
  const fur = "#e8dcc0";
  const shade = "#b9a888";
  const patch = "#a8643a";
  box(buf, x - 6, y - 1, 24, 3, P.wine); box(buf, x - 6, y - 1, 24, 1, P.red); for (let i = 0; i < 6; i += 1) dot(buf, x - 5 + i * 4, y + 1, P.gold);
  box(buf, x + 3, y - 7 - breath, 9, 1, fur);
  box(buf, x + 1, y - 6, 13, 5, fur);
  box(buf, x + 1, y - 2, 13, 1, shade);
  box(buf, x + 6, y - 7 - breath, 5, 3, patch);
  box(buf, x + 11, y - 4, 3, 2, shade);
  box(buf, x - 4, y - 6, 7, 5, fur);
  box(buf, x - 4, y - 2, 7, 1, shade);
  box(buf, x - 5, y - 4, 2, 3, fur); dot(buf, x - 5, y - 4, P.ink);
  box(buf, x - 1, y - 8, 3, 4, patch); dot(buf, x + 1, y - 4, patch);
  dot(buf, x - 3, y - 4, P.ink); dot(buf, x - 2, y - 4, P.ink);
  const wag = tick(t, 260) % 14 < 2 ? 1 : 0;
  box(buf, x + 14, y - 4 - wag, 2, 2, fur); box(buf, x + 15, y - 6 - wag, 1, 2, patch);
  box(buf, x + 2, y - 1, 4, 1, fur); box(buf, x + 9, y - 1, 4, 1, fur);
  for (let i = 0; i < 2; i += 1) {
    const life = ((t + i * 1500) % 3000) / 3000;
    const zx = Math.round(x - 6 - life * 4 + i);
    const zy = Math.round(y - 11 - life * 9);
    const a = 1 - life;
    box(buf, zx, zy, 3, 1, P.cream, a); dot(buf, zx + 1, zy + 1, P.cream, a); box(buf, zx, zy + 2, 3, 1, P.cream, a);
  }
}

function coalOre(buf, x, y, t, flip) {
  ore(buf, x, y, coal, t, flip);
  const cx = x + (flip ? -REACH : REACH);
  const top = y - 24;
  for (let j = 2; j < 22; j += 1) {
    const wide = Math.round(5 + 4 * Math.sin((j / 25) * Math.PI) + noise(j, x) * 2) - 3 - (j > 18 ? j - 18 : 0);
    if (wide < 1) continue;
    for (let i = -wide; i <= wide; i += 1) {
      const cell = noise(Math.floor((i + 20 + (j >> 2)) / 3), (j >> 2) + x);
      dot(buf, cx + i, top + j, cell > 0.72 ? SHEEN : cell > 0.4 ? PITCH : JET, cell > 0.72 ? 0.55 : 1);
    }
    if (j % 4 === 3) box(buf, cx - wide, top + j, wide * 2 + 1, 1, JET, 0.7);
  }
  for (const [dx, dy, long] of [[-4, 5, 4], [1, 9, 5], [-5, 14, 3], [2, 17, 3], [-1, 3, 3]]) {
    line(buf, cx + dx, top + dy + 1, cx + dx + long, top + dy, SHEEN);
    dot(buf, cx + dx + 1, top + dy - 1, P.fog, 0.8);
    line(buf, cx + dx, top + dy + 2, cx + dx + long, top + dy + 1, PITCH);
  }
  const at = tick(t + x * 17, 170) % 16;
  if (at < 4) { const sx = cx - 4 + at * 3; const sy = top + 5 + at * 4; dot(buf, sx, sy, P.white); dot(buf, sx + 1, sy, P.ice, 0.7); dot(buf, sx - 1, sy, P.ice, 0.7); dot(buf, sx, sy - 1, P.ice, 0.7); dot(buf, sx, sy + 1, P.ice, 0.7); }
  const dir = flip ? -1 : 1;
  for (let i = 0; i < 4; i += 1) { box(buf, cx - dir * (10 + i * 3), y - 1 - (i % 2), 2, 1 + (i % 2), JET); dot(buf, cx - dir * (10 + i * 3), y - 1 - (i % 2), SHEEN); }
}

function snowDrift(buf) {
  for (let x = 0; x < 66; x += 1) {
    const fade = x < 44 ? 1 : (66 - x) / 22;
    const deep = Math.round((5 + Math.sin(x / 5) * 1.5 + noise(x, 41) * 2) * fade);
    if (deep < 1) continue;
    box(buf, x, FLOOR - 1, 1, deep + 1, SNOW, x > 50 ? 0.75 : 1);
    dot(buf, x, FLOOR - 1 + deep, SNOW_DIM, 0.8);
    if (x > 5 && x < 47) dot(buf, x, FLOOR - 1, "#bccbf0", 0.7);
  }
  for (let j = 0; j < 17; j += 1) box(buf, 7 - Math.round(j * 0.4), 63 + j, 40 + Math.round(j * 1.5), 1, "#7f9cf0", 0.13 - j * 0.004);
  for (let i = 0; i < 7; i += 1) { box(buf, 10 + i * 5 + (i % 2) * 2, 59 + (i % 3) * 2, 2, 1, SNOW_DIM, 0.8); }
  for (let i = 0; i < 9; i += 1) dot(buf, 48 + Math.floor(noise(i, 51) * 30), 62 + Math.floor(noise(i, 52) * 12), SNOW_LIT, 0.55);
}

export default {
  name: "coal",
  title: "Coal pit entrance",
  mineral: "Coal",
  door: { side: "left", y: 77 },
  stations: [
    { x: 144, y: 76, pose: "mine", flip: true },
    { x: 34, y: 76, pose: "mine" },
    { x: 100, y: 76, pose: "mine" },
    { x: 78, y: 76, pose: "mine", flip: true },
    { x: 16, y: 78, pose: "act" },
  ],
  back(buf, t) {
    cavern(buf, coal, { seed: 5, ceiling: 9, glint: false });
    coalSeam(buf, 53, 37, 46, 0.12, 4, t);
    coalSeam(buf, 60, 47, 32, -0.05, 3, t);
    coalSeam(buf, 98, 13, 62, 0.08, 4, t);
    coalSeam(buf, 132, 44, 28, -0.12, 5, t);
    coalSeam(buf, 104, 50, 24, 0.05, 2, t);
    for (const [x, top, long] of [[60, 9, 6], [68, 10, 9], [154, 12, 8]]) stalactite(buf, x, top, long, coal);
    box(buf, 92, 9, 68, 4, P.wood); box(buf, 92, 9, 68, 1, P.tan); box(buf, 92, 12, 68, 1, P.brown);
    for (const px of [95, 146]) {
      box(buf, px, 13, 3, FLOOR - 11, P.wood); box(buf, px, 13, 1, FLOOR - 11, P.tan); box(buf, px + 2, 13, 1, FLOOR - 11, P.brown);
      line(buf, px + 3, 19, px + 8, 13, P.wood); line(buf, px - 1, 19, px - 6, 13, P.wood);
    }
    pickRack(buf, 99, 26, t);
    timeClock(buf, 86, 33, t);
    hangingSign(buf, t);
    cage(buf, 80, 14, t);
    lantern(buf, 122, 15, t, P.gold, 3);
    night(buf, t);
    ground(buf, coal, { seed: 5 });
    rails(buf, FLOOR + 5, 0, W);
    frameSet(buf, t);
    snowDrift(buf);
    for (const x of [30, 77, 103, 147]) { mound(buf, x, FLOOR - 6, t); cart(buf, x, FLOOR + 7, null, t); }
    box(buf, 86, FLOOR + 3, 9, 1, P.iron); box(buf, 39, FLOOR + 3, 3, 1, P.iron);
    stalagmite(buf, 157, FLOOR + 6, 9, coal, 5);
    shovel(buf, 150, FLOOR + 1);
    brazier(buf, FIRE_X, 72, t);
    coalOre(buf, 34, 76, t, false);
    coalOre(buf, 100, 76, t, false);
    dog(buf, 99, 77, t);
    drip(buf, 68, 20, t);
    bat(buf, t, 3, 20);
    glow(buf, 26, 62, 36, "#4a6fe0", 0.22);
    glow(buf, FIRE_X, 46, 40, P.orange, 0.22);
    glow(buf, 122, 30, 26, P.amber, 0.12);
    box(buf, 152, 0, 8, H, P.ink, 0.22);
    box(buf, 144, 0, 8, H, P.ink, 0.1);
    box(buf, 52, 0, W - 52, 5, P.ink, 0.3);
  },
  front(buf, t) {
    for (let x = 0; x < 13; x += 1) {
      const tall = Math.round(5 - x * 0.4 + noise(x >> 1, 61) * 2);
      box(buf, x, H - tall, 1, tall, "#0c0b14");
      dot(buf, x, H - tall, SNOW, 0.8);
    }
    for (let x = 0; x < 24; x += 1) {
      const tall = Math.round(9 - x * 0.4 + noise(x >> 1, 62) * 2.4);
      box(buf, W - 1 - x, H - tall, 1, tall, "#0c0b14");
      dot(buf, W - 1 - x, H - tall, P.orange, 0.35);
    }
    for (let x = 0; x < 16; x += 1) {
      const drop = Math.round(8 - x * 0.5 + noise(x >> 1, 63) * 2);
      box(buf, W - 1 - x, 0, 1, drop, "#0c0b14");
    }
    for (let i = 0; i < 8; i += 1) {
      const x = (noise(i, 71) * 70 + t / (60 + i * 9)) % 74;
      const y = 40 + ((noise(i, 72) * 38 + t / (120 + i * 14) + Math.sin(t / 500 + i) * 2) % 38);
      dot(buf, x, y, P.white, 0.75 * (1 - x / 74));
    }
  },
};
