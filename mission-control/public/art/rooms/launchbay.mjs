import { H, P, W, bands, box, disc, dot, edge, frame, glow, line, noise, text, tick } from "../core.mjs";
import { FLOOR, chair, desk, screen, wall } from "../kit.mjs";

const WX = 32;
const WY = 6;
const WW = 88;
const WH = 34;
const GROUND = WY + WH - 6;
const RX = WX + 46;
const LOOP = 8000;
const IGNITE = 1100;
const CLIMB = 3100;
const DUSK = "#2a1d40";
const HAZE = "#4a2f5e";
const DEEP = "#0e2228";
const PANEL = "#173f4a";
const BODY = "#1d5560";
const LIT = "#3b8f98";
const SKY = ["#2b2255", "#3b2a66", P.purple, P.wine, "#b0465a", P.coral, "#f5a05a", P.gold];
const BUTTONS = [P.lime, P.gold, P.red, P.sky, P.mint, P.coral, P.lime, P.amber];

function wdot(buf, x, y, color, alpha = 1) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < WX || py < WY || px >= WX + WW || py >= WY + WH) return;
  dot(buf, px, py, color, alpha);
}

function wbox(buf, x, y, w, h, color, alpha = 1) {
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) wdot(buf, x + i, y + j, color, alpha);
}

function wdisc(buf, cx, cy, r, color, alpha = 1) {
  for (let j = -r; j <= r; j += 1) for (let i = -r; i <= r; i += 1) if (i * i + j * j <= r * r + r * 0.6) wdot(buf, cx + i, cy + j, color, alpha);
}

function wglow(buf, cx, cy, r, color, strength) {
  for (let j = -r; j <= r; j += 1) for (let i = -r; i <= r; i += 1) {
    const far = Math.sqrt(i * i + j * j) / r;
    if (far < 1) wdot(buf, cx + i, cy + j, color, strength * (1 - far) * (1 - far));
  }
}

function wline(buf, x0, y0, x1, y1, color, alpha = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i += 1) wdot(buf, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, color, alpha);
}

function liftAt(p) {
  if (p < IGNITE) return 0;
  const k = Math.min(1, (p - IGNITE) / CLIMB);
  return k * k * 64;
}

function flight(t, launched) {
  if (!launched) return { p: -1, on: true, lift: 0, shake: 0, flame: 0 };
  const p = t % LOOP;
  if (p < IGNITE) return { p, on: true, lift: 0, shake: p > 200 && tick(t, 70) % 2 ? 1 : 0, flame: p / IGNITE };
  if (p < IGNITE + CLIMB) return { p, on: true, lift: Math.round(liftAt(p)), shake: 0, flame: 1 };
  if (p < 7200) return { p, on: false, lift: 0, shake: 0, flame: 0 };
  return { p, on: true, lift: 0, shake: 0, flame: 0 };
}

function rocket(buf, cx, by) {
  wdot(buf, cx, by - 24, P.red);
  wbox(buf, cx - 1, by - 23, 3, 1, P.red);
  wbox(buf, cx - 2, by - 22, 5, 2, P.red);
  wdot(buf, cx - 1, by - 22, P.rose);
  wdot(buf, cx + 2, by - 21, P.wine);
  wbox(buf, cx - 3, by - 20, 7, 17, P.white);
  wbox(buf, cx + 1, by - 20, 2, 17, P.fog);
  wbox(buf, cx + 3, by - 20, 1, 17, P.steel);
  wbox(buf, cx - 1, by - 18, 2, 2, P.blue);
  wdot(buf, cx - 1, by - 18, P.ice);
  wbox(buf, cx - 3, by - 14, 7, 1, P.red);
  wbox(buf, cx - 3, by - 9, 7, 2, P.ink);
  for (let i = 0; i < 7; i += 2) { wdot(buf, cx - 3 + i, by - 9, P.white); wdot(buf, cx - 2 + i, by - 8, P.white); }
  for (const side of [-1, 1]) {
    const bx = side < 0 ? cx - 5 : cx + 4;
    wbox(buf, bx, by - 12, 2, 9, side < 0 ? P.fog : P.steel);
    wdot(buf, bx, by - 12, P.white);
    wbox(buf, bx, by - 13, 2, 1, P.red);
    wdot(buf, side < 0 ? bx + 1 : bx, by - 14, P.red);
    wbox(buf, bx, by - 6, 2, 1, P.coral);
    wbox(buf, bx, by - 3, 2, 1, P.iron);
    wdot(buf, side < 0 ? bx - 1 : bx + 2, by - 4, P.red);
    wdot(buf, side < 0 ? bx - 1 : bx + 2, by - 3, P.wine);
  }
  wbox(buf, cx - 2, by - 3, 5, 1, P.iron);
  wbox(buf, cx - 1, by - 2, 3, 1, P.ink);
}

