import { H, P, W, box, disc, dot, edge, frame, glow, line, noise, text, tick } from "../core.mjs";
import { FLOOR, chair, clock, desk, door, plant, rug, wall, windowPane } from "../kit.mjs";

const SEAT = { x: 114, y: 73 };
const CHAIRS = [34, 46, 58, 70];
const CAT = 58;
const VX = 140;
const VY = 17;

function pool(buf, cx, cy, rx, ry, color, strength) {
  for (let j = -ry; j <= ry; j += 1) for (let i = -rx; i <= rx; i += 1) {
    const far = Math.sqrt((i * i) / (rx * rx) + (j * j) / (ry * ry));
    if (far < 1) dot(buf, cx + i, cy + j, color, strength * (1 - far));
  }
}

function big(buf, x, y, string, color) {
  const tmp = frame(string.length * 4, 5);
  text(tmp, 0, 0, string, color);
  for (let j = 0; j < 5; j += 1) for (let i = 0; i < tmp.w; i += 1) if (tmp.data[(j * tmp.w + i) * 4 + 3] > 0) box(buf, x + i * 2, y + j * 2, 2, 2, color);
}

function wainscot(buf) {
  box(buf, 0, 40, W, 13, "#231f40");
  box(buf, 0, 40, W, 1, "#3a3568");
  box(buf, 0, 41, W, 1, P.ink, 0.4);
  for (let x = 6; x < W; x += 14) {
    edge(buf, x, 43, 11, 8, "#1b1833");
    box(buf, x + 1, 44, 9, 1, "#2d2955");
  }
}

function ceiling(buf, t) {
  box(buf, 0, 0, W, 3, P.ink);
  box(buf, 0, 3, W, 1, "#2d2955");
  for (const x of [58, 150]) {
    box(buf, x - 4, 2, 9, 2, P.iron);
    const on = noise(tick(t, 160), x) > 0.12;
    box(buf, x - 3, 3, 7, 1, on ? P.lilac : P.slate);
    if (on) glow(buf, x, 4, 9, P.lilac, 0.16);
  }
}

function floorLamp(buf, x, t) {
  const pulse = 0.9 + 0.1 * Math.sin(t / 900);
  box(buf, x, 30, 1, 27, P.ink);
  box(buf, x + 1, 30, 1, 27, P.slate, 0.5);
  box(buf, x - 3, 57, 8, 2, P.ink);
  box(buf, x - 2, 57, 6, 1, P.iron);
  box(buf, x - 3, 22, 8, 1, P.cream);
  box(buf, x - 4, 23, 10, 3, P.gold);
  box(buf, x - 5, 26, 12, 3, P.amber);
  box(buf, x - 5, 28, 12, 1, P.orange);
  box(buf, x - 4, 23, 2, 5, P.cream, 0.7);
  dot(buf, x + 3, 30, P.gold);
  dot(buf, x + 3, 31 + (tick(t, 1100) % 2), P.gold);
  glow(buf, x, 26, 20, P.gold, 0.34 * pulse);
  glow(buf, x, 30, 10, P.cream, 0.2 * pulse);
  pool(buf, x + 4, 64, 24, 7, P.gold, 0.26 * pulse);
}

function moth(buf, x, t) {
  const a = t / 420;
  const mx = x + Math.round(Math.sin(a) * 7 + Math.sin(a * 2.7) * 2);
  const my = 20 + Math.round(Math.cos(a * 1.3) * 4);
  dot(buf, mx, my, P.cream);
  if (tick(t, 90) % 2) { dot(buf, mx - 1, my - 1, P.fog, 0.8); dot(buf, mx + 1, my - 1, P.fog, 0.8); }
  else { dot(buf, mx - 1, my, P.fog, 0.8); dot(buf, mx + 1, my, P.fog, 0.8); }
}

function waitingChair(buf, x) {
  box(buf, x, 41, 11, 8, "#4b3d85");
  box(buf, x, 41, 11, 1, P.violet);
  box(buf, x, 41, 1, 8, "#6a57a8");
  box(buf, x + 2, 43, 7, 4, "#40347a");
  box(buf, x, 49, 11, 2, P.violet);
  box(buf, x, 49, 11, 1, P.lilac, 0.6);
  box(buf, x, 51, 11, 1, P.plum);
  box(buf, x + 1, 52, 1, 5, P.ink);
  box(buf, x + 9, 52, 1, 5, P.ink);
}

