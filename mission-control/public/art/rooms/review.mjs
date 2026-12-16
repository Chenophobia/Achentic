import { P, W, box, disc, dot, edge, frame, glow, line, noise, text, tick } from "../core.mjs";
import { FLOOR, chair, desk, planks, rug, screen, wall } from "../kit.mjs";

const PANEL = "#4a2c22";
const DEEP = "#35201a";
const VELVET = ["#5c1f3c", P.wine, "#9a3050", P.wine];
let label;

function wallpaper(buf) {
  for (let y = 6; y < 34; y += 5) for (let x = (y % 10 === 6 ? 4 : 9); x < W; x += 10) {
    dot(buf, x, y, P.gold, 0.32);
    dot(buf, x - 1, y, P.gold, 0.1); dot(buf, x + 1, y, P.gold, 0.1); dot(buf, x, y - 1, P.gold, 0.1); dot(buf, x, y + 1, P.gold, 0.1);
  }
  box(buf, 0, 0, W, 2, PANEL);
  box(buf, 0, 2, W, 1, P.amber);
  box(buf, 0, 3, W, 1, P.ink, 0.35);
}

function wainscot(buf) {
  box(buf, 0, 35, W, FLOOR - 35, PANEL);
  box(buf, 0, 33, W, 2, P.wood);
  box(buf, 0, 33, W, 1, P.tan);
  box(buf, 0, 35, W, 1, DEEP);
  for (let x = 3; x < W; x += 19) {
    box(buf, x, 38, 16, 14, DEEP);
    box(buf, x + 1, 39, 15, 13, "#55332a");
    box(buf, x + 1, 39, 15, 1, P.wood, 0.6);
    box(buf, x + 3, 41, 11, 9, PANEL);
    box(buf, x + 3, 50, 11, 1, DEEP);
  }
  box(buf, 0, FLOOR - 3, W, 3, DEEP);
  box(buf, 0, FLOOR - 3, W, 1, P.wood);
}

function curtain(buf, x, w, t, side) {
  for (let j = 4; j < FLOOR + 2; j += 1) {
    const drift = j > 30 ? Math.round(Math.sin(t / 1700 + j / 9 + side) * ((j - 30) / 26)) : 0;
    const pinch = Math.abs(j - 30) < 5 ? 2 - Math.floor(Math.abs(j - 30) / 2.5) : 0;
    for (let i = 0; i < w - pinch; i += 1) {
      const px = side > 0 ? x + w - 1 - i : x + i;
      dot(buf, px, j, VELVET[(((i + drift) % 4) + 4) % 4]);
    }
    if (j > 4 && j < FLOOR) dot(buf, side > 0 ? x + pinch : x + w - 1 - pinch, j, "#4a1830");
  }
  for (let i = 0; i < w; i += 2) dot(buf, x + i, FLOOR + 2, P.gold);
  box(buf, x, 29, w - 2, 3, P.gold);
  box(buf, x, 31, w - 2, 1, P.amber);
  if (side > 0) { box(buf, x, 29, 2, 3, "#252a55"); box(buf, x + 2, 29, w - 2, 3, P.gold); box(buf, x + 2, 31, w - 2, 1, P.amber); }
  const tx = side > 0 ? x + 3 : x + w - 4;
  const swing = Math.round(Math.sin(t / 900 + side) * 1);
  line(buf, tx, 32, tx + swing, 37, P.amber);
  box(buf, tx + swing - 1, 37, 3, 3, P.gold);
  dot(buf, tx + swing, 40, P.amber);
  box(buf, x - 1, 0, w + 2, 5, P.wine);
  box(buf, x - 1, 0, w + 2, 1, "#9a3050");
  box(buf, x - 1, 4, w + 2, 1, P.gold);
  for (let i = 0; i < w + 2; i += 3) dot(buf, x - 1 + i, 5, P.gold);
}