function flame(buf, cx, y, power, t) {
  const beat = tick(t, 70);
  const long = Math.round(power * (7 + noise(beat, 3) * 4));
  for (let j = 0; j < long; j += 1) {
    const k = j / long;
    const half = k < 0.25 ? 1 : k < 0.7 ? (noise(beat, j) > 0.4 ? 1 : 2) : 0;
    wbox(buf, cx - half, y + j, half * 2 + 1, 1, k < 0.55 ? P.gold : P.orange);
    if (k < 0.4) wdot(buf, cx, y + j, P.white);
  }
  for (const bx of [cx - 5, cx + 4]) {
    const short = Math.round(power * (3 + noise(beat, bx) * 2));
    for (let j = 0; j < short; j += 1) wbox(buf, bx, y - 1 + j, 2, 1, j < short / 2 ? P.gold : P.orange);
  }
  wglow(buf, cx, y + 2, 9 + Math.round(power * 5), P.gold, 0.35 + power * 0.3);
}

function smoke(buf, p) {
  const fade = Math.max(0, Math.min(1, (7000 - p) / 1400));
  for (let i = 0; i < 34; i += 1) {
    const born = 250 + i * 105;
    const age = p - born;
    if (age < 0) continue;
    const top = GROUND - 3 - liftAt(born);
    if (top < WY - 10) continue;
    const own = Math.max(0, 1 - age / 5600);
    const alpha = 0.85 * fade * own;
    if (alpha <= 0.03) continue;
    let x = RX;
    let y = top;
    let r = 1 + Math.min(2, Math.floor(age / 650));
    if (born < IGNITE + 500) {
      const side = i % 2 ? 1 : -1;
      x = RX + side * Math.min(18, age / 130) * (0.45 + noise(i, 3) * 0.6) - age / 1500;
      y = GROUND - 2 - Math.min(5, age / 800) * noise(i, 4);
      r = 1 + Math.min(3, Math.floor(age / 500));
    } else {
      x = RX + (noise(i, 1) - 0.5) * 4 - (age / 1000) * (1 + (GROUND - top) / 14);
      y = top + 5 - age / 2600;
    }
    const tone = age < 220 ? P.gold : age < 520 ? P.peach : P.fog;
    wdisc(buf, x + 1, y + 1, r, P.lilac, alpha * 0.8);
    wdisc(buf, x, y, r, tone, alpha);
    if (r > 1) wdot(buf, x - 1, y - 1, P.white, alpha);
  }
}

function sparks(buf, p) {
  for (let i = 0; i < 14; i += 1) {
    const born = 450 + i * 140;
    const age = (p - born) / 1000;
    if (age < 0 || age > 0.9) continue;
    const x = RX + (noise(i, 7) - 0.5) * 26 * age;
    const y = GROUND - 2 - liftAt(born) + 3 + age * 8 + age * age * 26;
    if (y > GROUND) continue;
    wdot(buf, x, y, age < 0.45 ? P.gold : P.orange);
    if (age < 0.25) wdot(buf, x, y - 1, P.cream);
  }
}