function cat(buf, x, t) {
  const cycle = (t % 3200) / 3200;
  const up = cycle < 0.45 ? 1 : 0;
  box(buf, x + 2, 46, 8, 3, P.orange);
  box(buf, x + 3, 45 - up, 6, 1 + up, P.orange);
  box(buf, x + 4, 45 - up, 4, 1, P.amber);
  box(buf, x + 5, 46, 1, 2, P.brown, 0.6);
  box(buf, x + 7, 46, 1, 2, P.brown, 0.6);
  box(buf, x + 1, 45, 4, 4, P.orange);
  box(buf, x + 1, 45, 4, 1, P.amber);
  dot(buf, x + 1, 44, P.orange); dot(buf, x + 4, 44, P.orange);
  dot(buf, x + 2, 47, P.ink); dot(buf, x + 4, 47, P.ink, 0.7);
  dot(buf, x + 3, 48, P.rose);
  box(buf, x + 6, 48, 4, 1, P.amber);
  dot(buf, x + 5, 48, P.cream);
  for (let k = 0; k < 3; k += 1) {
    const phase = (t / 3200 + k / 3) % 1;
    const zx = x + 5 + Math.round(phase * 7 + Math.sin(phase * 6 + k) * 1.5);
    const zy = 42 - Math.round(phase * 13);
    const alpha = phase < 0.15 ? phase / 0.15 : 1 - (phase - 0.15) / 0.85;
    box(buf, zx, zy, 4, 1, P.ice, alpha);
    dot(buf, zx + 2, zy + 1, P.ice, alpha);
    dot(buf, zx + 1, zy + 2, P.ice, alpha);
    box(buf, zx, zy + 3, 4, 1, P.ice, alpha);
  }
}

function serving(buf, t) {
  const x = 95;
  const y = 6;
  const period = 6000;
  const count = 41 + (tick(t, period) % 59);
  const fresh = t % period < 1200 && tick(t, 150) % 2 === 0;
  box(buf, x - 1, y - 1, 48, 23, P.iron);
  box(buf, x, y, 46, 21, P.ink);
  box(buf, x, y, 46, 1, "#0d0b1a");
  text(buf, x + 1, y + 2, "NOW SERVING", P.steel);
  box(buf, x + 2, y + 8, 42, 1, P.iron);
  if (!fresh) big(buf, x + 3, y + 10, `A${String(count).padStart(3, "0")}`, P.amber);
  else big(buf, x + 3, y + 10, `A${String(count).padStart(3, "0")}`, P.gold);
  const arrow = tick(t, 300) % 4;
  for (let i = 0; i < 3; i += 1) {
    const cx = x + 36 + i * 3;
    const lit = i === arrow ? P.lime : P.moss;
    dot(buf, cx, y + 13, lit); dot(buf, cx + 1, y + 14, lit); dot(buf, cx, y + 15, lit);
  }
  glow(buf, x + 20, y + 14, 18, P.amber, fresh ? 0.3 : 0.18);
  box(buf, x + 4, y + 22, 2, 2, P.ink); box(buf, x + 40, y + 22, 2, 2, P.ink);
  pool(buf, x + 22, 59, 20, 3, P.amber, fresh ? 0.16 : 0.08);
}

function pigeonholes(buf, t) {
  const x = 99;
  const y = 30;
  box(buf, x - 1, y - 1, 38, 15, P.brown);
  box(buf, x - 1, y - 1, 38, 1, P.wood);
  for (let row = 0; row < 2; row += 1) for (let col = 0; col < 6; col += 1) {
    const cx = x + col * 6;
    const cy = y + row * 7;
    box(buf, cx, cy, 5, 6, "#2a1a1c");
    const id = row * 6 + col;
    const kind = noise(id, 41);
    if (kind > 0.7) { box(buf, cx + 1, cy + 3, 3, 3, P.fog); dot(buf, cx + 2, cy + 4, P.red); }
    else if (kind > 0.45) { line(buf, cx + 1, cy + 5, cx + 3, cy + 2, P.cream); line(buf, cx + 2, cy + 5, cx + 4, cy + 2, P.sand); }
    else if (kind > 0.25) { dot(buf, cx + 2, cy + 2, P.gold); box(buf, cx + 2, cy + 3, 1, 2, P.amber); }
    if (id === 3 || id === 10) dot(buf, cx + 4, cy, tick(t, id === 3 ? 700 : 1100) % 2 ? P.red : P.wine);
  }
}