function sconce(buf, x, y, t, id) {
  const f = tick(t, 110);
  const tall = noise(f, id) > 0.5 ? 1 : 0;
  const lean = noise(f, id + 9) > 0.7 ? 1 : noise(f, id + 9) < 0.3 ? -1 : 0;
  const power = 0.34 + noise(tick(t, 140), id + 5) * 0.14;
  glow(buf, x, y - 2, 13, P.amber, power * 0.6);
  glow(buf, x, y - 2, 6, P.gold, power);
  box(buf, x - 3, y + 5, 7, 1, P.gold);
  box(buf, x - 2, y + 6, 5, 1, P.amber);
  box(buf, x - 1, y + 7, 3, 2, P.amber);
  dot(buf, x, y + 9, P.gold);
  box(buf, x - 1, y + 1, 2, 4, P.cream);
  dot(buf, x, y + 1, P.sand); box(buf, x, y + 2, 1, 3, P.sand);
  dot(buf, x - 1, y + 3, P.white);
  box(buf, x - 1, y - 1, 2, 2, P.gold);
  dot(buf, x - 1 + (lean > 0 ? 1 : 0), y - 2, P.coral);
  if (tall) dot(buf, x - 1 + (lean > 0 ? 1 : 0) + lean, y - 3, P.coral, 0.8);
  dot(buf, x - 1, y, P.white);
}

function banner(buf, x, y, t) {
  box(buf, x - 2, y - 1, 22, 1, P.gold);
  dot(buf, x - 3, y - 1, P.amber); dot(buf, x + 20, y - 1, P.amber);
  dot(buf, x - 3, y - 2, P.gold); dot(buf, x + 20, y - 2, P.gold);
  for (let j = 0; j < 27; j += 1) {
    const sway = j > 8 ? Math.round(Math.sin(t / 1300 + j / 7) * ((j - 8) / 19) * 1.3) : 0;
    const notch = j > 21 ? j - 21 : 0;
    for (let i = 0; i < 18; i += 1) {
      if (notch > 0 && Math.abs(i - 8.5) < notch * 1.4) continue;
      const rim = i < 2 || i > 15 || j < 2 || (notch > 0 && Math.abs(i - 8.5) < notch * 1.4 + 2);
      dot(buf, x + i + sway, y + j, rim ? (i === 1 || i === 16 || j === 1 ? P.amber : P.gold) : i > 12 ? "#6a2443" : P.wine);
    }
  }
  const cx = x + 9;
  disc(buf, cx, y + 10, 5, P.gold);
  disc(buf, cx, y + 10, 4, P.navy);
  box(buf, cx - 3, y + 8, 7, 1, P.gold);
  box(buf, cx, y + 7, 1, 6, P.gold);
  dot(buf, cx - 3, y + 9, P.amber); dot(buf, cx + 3, y + 9, P.amber);
  box(buf, cx - 4, y + 10, 3, 1, P.amber); box(buf, cx + 2, y + 10, 3, 1, P.amber);
  box(buf, cx - 1, y + 13, 3, 1, P.gold);
  dot(buf, cx, y + 6, P.cream);
}

function stanchions(buf, t) {
  for (let i = 0; i <= 22; i += 1) {
    const u = i / 22;
    const y = 55 + Math.round(4 * 4 * u * (1 - u) * 0.9 + Math.sin(t / 1900) * 0.4 * Math.sin(u * Math.PI));
    dot(buf, 13 + i, y, P.red); dot(buf, 13 + i, y + 1, P.wine);
  }
  for (const px of [13, 35]) {
    box(buf, px, 54, 1, 10, P.gold);
    box(buf, px + 1, 55, 1, 9, P.amber);
    disc(buf, px, 53, 1, P.gold); dot(buf, px, 52, P.cream);
    box(buf, px - 2, 64, 5, 1, P.gold); box(buf, px - 1, 63, 3, 1, P.amber);
    box(buf, px - 2, 65, 5, 1, P.ink, 0.35);
  }
}