function steam(buf, t) {
  for (let i = 0; i < 5; i += 1) {
    const age = ((t + i * 520) % 2600) / 2600;
    const x = RX - 6 - age * 9;
    const y = GROUND - 13 - age * 5 + Math.sin(age * 6 + i) * 0.8;
    wdisc(buf, x, y, age > 0.35 ? 1 : 0, P.white, (1 - age) * 0.75);
  }
  for (let i = 0; i < 6; i += 1) {
    const age = ((t + i * 700) % 4200) / 4200;
    const side = i % 2 ? 1 : -1;
    wdisc(buf, RX + side * (5 + age * 10), GROUND - 2 - age * 2, 1, P.fog, (1 - age) * 0.55);
  }
}

function tower(buf, t, armed) {
  const x = WX + 31;
  for (let y = WY + 5; y < GROUND; y += 1) {
    wdot(buf, x, y, DUSK);
    wdot(buf, x + 4, y, DUSK);
    wdot(buf, x + 4, y, P.wine, 0.5);
    if (y % 4 === 0) wbox(buf, x, y, 5, 1, DUSK);
    else wdot(buf, x + (y % 4), y, DUSK);
  }
  wbox(buf, x - 1, WY + 4, 7, 1, DUSK);
  wbox(buf, x + 2, WY + 1, 1, 3, DUSK);
  const blink = tick(t, 450) % 2 === 0;
  wdot(buf, x + 2, WY + 1, blink ? P.red : P.wine);
  if (blink) wglow(buf, x + 2, WY + 1, 4, P.red, 0.5);
  wdot(buf, x, WY + 14, blink ? P.wine : P.red);
  wdot(buf, x + 4, WY + 21, tick(t, 300) % 3 === 0 ? P.gold : P.orange);
  const reach = Math.round(armed * 6);
  if (reach > 0) {
    wbox(buf, x + 5, WY + 11, reach, 1, DUSK);
    wbox(buf, x + 5, WY + 19, reach, 2, DUSK);
    wdot(buf, x + 4 + reach, WY + 19, P.wine);
  }
}