function vending(buf, t) {
  const flick = noise(tick(t, 110), 7) > 0.9 || (t % 9000 > 8300 && tick(t, 70) % 3 === 0) ? 0.35 : 1;
  box(buf, VX - 1, VY - 1, 20, 41, P.ink);
  box(buf, VX, VY, 18, 39, P.wine);
  box(buf, VX, VY, 18, 1, P.red);
  box(buf, VX, VY, 1, 39, P.red);
  box(buf, VX + 17, VY, 1, 39, P.plum);
  box(buf, VX + 1, VY + 1, 16, 6, P.ink);
  text(buf, VX + 2, VY + 2, "SODA", flick < 1 ? P.wine : P.pink);
  if (flick === 1) glow(buf, VX + 9, VY + 4, 10, P.pink, 0.22);
  box(buf, VX + 2, VY + 9, 10, 20, "#16284a");
  box(buf, VX + 2, VY + 9, 10, 20, P.ice, 0.16 * flick);
  const cans = [P.red, P.lime, P.gold, P.sky, P.pink, P.coral, P.mint, P.white, P.violet];
  for (let row = 0; row < 4; row += 1) {
    const sy = VY + 13 + row * 5;
    box(buf, VX + 2, sy, 10, 1, P.slate);
    for (let col = 0; col < 3; col += 1) {
      const color = cans[(row * 3 + col * 2 + row) % cans.length];
      box(buf, VX + 3 + col * 3, sy - 3, 2, 3, color, 0.55 + 0.45 * flick);
      dot(buf, VX + 3 + col * 3, sy - 3, P.white, 0.6 * flick);
    }
  }
  line(buf, VX + 3, VY + 26, VX + 9, VY + 10, P.white, 0.12);
  edge(buf, VX + 1, VY + 8, 12, 22, P.ink);
  box(buf, VX + 14, VY + 9, 3, 5, P.ink);
  const key = tick(t, 400) % 6;
  for (let i = 0; i < 6; i += 1) dot(buf, VX + 14 + (i % 2) * 2, VY + 9 + Math.floor(i / 2) * 2, i === key ? P.lime : P.slate);
  box(buf, VX + 14, VY + 16, 3, 1, P.steel);
  box(buf, VX + 15, VY + 18, 1, 3, P.ink);
  dot(buf, VX + 15, VY + 23, tick(t, 500) % 2 ? P.lime : P.moss);
  box(buf, VX + 14, VY + 25, 3, 3, P.ink);
  dot(buf, VX + 15, VY + 26, P.gold);
  box(buf, VX + 2, VY + 32, 14, 5, P.ink);
  box(buf, VX + 3, VY + 33, 12, 3, P.plum);
  const drop = t % 14000;
  if (drop > 12000) {
    const fall = Math.min(1, (drop - 12000) / 300);
    box(buf, VX + 6, VY + 30 + Math.round(fall * 4), 4, 2, P.sky);
    dot(buf, VX + 6, VY + 30 + Math.round(fall * 4), P.white);
  }
  box(buf, VX, VY + 38, 18, 1, P.plum);
  glow(buf, VX + 7, VY + 19, 17, P.ice, 0.2 * flick);
  pool(buf, VX + 5, 63, 16, 6, P.ice, 0.2 * flick);
  pool(buf, VX + 5, 61, 10, 3, P.pink, 0.14 * flick);
}

function sky(buf, t) {
  const wx = 35;
  const wy = 7;
  const ww = 50;
  windowPane(buf, wx, wy, ww, 26, t, "night", "#6a6fa3");
  const pass = (t / 140) % 130;
  if (pass < ww - 2) {
    const px = wx + 1 + Math.floor(pass);
    const py = wy + 5 - Math.floor(pass / 20);
    if (px !== wx + 25) {
      dot(buf, px, py, tick(t, 350) % 2 ? P.red : P.wine);
      dot(buf, px - 1, py, P.fog, 0.5);
    }
  }
  const star = t % 11000;
  if (star < 500) {
    const k = star / 500;
    const sx = wx + 8 + Math.round(k * 12);
    const sy = wy + 2 + Math.round(k * 6);
    dot(buf, sx, sy, P.white);
    dot(buf, sx - 1, sy - 1, P.white, 0.5);
    dot(buf, sx - 2, sy - 1, P.white, 0.25);
  }
  box(buf, wx - 3, wy - 3, ww + 6, 2, "#4b3d85");
  box(buf, wx - 3, wy - 3, ww + 6, 1, P.violet);
  for (const side of [wx - 4, wx + ww + 1]) {
    box(buf, side, wy - 1, 4, 30, "#4b3d85");
    box(buf, side, wy - 1, 1, 30, P.violet);
    box(buf, side + 2, wy - 1, 1, 30, P.plum);
    box(buf, side, wy + 20, 4, 1, P.gold);
  }
  plant(buf, wx + 6, wy + 27, "tiny", t);
  plant(buf, wx + 43, wy + 27, "tiny", t + 350);
}

function moonlight(buf) {
  for (let j = 0; j < 20; j += 1) {
    const y = 58 + j;
    const x = 44 + j;
    const fade = 0.13 * (1 - j / 26);
    box(buf, x, y, 21, 1, P.ice, fade);
    box(buf, x + 24, y, 21, 1, P.ice, fade);
  }
}