function grandfather(buf, x, t) {
  box(buf, x, 18, 11, 39, P.brown);
  box(buf, x + 1, 16, 9, 2, P.wood); box(buf, x + 3, 14, 5, 2, P.wood); dot(buf, x + 5, 13, P.gold);
  box(buf, x + 1, 16, 9, 1, P.tan);
  box(buf, x, 18, 11, 10, P.wood);
  box(buf, x, 18, 1, 39, P.tan);
  box(buf, x + 10, 18, 1, 39, DEEP);
  disc(buf, x + 5, 23, 4, P.gold);
  disc(buf, x + 5, 23, 3, P.cream);
  const hand = (t / 1000) * (Math.PI * 2) / 10;
  line(buf, x + 5, 23, x + 5 + Math.round(Math.sin(hand) * 2.4), 23 - Math.round(Math.cos(hand) * 2.4), P.red);
  line(buf, x + 5, 23, x + 6, 21, P.ink);
  dot(buf, x + 5, 23, P.ink);
  box(buf, x + 2, 30, 7, 19, P.ink);
  box(buf, x + 3, 31, 5, 17, "#201a2c");
  const swing = Math.sin(t / 520);
  const bx = x + 5 + Math.round(swing * 2);
  line(buf, x + 5, 31, bx, 43, P.amber);
  disc(buf, bx, 44, 1, P.gold);
  dot(buf, bx, 43, P.cream);
  box(buf, x + 4, 33, 1, 6, P.steel, 0.5); box(buf, x + 6, 33, 1, 8, P.steel, 0.5);
  line(buf, x + 3, 36, x + 5, 32, P.white, 0.15);
  box(buf, x - 1, 51, 13, 6, P.wood);
  box(buf, x - 1, 51, 13, 1, P.tan);
  box(buf, x - 1, 56, 13, 1, DEEP);
  edge(buf, x + 2, 53, 7, 3, P.brown);
}

function seal(buf, cx, cy, t) {
  const swing = Math.round(Math.sin(t / 1100) * 1);
  for (let k = 0; k < 9; k += 1) {
    const off = Math.round((swing * k) / 8);
    box(buf, cx - 4 + off, cy + 4 + k, 3, 1, k > 6 && k % 2 ? P.wine : P.red);
    box(buf, cx + 2 + off, cy + 4 + k, 3, 1, k > 6 && k % 2 === 0 ? P.wine : P.red);
    dot(buf, cx - 2 + off, cy + 4 + k, P.wine); dot(buf, cx + 4 + off, cy + 4 + k, P.wine);
  }
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    disc(buf, cx + Math.round(Math.cos(a) * 7), cy + Math.round(Math.sin(a) * 7), 1, i % 2 ? P.amber : P.gold);
  }
  disc(buf, cx, cy, 7, P.gold);
  disc(buf, cx, cy, 5, P.amber);
  disc(buf, cx, cy, 4, P.wine);
  dot(buf, cx - 2, cy, P.gold); dot(buf, cx - 1, cy + 1, P.gold); dot(buf, cx, cy + 2, P.gold); dot(buf, cx + 1, cy + 1, P.gold); dot(buf, cx + 2, cy, P.gold); dot(buf, cx + 3, cy - 1, P.gold); dot(buf, cx + 3, cy - 2, P.cream);
  dot(buf, cx - 1, cy + 2, P.amber); dot(buf, cx, cy + 3, P.amber);
  const lap = (t % 5200) / 5200;
  if (lap < 0.22) {
    const sx = Math.round(-8 + (lap / 0.22) * 16);
    for (let j = -6; j <= 6; j += 1) if ((sx - j / 2) ** 2 + j * j < 50) dot(buf, cx + sx - Math.round(j / 2), cy + j, P.white, 0.55);
  }
  dot(buf, cx - 4, cy - 5, P.cream); dot(buf, cx - 5, cy - 4, P.cream);
}