function outside(buf, t, fly) {
  bands(buf, WX, WY, WW, 28, SKY);
  wbox(buf, WX, WY + 28, WW, 6, P.gold);
  for (let i = 0; i < 9; i += 1) {
    if ((tick(t, 500) + i) % 5 === 0) continue;
    wdot(buf, WX + 3 + Math.floor(noise(i, 41) * (WW - 6)), WY + 1 + Math.floor(noise(i, 43) * 7), P.white, 0.4 + noise(i, 47) * 0.5);
  }
  wglow(buf, WX + 60, GROUND - 2, 16, P.cream, 0.5);
  wdisc(buf, WX + 60, GROUND - 2, 5, P.gold);
  wdisc(buf, WX + 60, GROUND - 2, 3, P.cream);
  const clouds = [[0, 7, 16, 70], [40, 12, 22, 95], [75, 17, 13, 120]];
  for (const [start, level, long, slow] of clouds) {
    const cx = WX + ((start + t / slow) % (WW + 34)) - 24;
    wbox(buf, cx, WY + level, long, 1, P.pink, 0.75);
    wbox(buf, cx + 3, WY + level - 1, long - 7, 1, P.rose, 0.7);
    wbox(buf, cx + 2, WY + level + 1, long - 5, 1, P.wine, 0.6);
  }
  const flock = WX + ((t / 95) % (WW + 50)) - 20;
  const flap = tick(t, 220) % 2;
  for (const [ox, oy] of [[0, 0], [5, 2], [-4, 3]]) {
    wdot(buf, flock + ox, WY + 11 + oy, DUSK);
    wdot(buf, flock + ox - 1, WY + 10 + oy + flap, DUSK);
    wdot(buf, flock + ox + 1, WY + 10 + oy + flap, DUSK);
  }
  for (let i = 0; i < WW; i += 1) {
    const tall = Math.round(3 + Math.sin(i / 9) * 1.6 + Math.sin(i / 4 + 1));
    wbox(buf, WX + i, GROUND - tall, 1, tall, HAZE);
  }
  wbox(buf, WX, GROUND, WW, 6, DUSK);
  wbox(buf, WX, GROUND, WW, 1, HAZE);
  wbox(buf, WX, GROUND + 3, WW, 1, HAZE, 0.5);
  for (let i = 0; i < WW; i += 6) wdot(buf, WX + i + (tick(t, 400) % 2) * 3, GROUND + 3, P.gold, 0.8);
  wbox(buf, WX + 2, GROUND - 9, 13, 9, DUSK);
  wbox(buf, WX + 2, GROUND - 9, 13, 1, P.wine);
  wbox(buf, WX + 4, GROUND - 11, 5, 2, DUSK);
  for (let j = 0; j < 3; j += 1) for (let i = 0; i < 5; i += 1) {
    if (noise(i * 3 + j, 61 + tick(t, 2300 + i * 310)) > 0.45) wdot(buf, WX + 4 + i * 2, GROUND - 7 + j * 2, P.gold);
  }
  wdisc(buf, WX + 18, GROUND - 3, 2, HAZE);
  wdot(buf, WX + 17, GROUND - 4, P.rose);
  const dish = WX + 77;
  wbox(buf, dish, GROUND - 7, 1, 7, DUSK);
  const turn = tick(t, 380) % 4;
  const wide = [3, 2, 1, 2][turn];
  wbox(buf, dish - wide, GROUND - 9, wide * 2 + 1, 2, DUSK);
  wdot(buf, dish + (turn < 2 ? wide : -wide), GROUND - 10, P.rose);
  wbox(buf, WX + 82, GROUND - 5, 5, 5, DUSK);
  wdot(buf, WX + 84, GROUND - 3, tick(t, 900) % 2 ? P.gold : P.orange);
  wbox(buf, RX - 12, GROUND - 1, 25, 2, P.plum);
  wbox(buf, RX - 12, GROUND - 1, 25, 1, "#6a3a5e");
  wline(buf, RX - 16, GROUND, RX - 2, WY + 8, P.cream, 0.13);
  wline(buf, RX - 14, GROUND, RX, WY + 8, P.cream, 0.1);
  wline(buf, RX + 17, GROUND, RX + 2, WY + 8, P.cream, 0.13);
  wline(buf, RX + 15, GROUND, RX, WY + 8, P.cream, 0.1);
  const armed = fly.p < 0 ? 1 : fly.p < 500 ? 1 - fly.p / 500 : fly.p > 7400 ? (fly.p - 7400) / 600 : 0;
  tower(buf, t, armed);
  if (fly.p >= 0) smoke(buf, fly.p);
  if (fly.on) {
    const by = GROUND - fly.lift;
    if (fly.flame > 0) flame(buf, RX + fly.shake, by - 2, fly.flame, t);
    rocket(buf, RX + fly.shake, by);
  }
  if (fly.p >= 0) sparks(buf, fly.p);
  else steam(buf, t);
}

function pane(buf) {
  for (const x of [WX + 21, WX + 65]) {
    box(buf, x, WY, 2, WH, DEEP);
    box(buf, x, WY, 1, WH, LIT, 0.5);
  }
  for (const x of [WX + 4, WX + 30, WX + 72]) {
    line(buf, x, WY + WH - 2, x + 9, WY + 1, P.white, 0.1);
    line(buf, x + 3, WY + WH - 2, x + 12, WY + 1, P.white, 0.07);
  }
  edge(buf, WX - 1, WY - 1, WW + 2, WH + 2, DEEP);
  edge(buf, WX - 2, WY - 2, WW + 4, WH + 4, P.teal);
  box(buf, WX - 2, WY - 2, WW + 4, 1, LIT);
  box(buf, WX - 3, WY + WH + 2, WW + 6, 2, LIT);
  box(buf, WX - 3, WY + WH + 3, WW + 6, 1, P.teal);
  box(buf, WX - 2, WY + WH + 4, WW + 4, 1, P.ink, 0.35);
  for (let x = WX; x < WX + WW; x += 11) dot(buf, x, WY + WH + 2, P.mint);
}