function poster(buf, x, y) {
  box(buf, x, y, 11, 14, P.ink);
  box(buf, x + 1, y + 1, 9, 12, "#2d2955");
  disc(buf, x + 5, y + 5, 2, P.rose);
  box(buf, x + 2, y + 9, 7, 1, P.lilac);
  box(buf, x + 3, y + 11, 5, 1, P.violet);
}

function bin(buf, x) {
  box(buf, x, 47, 6, 10, P.teal);
  box(buf, x, 47, 1, 10, P.mint, 0.6);
  box(buf, x - 1, 46, 8, 2, P.iron);
  box(buf, x - 1, 46, 8, 1, P.slate);
  box(buf, x + 2, 50, 2, 3, P.mint);
  dot(buf, x + 4, 45, P.fog);
}

function counterEnds(buf, t) {
  const y = SEAT.y - 9;
  for (const [x, w] of [[96, 7], [133, 5]]) {
    box(buf, x, y - 2, w, 3, P.tan);
    box(buf, x, y - 2, w, 1, P.sand);
    box(buf, x, y + 1, w, 1, P.brown);
    box(buf, x, y + 2, w, 13, P.wood);
    box(buf, x, y + 2, 1, 13, P.tan, 0.6);
    box(buf, x + w - 1, y + 2, 1, 13, P.brown);
    box(buf, x + 1, y + 5, w - 2, 7, P.brown, 0.4);
  }
  box(buf, 97, y - 8, 5, 6, P.red);
  box(buf, 97, y - 8, 5, 1, P.coral);
  box(buf, 97, y - 8, 1, 6, P.coral);
  box(buf, 98, y - 6, 3, 1, P.ink);
  const wag = tick(t, 800) % 3 === 0 ? 1 : 0;
  box(buf, 98, y - 5, 2, 2 + wag, P.white);
  dot(buf, 99, y - 4, P.steel);
  dot(buf, 100, y - 9, tick(t, 900) % 2 ? P.lime : P.green);
  box(buf, 134, y - 4, 3, 2, P.gold);
  dot(buf, 135, y - 5, P.cream);
  box(buf, 133, y - 2, 5, 1, P.amber);
  if (t % 7000 < 300) { dot(buf, 132, y - 6, P.gold, 0.8); dot(buf, 138, y - 6, P.gold, 0.8); dot(buf, 135, y - 7, P.gold, 0.8); }
}

export default {
  name: "lobby",
  title: "Lobby",
  door: { side: "left", y: 77 },
  stations: [
    { x: SEAT.x, y: SEAT.y, pose: "type" },
    { x: 84, y: 77, pose: "act" },
    { x: 147, y: 77, pose: "act" },
    { x: 50, y: 77, pose: "act" },
  ],
  back(buf, t) {
    wall(buf, ["#1c1a38", "#232148", "#2a2756"], P.ink);
    wainscot(buf);
    for (let y = FLOOR; y < H; y += 8) for (let x = 0; x < W; x += 8) {
      const odd = (x / 8 + (y - FLOOR) / 8) % 2 === 0;
      box(buf, x, y, 8, 8, odd ? "#2c2a58" : "#232046");
      box(buf, x, y, 8, 1, P.lilac, odd ? 0.12 : 0.05);
      dot(buf, x, y, P.ink, 0.5);
    }
    box(buf, 0, FLOOR, W, 2, P.ink, 0.5);
    ceiling(buf, t);
    door(buf, 2, t, false, "#5b3a55");
    sky(buf, t);
    poster(buf, 20, 4);
    serving(buf, t);
    pigeonholes(buf, t);
    clock(buf, 150, 9, t);
    bin(buf, 133);
    rug(buf, 4, 63, 86, 13, P.plum, "#55204a", P.violet);
    moonlight(buf);
    for (const x of CHAIRS) waitingChair(buf, x);
    box(buf, CHAIRS[0] + 1, 55, 49, 1, P.ink);
    cat(buf, CAT, t);
    box(buf, CHAIRS[0] + 3, 47, 5, 2, P.rose);
    box(buf, CHAIRS[0] + 3, 47, 5, 1, P.white, 0.5);
    plant(buf, 91, FLOOR + 2, "fern", t);
    floorLamp(buf, 26, t);
    moth(buf, 26, t);
    vending(buf, t);
    chair(buf, SEAT.x, SEAT.y, "#3a2f66", P.violet);
    glow(buf, SEAT.x + 6, 60, 16, P.gold, 0.16);
  },
  front(buf, t) {
    desk(buf, SEAT.x, SEAT.y, t, { top: P.tan, side: P.wood, dark: P.brown, device: "monitor", glowColor: P.mint, extra: "papers" });
    counterEnds(buf, t);
  },
};