function bench(buf, t) {
  box(buf, 52, 57, 56, 4, P.wood);
  box(buf, 52, 57, 56, 1, P.tan);
  box(buf, 52, 60, 56, 1, DEEP);
  box(buf, 53, 61, 54, 1, P.ink, 0.35);
  box(buf, 58, 44, 44, 13, "#6e4630");
  box(buf, 58, 44, 44, 1, DEEP);
  for (const px of [62, 86]) {
    box(buf, px, 46, 12, 9, P.brown);
    box(buf, px, 46, 12, 1, DEEP);
    box(buf, px + 1, 47, 11, 8, "#7a4e34");
    box(buf, px + 1, 54, 11, 1, P.wood);
  }
  box(buf, 58, 44, 3, 13, P.wood); box(buf, 58, 44, 1, 13, P.tan);
  box(buf, 99, 44, 3, 13, P.wood); box(buf, 101, 44, 1, 13, P.brown);
  disc(buf, 80, 50, 4, P.amber);
  disc(buf, 80, 50, 3, P.gold);
  box(buf, 78, 49, 5, 1, P.wine); box(buf, 80, 48, 1, 4, P.wine); dot(buf, 78, 50, P.wine); dot(buf, 82, 50, P.wine);
  dot(buf, 78, 48, P.cream);
  box(buf, 56, 41, 48, 3, P.wood);
  box(buf, 56, 41, 48, 1, P.tan);
  box(buf, 56, 43, 48, 1, P.brown);
  const lampPulse = 0.26 + 0.04 * Math.sin(t / 700);
  box(buf, 78, 40, 5, 1, P.amber);
  box(buf, 80, 36, 1, 4, P.gold);
  box(buf, 76, 33, 9, 3, P.green);
  box(buf, 77, 32, 7, 1, P.green);
  box(buf, 76, 33, 9, 1, P.lime, 0.55);
  box(buf, 76, 35, 9, 1, P.moss);
  box(buf, 77, 36, 7, 1, P.cream);
  glow(buf, 80, 38, 8, P.gold, lampPulse);
  box(buf, 73, 39, 4, 2, P.white); box(buf, 73, 40, 4, 1, P.fog);
}

function gavel(buf, t) {
  const lap = t % 4600;
  const down = (lap > 3600 && lap < 3760) || (lap > 4000 && lap < 4160) || (lap > 4380 && lap < 4520);
  const mid = (lap > 3500 && lap <= 3600) || (lap >= 3760 && lap < 3840) || (lap >= 3920 && lap <= 4000) || (lap >= 4160 && lap < 4230) || (lap >= 4310 && lap <= 4380);
  box(buf, 61, 39, 8, 2, P.brown);
  box(buf, 61, 39, 8, 1, "#6e4630");
  box(buf, 62, 38, 6, 1, P.wood);
  if (down) {
    line(buf, 66, 36, 73, 38, P.tan);
    box(buf, 63, 34, 4, 4, P.wood); box(buf, 63, 34, 4, 1, P.tan); box(buf, 63, 35, 4, 1, P.gold); box(buf, 63, 37, 4, 1, P.brown);
    dot(buf, 60, 36, P.gold); dot(buf, 59, 34, P.cream); dot(buf, 69, 33, P.gold); dot(buf, 61, 32, P.gold); dot(buf, 70, 36, P.cream);
  } else if (mid) {
    line(buf, 67, 35, 73, 38, P.tan);
    box(buf, 63, 32, 5, 4, P.wood); box(buf, 63, 32, 5, 1, P.tan); box(buf, 64, 32, 1, 4, P.gold); box(buf, 63, 35, 5, 1, P.brown);
  } else {
    line(buf, 69, 34, 73, 38, P.tan);
    box(buf, 66, 30, 5, 4, P.wood); box(buf, 66, 30, 5, 1, P.tan); box(buf, 67, 30, 1, 4, P.gold); box(buf, 69, 30, 1, 4, P.gold); box(buf, 66, 33, 5, 1, P.brown);
  }
  box(buf, 73, 38, 1, 2, P.brown);
}