function buttons(buf, x, y, cols, rows, t, seed) {
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) {
    const id = seed + i * 7 + j * 29;
    const pace = 190 + ((i * 37 + j * 91 + seed) % 6) * 85;
    const on = noise(id, tick(t, pace)) > 0.38;
    dot(buf, x + i * 2, y + j * 2, on ? BUTTONS[Math.floor(noise(id, 5) * BUTTONS.length)] : DEEP);
  }
}

function consoles(buf, t) {
  box(buf, 24, 44, 100, 12, BODY);
  box(buf, 24, 44, 100, 4, P.teal);
  box(buf, 24, 44, 100, 1, LIT);
  box(buf, 24, 48, 100, 1, PANEL);
  box(buf, 24, 55, 100, 1, DEEP);
  for (const x of [24, 57, 90, 123]) box(buf, x, 44, 1, 12, PANEL);
  buttons(buf, 27, 45, 14, 2, t, 3);
  buttons(buf, 60, 45, 14, 2, t, 71);
  buttons(buf, 93, 45, 14, 2, t, 139);
  screen(buf, 27, 50, 11, 5, t, "chart", DEEP);
  screen(buf, 106, 50, 12, 5, t, "code", DEEP);
  box(buf, 66, 49, 9, 7, DEEP);
  disc(buf, 70, 52, 3, "#0b2a1f");
  const sweep = (t / 1400) * Math.PI * 2;
  line(buf, 70, 52, 70 + Math.round(Math.cos(sweep) * 3), 52 + Math.round(Math.sin(sweep) * 3), P.lime);
  dot(buf, 70, 52, P.green);
  if (tick(t, 700) % 3 !== 0) dot(buf, 72, 51, P.lime);
  dot(buf, 68, 54, P.moss);
  for (let i = 0; i < 5; i += 1) {
    const up = noise(i, tick(t, 1700 + i * 400)) > 0.5;
    box(buf, 79 + i * 2, 51, 1, 3, DEEP);
    dot(buf, 79 + i * 2, up ? 50 : 53, P.fog);
  }
  for (let i = 0; i < 6; i += 1) {
    const level = 1 + Math.floor(noise(i, tick(t, 260 + i * 40)) * 4);
    box(buf, 42 + i * 2, 54 - level, 1, level, level > 3 ? P.gold : P.mint);
  }
  box(buf, 41, 49, 13, 1, DEEP);
}

function board(buf, t, fly) {
  box(buf, 124, 4, 34, 27, P.ink);
  box(buf, 125, 5, 32, 25, "#10202a");
  box(buf, 124, 4, 34, 1, P.slate);
  text(buf, 127, 7, "STATUS", P.mint);
  dot(buf, 153, 9, tick(t, 500) % 2 ? P.lime : P.moss);
  box(buf, 126, 13, 30, 1, PANEL);
  const wave = tick(t, 120) % 12;
  const live = fly.p >= 0 && fly.p < 7200;
  for (let row = 0; row < 4; row += 1) {
    const y = 15 + row * 4;
    box(buf, 127, y, 4 + Math.floor(noise(row, 83) * 6), 2, P.slate);
    for (let i = 0; i < 4; i += 1) {
      const id = row * 4 + i;
      let color = noise(id, tick(t, 900 + id * 130)) > 0.2 ? P.green : P.moss;
      if (!live && id === 6) color = tick(t, 600) % 2 ? P.gold : P.amber;
      if (!live && id === 13) color = tick(t, 350) % 2 ? P.gold : P.orange;
      if (live) color = (id + wave) % 6 === 0 ? P.white : P.lime;
      box(buf, 140 + i * 4, y, 3, 2, color);
      dot(buf, 140 + i * 4, y, P.white, 0.35);
    }
  }
  glow(buf, 147, 21, 12, live ? P.lime : P.green, 0.12);
}