function scales(buf, cx, t) {
  const tilt = Math.sin(t / 1500) * 2.4 + Math.sin(t / 370) * 0.3;
  box(buf, cx - 3, 40, 7, 1, P.amber);
  box(buf, cx - 2, 39, 5, 1, P.gold);
  box(buf, cx, 31, 1, 8, P.gold);
  dot(buf, cx + 1, 34, P.amber); dot(buf, cx + 1, 37, P.amber);
  disc(buf, cx, 30, 1, P.gold);
  dot(buf, cx, 28, P.cream);
  const ly = Math.round(31 - tilt);
  const ry = Math.round(31 + tilt);
  line(buf, cx - 7, ly, cx + 7, ry, P.gold);
  for (const [px, py] of [[cx - 7, ly], [cx + 7, ry]]) {
    line(buf, px, py, px - 2, py + 4, P.amber, 0.9);
    line(buf, px, py, px + 2, py + 4, P.amber, 0.9);
    box(buf, px - 3, py + 5, 7, 1, P.gold);
    box(buf, px - 2, py + 6, 5, 1, P.amber);
    dot(buf, px - 3, py + 5, P.cream);
  }
  box(buf, cx - 8, ly + 4, 2, 1, P.white);
  dot(buf, cx + 7, ry + 4, P.red); dot(buf, cx + 8, ry + 4, P.wine);
  dot(buf, cx, 30, P.cream);
}

function stampDesk(buf, x, t) {
  box(buf, x + 1, 47, 24, 11, P.wood);
  box(buf, x + 1, 47, 24, 1, DEEP);
  box(buf, x + 1, 48, 1, 10, P.tan);
  box(buf, x + 23, 48, 2, 10, P.brown);
  box(buf, x + 3, 49, 9, 4, P.brown); box(buf, x + 14, 49, 9, 4, P.brown);
  box(buf, x + 3, 54, 9, 3, P.brown); box(buf, x + 14, 54, 9, 3, P.brown);
  for (const [kx, ky] of [[7, 51], [18, 51], [7, 55], [18, 55]]) dot(buf, x + kx, ky, P.gold);
  box(buf, x, 44, 26, 3, "#a06a44");
  box(buf, x, 44, 26, 1, P.tan);
  box(buf, x, 46, 26, 1, P.brown);
  const lap = t % 2600;
  const count = tick(t, 2600) % 6;
  const inTall = 7 - count;
  for (let k = 0; k < inTall; k += 1) box(buf, x + 1 + (k % 2), 43 - k, 6, 1, k % 2 ? P.fog : P.white);
  for (let k = 0; k < count + 1; k += 1) {
    box(buf, x + 19 - (k % 2), 43 - k, 6, 1, k % 2 ? P.fog : P.white);
    dot(buf, x + 21 - (k % 2), 43 - k, P.green);
  }
  let px = x + 10;
  let marked = lap >= 1000;
  if (lap < 500) px = x + 2 + Math.round((lap / 500) * 8);
  if (lap > 1800) px = x + 10 + Math.round(((lap - 1800) / 800) * 9);
  box(buf, px, 43, 6, 1, P.white);
  if (marked) { box(buf, px + 1, 43, 4, 1, P.green); dot(buf, px + 2, 43, P.lime); }
  let drop = 0;
  if (lap > 600 && lap < 900) drop = Math.round(((lap - 600) / 300) ** 2 * 6);
  if (lap >= 900 && lap < 1150) drop = 6;
  if (lap >= 1150 && lap < 1600) drop = Math.round((1 - (lap - 1150) / 450) * 6);
  box(buf, x + 8, 32, 1, 12, P.amber); box(buf, x + 17, 32, 1, 12, P.amber);
  box(buf, x + 7, 31, 12, 2, P.gold);
  box(buf, x + 7, 32, 12, 1, P.amber);
  dot(buf, x + 7, 31, P.cream);
  box(buf, x + 12, 33, 2, 1 + drop, P.steel);
  box(buf, x + 13, 33, 1, 1 + drop, P.slate);
  box(buf, x + 10, 34 + drop, 6, 2, P.wine);
  box(buf, x + 10, 34 + drop, 6, 1, P.red);
  box(buf, x + 9, 36 + drop, 8, 1, P.iron);
  box(buf, x + 9, 37 + drop, 8, 1, P.green);
  box(buf, x + 11, 29, 4, 2, P.red); dot(buf, x + 11, 29, P.coral);
  if (lap >= 900 && lap < 1100) { dot(buf, x + 7, 42, P.lime); dot(buf, x + 18, 42, P.lime); dot(buf, x + 6, 40, P.white); dot(buf, x + 19, 40, P.white); glow(buf, x + 13, 42, 6, P.lime, 0.4); }
  if (lap >= 900 && lap < 2300) {
    if (label === undefined) { label = frame(31, 5); text(label, 0, 0, "APPROVED", P.lime); }
    const k = (lap - 900) / 1400;
    const fade = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    const top = 26 - Math.round(k * 4);
    const left = x - 3;
    box(buf, left - 2, top - 2, 35, 9, P.ink, 0.7 * fade);
    edge(buf, left - 2, top - 2, 35, 9, P.green);
    for (let j = 0; j < 5; j += 1) for (let i = 0; i < 31; i += 1) if (label.data[(j * 31 + i) * 4 + 3] > 0) dot(buf, left + i, top + j, P.lime, fade);
  }
}