const cells = new Map();

function big(buf, x, y, string, color) {
  let found = cells.get(string);
  if (found === undefined) {
    const tmp = frame(string.length * 4, 5);
    text(tmp, 0, 0, string, P.white);
    found = [];
    for (let j = 0; j < tmp.h; j += 1) for (let i = 0; i < tmp.w; i += 1) if (tmp.data[(j * tmp.w + i) * 4 + 3] > 0) found.push([i, j]);
    cells.set(string, found);
  }
  for (const [i, j] of found) box(buf, x + i * 2, y + j * 2, 2, 2, color);
}

function countdown(buf, t, fly) {
  box(buf, 124, 33, 34, 12, P.ink);
  box(buf, 125, 34, 32, 10, "#1a1208");
  box(buf, 124, 33, 34, 1, P.slate);
  let label = "T-10";
  let color = tick(t, 800) % 2 ? P.amber : P.gold;
  if (fly.p >= 0 && fly.p < IGNITE) { label = `T-0${fly.p < 550 ? 1 : 0}`; color = tick(t, 120) % 2 ? P.gold : P.red; }
  else if (fly.p >= IGNITE && fly.p < 7200) { label = `T+0${Math.floor((fly.p - IGNITE) / 1000)}`; color = P.lime; }
  big(buf, 126, 34, label, color);
  glow(buf, 141, 39, 14, color, 0.12);
}

function cabinet(buf, t) {
  box(buf, 126, 46, 32, 10, P.iron);
  box(buf, 126, 46, 32, 1, P.slate);
  box(buf, 126, 55, 32, 1, P.ink);
  box(buf, 127, 47, 30, 8, P.night);
  const spin = t / 260;
  for (const [cx, way] of [[133, 1], [151, -1]]) {
    disc(buf, cx, 51, 3, P.fog);
    disc(buf, cx, 51, 2, P.steel);
    dot(buf, cx + Math.round(Math.cos(spin * way) * 2), 51 + Math.round(Math.sin(spin * way) * 2), P.ink);
    dot(buf, cx - Math.round(Math.cos(spin * way) * 2), 51 - Math.round(Math.sin(spin * way) * 2), P.ink);
    dot(buf, cx, 51, P.ink);
  }
  box(buf, 136, 54, 12, 1, P.brown);
  buttons(buf, 138, 48, 5, 3, t, 211);
}

function hatch(buf, x, t) {
  box(buf, x - 1, 18, 20, 38, DEEP);
  box(buf, x, 19, 18, 37, P.slate);
  box(buf, x, 19, 18, 1, P.steel);
  box(buf, x, 19, 1, 37, P.steel);
  box(buf, x + 16, 20, 2, 36, P.iron);
  disc(buf, x + 8, 29, 4, P.iron);
  disc(buf, x + 8, 29, 3, P.purple);
  box(buf, x + 6, 30, 5, 1, P.coral);
  box(buf, x + 6, 31, 5, 1, P.gold);
  dot(buf, x + 7, 27, P.rose);
  edge(buf, x + 3, 37, 11, 12, P.iron);
  box(buf, x + 4, 38, 9, 1, P.steel);
  for (const [bx, by] of [[x + 2, 21], [x + 14, 21], [x + 2, 35], [x + 14, 35]]) dot(buf, bx, by, P.iron);
  for (let i = 0; i < 18; i += 1) for (let j = 0; j < 4; j += 1) dot(buf, x + i, 52 + j, (i + j) % 6 < 3 ? P.gold : P.ink);
  box(buf, x + 14, 40, 3, 6, P.ink);
  dot(buf, x + 15, 41, tick(t, 650) % 2 ? P.lime : P.moss);
  dot(buf, x + 15, 43, P.slate);
  dot(buf, x + 15, 44, P.slate);
}

function beacon(buf, x, y, t, hot) {
  const color = hot ? P.red : P.amber;
  const angle = (t / (hot ? 520 : 1100)) * Math.PI * 2;
  const facing = Math.sin(angle);
  const across = Math.cos(angle);
  box(buf, x - 3, y + 5, 7, 2, P.iron);
  box(buf, x - 3, y + 5, 7, 1, P.slate);
  box(buf, x - 2, y, 5, 5, facing > 0 ? color : hot ? P.wine : P.orange);
  box(buf, x - 1, y - 1, 3, 1, facing > 0 ? color : hot ? P.wine : P.orange);
  if (facing > -0.2) box(buf, x + Math.round(across * 2), y, 1, 5, P.cream);
  glow(buf, x + Math.round(across * 5), y + 2, 11, color, 0.18 + Math.max(0, facing) * 0.3);
  const reach = Math.round(across * 16);
  if (Math.abs(reach) > 6) for (let i = 4; i < Math.abs(reach); i += 1) box(buf, x + Math.sign(reach) * i, y + 2 - Math.floor(i / 5), 1, 1 + Math.floor(i / 2.5), color, 0.16 * (1 - i / 18));
}

function lever(buf, t, hot) {
  box(buf, 22, 22, 7, 14, P.ink);
  for (let j = 0; j < 14; j += 1) for (const i of [0, 6]) dot(buf, 22 + i, 22 + j, (j + i) % 4 < 2 ? P.gold : P.ink);
  box(buf, 23, 23, 5, 12, P.iron);
  box(buf, 24, 24, 3, 3, hot || tick(t, 900) % 2 ? P.red : P.wine);
  dot(buf, 24, 24, P.rose);
  box(buf, 25, 29, 1, 4, P.ink);
  box(buf, 24, hot ? 32 : 28, 3, 2, P.fog);
  disc(buf, 25, 12, 3, P.gold);
  disc(buf, 25, 12, 2, P.blue);
  dot(buf, 25, 12, P.white);
  dot(buf, 24, 11, P.ice);
}

function floor(buf, t, fly) {
  box(buf, 0, FLOOR, W, H - FLOOR, "#17343d");
  for (const [y, tone] of [[62, 0.5], [69, 0.6], [77, 0.7]]) box(buf, 0, y, W, 1, "#22505a", tone);
  for (let x = 8; x < W; x += 19) line(buf, x, FLOOR, x + Math.round((x - 80) / 7), H - 1, "#22505a", 0.55);
  box(buf, 0, FLOOR, W, 2, P.ink, 0.45);
  const warm = fly.flame > 0 ? 0.2 + (tick(t, 80) % 2) * 0.06 : 0.09;
  const tone = fly.flame > 0 ? P.orange : P.coral;
  box(buf, WX + 8, FLOOR + 3, WW - 16, 1, tone, warm);
  box(buf, WX + 16, FLOOR + 5, WW - 40, 1, tone, warm * 0.8);
  box(buf, WX + 2, FLOOR + 8, WW - 30, 1, tone, warm * 0.5);
  box(buf, WX + 40, FLOOR + 11, WW - 52, 1, tone, warm * 0.4);
  for (const x of [52, 96]) {
    box(buf, x - 15, 74, 38, 5, DEEP, 0.45);
    box(buf, x - 14, 73, 36, 1, DEEP, 0.3);
    for (let i = 0; i < 38; i += 4) box(buf, x - 15 + i, 79, 2, 1, P.gold, 0.7);
  }
  line(buf, 140, 58, 150, 63, P.ink);
  line(buf, 150, 63, 159, 63, P.ink);
  for (let i = 0; i < 5; i += 1) box(buf, 122 + i * 8, 68, 4, 1, P.gold, 0.55);
  box(buf, 122, 68, 1, 11, P.gold, 0.55);
  text(buf, 126, 72, "PAD 1", "#2f6f78");
  for (let x = 2; x < 22; x += 1) for (let j = 0; j < 2; j += 1) dot(buf, x, 58 + j, (x + j) % 6 < 3 ? P.gold : P.ink);
}