export default {
  name: "review",
  title: "Review chamber",
  door: { side: "left", y: 77 },
  stations: [
    { x: 148, y: 77, pose: "act" },
    { x: 52, y: 73, pose: "type" },
    { x: 108, y: 73, pose: "type" },
    { x: 80, y: 77, pose: "act" },
    { x: 24, y: 77, pose: "act" },
  ],
  back(buf, t) {
    wall(buf, ["#1d2146", "#232850", P.navy], P.ink);
    wallpaper(buf);
    wainscot(buf);
    planks(buf, "#6b4532", P.brown, "#2c1a15");
    rug(buf, -3, 68, 166, 11, P.wine, P.red, P.gold);
    banner(buf, 14, 6, t);
    grandfather(buf, 35, t);
    box(buf, 52, 4, 56, 26, P.amber);
    box(buf, 52, 4, 56, 1, P.gold); box(buf, 52, 4, 1, 26, P.gold);
    box(buf, 53, 5, 54, 24, P.gold);
    box(buf, 54, 28, 53, 1, P.amber); box(buf, 106, 6, 1, 23, P.amber);
    box(buf, 76, 2, 8, 2, P.gold); box(buf, 78, 1, 4, 1, P.cream);
    screen(buf, 56, 8, 48, 19, t, "diff", P.ink);
    box(buf, 56, 8, 48, 1, P.iron);
    dot(buf, 57, 8, P.red); dot(buf, 59, 8, P.gold); dot(buf, 61, 8, P.green);
    glow(buf, 80, 18, 30, P.blue, 0.12);
    sconce(buf, 113, 13, t, 1);
    seal(buf, 131, 12, t);
    bench(buf, t);
    scales(buf, 92, t);
    gavel(buf, t);
    stampDesk(buf, 118, t);
    curtain(buf, 0, 11, t, -1);
    curtain(buf, 149, 11, t, 1);
    sconce(buf, 48, 13, t, 2);
    stanchions(buf, t);
    chair(buf, 52, 73, P.wine, P.red);
    chair(buf, 108, 73, P.wine, P.red);
  },
  front(buf, t) {
    desk(buf, 52, 73, t, { top: P.wood, side: P.brown, dark: DEEP, device: "monitor", glowColor: P.gold, extra: "papers" });
    desk(buf, 108, 73, t, { top: P.wood, side: P.brown, dark: DEEP, device: "laptop", glowColor: P.coral, extra: "mug" });
  },
};