function headset(buf, x, y) {
  box(buf, x + 1, y - 8, 6, 1, P.fog);
  box(buf, x, y - 7, 1, 2, P.fog);
  box(buf, x + 7, y - 7, 1, 2, P.steel);
  box(buf, x - 1, y - 5, 3, 5, P.red);
  box(buf, x - 1, y - 5, 1, 5, P.coral);
  box(buf, x + 6, y - 5, 3, 5, P.wine);
  box(buf, x + 6, y - 5, 1, 5, P.red);
  box(buf, x + 2, y - 1, 3, 1, P.fog);
  dot(buf, x + 4, y - 2, P.white);
}

function station(buf, x, t, seed, glowColor) {
  desk(buf, x, 73, t, { top: LIT, side: P.teal, dark: PANEL, device: "monitor", glowColor, extra: "none" });
  const left = x - 11;
  box(buf, left, 64, 30, 1, P.mint);
  box(buf, left + 15, 69, 11, 5, DEEP);
  buttons(buf, left + 16, 70, 5, 2, t, seed);
  box(buf, left + 2, 76, 26, 1, DEEP);
  dot(buf, left + 4, 66, tick(t, 420 + seed) % 2 ? P.lime : P.moss);
}

export default {
  name: "launchbay",
  title: "Launch bay",
  door: { side: "left", y: 77 },
  stations: [
    { x: 52, y: 73, pose: "type" },
    { x: 96, y: 73, pose: "type" },
    { x: 138, y: 77, pose: "act" },
    { x: 24, y: 77, pose: "act" },
  ],
  back(buf, t, state) {
    const fly = flight(t, state?.launched === true);
    wall(buf, ["#12303a", "#173b45", "#1d4650"], DEEP);
    for (let x = 0; x < W; x += 40) box(buf, x, 4, 1, FLOOR - 7, DEEP, 0.4);
    box(buf, 0, 0, W, 3, DEEP);
    box(buf, 0, 3, W, 1, PANEL);
    const chase = tick(t, 150) % 10;
    for (let i = 0; i < 20; i += 1) dot(buf, 4 + i * 8, 1, i % 10 === chase ? P.lime : i % 10 === (chase + 9) % 10 ? P.green : P.moss);
    floor(buf, t, fly);
    outside(buf, t, fly);
    pane(buf);
    if (fly.flame > 0) glow(buf, RX, GROUND - 4, 34, P.orange, 0.16 + fly.flame * 0.12 + (tick(t, 80) % 2) * 0.05);
    else glow(buf, WX + 60, GROUND, 30, P.coral, 0.1);
    hatch(buf, 2, t);
    beacon(buf, 10, 9, t, fly.flame > 0);
    lever(buf, t, fly.p >= 0 && fly.p < 7200);
    board(buf, t, fly);
    countdown(buf, t, fly);
    consoles(buf, t);
    cabinet(buf, t);
    chair(buf, 52, 73, PANEL, P.teal);
    chair(buf, 96, 73, PANEL, P.teal);
  },
  front(buf, t) {
    station(buf, 52, t, 17, P.mint);
    station(buf, 96, t, 53, P.gold);
    box(buf, 44, 61, 3, 3, P.white);
    dot(buf, 43, 62, P.white);
    box(buf, 44, 61, 3, 1, P.brown);
    if (tick(t, 300) % 3 !== 0) dot(buf, 45 + (tick(t, 300) % 2), 59 - (tick(t, 300) % 2), P.white, 0.5);
    headset(buf, 88, 64);
  },
};
