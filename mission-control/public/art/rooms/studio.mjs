import { P, box, disc, dot, edge, glow, line, noise, tick } from "../core.mjs";
import { FLOOR, chair, desk, planks, rug, wall } from "../kit.mjs";

const WIRE = "#8f7aa6";
const BULBS = [P.gold, P.pink, P.mint, P.lilac, P.coral];
const WHEEL = [P.red, P.coral, P.amber, P.gold, P.lime, P.green, P.mint, P.sky, P.blue, P.violet, P.lilac, P.pink];

function bigWindow(buf, x, y, w, h, t) {
  const put = (px, py, color, alpha = 1) => {
    if (px >= x && px < x + w && py >= y && py < y + h) dot(buf, px, py, color, alpha);
  };
  const sky = ["#7cc6f6", "#93d3f6", P.ice, "#c6ecf8", "#e4f4f4"];
  sky.forEach((color, index) => box(buf, x, y + index * 6, w, 6, color));
  disc(buf, x + w - 9, y + 6, 3, P.cream);
  glow(buf, x + w - 9, y + 6, 8, P.gold, 0.35);
  for (let i = 0; i < w; i += 1) {
    const far = Math.round(8 + Math.sin(i / 9) * 2.6 + Math.sin(i / 4 + 1) * 1.2);
    box(buf, x + i, y + h - far, 1, far, "#b3b2e2");
    if (i % 23 === 9) box(buf, x + i, y + h - far, 2, 1, P.white);
  }
  for (let i = 0; i < w; i += 1) {
    const mid = Math.round(5 + Math.sin(i / 7 + 2) * 1.8);
    box(buf, x + i, y + h - mid, 1, mid, "#9bd49a");
    const near = Math.round(2.4 + Math.sin(i / 11 + 4) * 1.5);
    box(buf, x + i, y + h - near, 1, near, "#62bf73");
  }
  for (const [hx, roof] of [[13, P.coral], [38, P.pink], [57, P.violet]]) {
    box(buf, x + hx, y + h - 7, 4, 3, P.cream);
    box(buf, x + hx - 1, y + h - 8, 6, 1, roof);
    box(buf, x + hx, y + h - 9, 4, 1, roof);
    dot(buf, x + hx + 1, y + h - 6, P.slate);
  }
  for (const tx of [6, 24, 30, 48, 66]) {
    disc(buf, x + tx, y + h - 6, 1, P.moss);
    dot(buf, x + tx, y + h - 7, P.green);
    dot(buf, x + tx, y + h - 4, P.brown);
  }
  const clouds = [[1 / 620, 2, 0, 1], [1 / 980, 8, 31, 0], [1 / 1500, 13, 58, 1]];
  for (const [speed, level, offset, big] of clouds) {
    const cx = Math.floor(x + ((t * speed + offset) % (w + 22)) - 16);
    const rows = big ? [[4, 5], [1, 11], [0, 14]] : [[2, 4], [0, 9]];
    rows.forEach(([shift, wide], j) => {
      for (let i = 0; i < wide; i += 1) put(cx + shift + i, y + level + j, P.white);
    });
    const last = rows.at(-1);
    for (let i = 1; i < last[1] - 1; i += 1) put(cx + last[0] + i, y + level + rows.length, "#d3ebf8");
  }
  const lap = t % 11000;
  if (lap < 5200) {
    const bx = Math.floor(x - 4 + (lap / 5200) * (w + 8));
    const by = Math.round(y + 12 + Math.sin(lap / 600) * 2.5);
    const up = tick(t, 160) % 2 === 0;
    put(bx, by, P.iron); put(bx + 1, by, P.iron);
    put(bx - 1, by + (up ? -1 : 1), P.iron); put(bx + 2, by + (up ? -1 : 1), P.iron);
    put(bx - 2, by + (up ? -2 : 1), P.iron); put(bx + 3, by + (up ? -2 : 1), P.iron);
    put(bx - 7, by + 3, P.slate); put(bx - 6, by + 3 + (up ? 1 : -1), P.slate); put(bx - 8, by + 3 + (up ? 1 : -1), P.slate);
  }
  line(buf, x + 3, y + h - 3, x + 12, y + 2, P.white, 0.2);
  line(buf, x + 6, y + h - 3, x + 15, y + 2, P.white, 0.12);
  line(buf, x + 50, y + h - 3, x + 59, y + 2, P.white, 0.14);
  box(buf, x + 23, y, 2, h, P.white);
  box(buf, x + 46, y, 2, h, P.white);
  box(buf, x, y + 9, w, 1, P.white);
  box(buf, x + 24, y, 1, h, P.fog);
  box(buf, x + 47, y, 1, h, P.fog);
  edge(buf, x - 1, y - 1, w + 2, h + 2, P.white);
  edge(buf, x - 2, y - 2, w + 4, h + 4, "#d9b6cf");
  box(buf, x - 1, y - 1, w + 2, 1, P.white);
  box(buf, x - 4, y + h + 1, w + 8, 2, P.white);
  box(buf, x - 4, y + h + 3, w + 8, 1, "#d9b6cf");
  box(buf, x - 3, y + h + 4, w + 6, 1, "#e6c3cd", 0.7);
}

function cat(buf, x, y, t) {
  box(buf, x, y - 4, 9, 4, P.amber);
  box(buf, x + 1, y - 5, 7, 1, P.amber);
  box(buf, x, y - 1, 9, 1, P.orange);
  box(buf, x + 3, y - 5, 1, 3, P.orange); box(buf, x + 6, y - 5, 1, 3, P.orange);
  box(buf, x - 3, y - 6, 5, 5, P.amber);
  dot(buf, x - 3, y - 7, P.amber); dot(buf, x + 1, y - 7, P.amber);
  dot(buf, x - 3, y - 6, P.orange); dot(buf, x + 1, y - 6, P.orange);
  box(buf, x - 2, y - 2, 3, 1, P.cream);
  const blink = tick(t, 300) % 14 === 0;
  dot(buf, x - 2, y - 4, blink ? P.amber : P.ink); dot(buf, x, y - 4, blink ? P.amber : P.ink);
  dot(buf, x - 1, y - 3, P.pink);
  const swish = [0, 1, 2, 1, 0, -1, 0, 0][tick(t, 260) % 8];
  dot(buf, x + 9, y - 1, P.amber);
  dot(buf, x + 10, y, P.amber); dot(buf, x + 10, y + 1, P.amber);
  dot(buf, x + 10 + (swish > 0 ? 1 : swish < 0 ? -1 : 0), y + 2, P.amber);
  dot(buf, x + 10 + swish, y + 3, P.orange);
}

function fairy(buf, t, anchors) {
  let n = 0;
  for (let a = 0; a < anchors.length - 1; a += 1) {
    const x0 = anchors[a];
    const span = anchors[a + 1] - x0;
    const droop = Math.min(5, span / 13);
    for (let i = 0; i <= span; i += 1) {
      const u = i / span;
      const y = 1 + Math.round(droop * 4 * u * (1 - u));
      dot(buf, x0 + i, y, WIRE);
      if (i % 6 !== 3) continue;
      const color = BULBS[n % BULBS.length];
      const lit = noise(n, tick(t, 380 + (n % 5) * 110)) > 0.3;
      dot(buf, x0 + i, y + 1, color);
      dot(buf, x0 + i, y + 2, color);
      if (lit) { dot(buf, x0 + i, y + 1, P.white, 0.6); glow(buf, x0 + i, y + 2, 4, color, 0.4); }
      else dot(buf, x0 + i, y + 2, P.plum, 0.35);
      n += 1;
    }
  }
}

function hanging(buf, x, t, seed, pot = P.white, band = P.rose) {
  line(buf, x, 0, x - 3, 7, P.tan); line(buf, x, 0, x + 3, 7, P.tan);
  box(buf, x - 3, 8, 7, 5, pot);
  box(buf, x - 3, 10, 7, 1, band);
  box(buf, x + 3, 8, 1, 5, P.fog);
  box(buf, x - 2, 13, 5, 1, P.steel);
  disc(buf, x, 6, 3, P.green);
  dot(buf, x - 2, 5, P.lime); dot(buf, x, 4, P.lime); dot(buf, x + 2, 6, P.moss); dot(buf, x - 1, 7, P.moss);
  const vines = [[-4, 13], [-2, 8], [1, 16], [3, 10], [5, 14]];
  vines.forEach(([off, len], index) => {
    for (let k = 0; k < len; k += 1) {
      const bend = Math.sin(t / 1100 + seed + index * 1.3) * 2.2 * (k / len) ** 1.4;
      const vx = x + off + Math.round(bend) + (off < 0 ? -Math.min(1, k) : Math.min(1, k) * (off > 2 ? 1 : 0));
      dot(buf, vx, 7 + k, k % 2 === 0 ? P.green : P.moss);
      if (k % 3 === 1) dot(buf, vx + (k % 2 === 0 ? 1 : -1), 7 + k, P.lime);
      if (k === len - 1) dot(buf, vx, 8 + k, P.lime);
    }
  });
}

function moodBoard(buf, x, y, t) {
  box(buf, x - 1, y - 1, 34, 28, P.wood);
  box(buf, x - 1, y - 1, 34, 1, P.tan);
  box(buf, x, y, 32, 26, "#dcb07c");
  box(buf, x, y, 32, 1, "#c99a66");
  box(buf, x, y + 27, 33, 1, "#d9b6cf");
  line(buf, x + 3, y + 4, x + 28, y + 9, P.red, 0.7);
  const swatches = [P.pink, P.lilac, P.mint, P.gold];
  box(buf, x + 2, y + 2, 13, 7, P.white);
  swatches.forEach((color, i) => box(buf, x + 3 + i * 3, y + 3, 2, 4, color));
  dot(buf, x + 8, y + 2, P.red);
  box(buf, x + 18, y + 2, 9, 10, P.white);
  box(buf, x + 19, y + 3, 7, 6, P.ice);
  box(buf, x + 19, y + 7, 7, 2, P.green);
  disc(buf, x + 24, y + 4, 1, P.gold);
  dot(buf, x + 22, y + 2, P.blue);
  box(buf, x + 26, y + 12, 1, 1, "#c99a66");
  box(buf, x + 2, y + 11, 8, 9, P.white);
  box(buf, x + 3, y + 12, 6, 5, P.rose);
  disc(buf, x + 6, y + 14, 1, P.wine);
  dot(buf, x + 6, y + 11, P.gold);
  const day = [P.coral, P.mint, P.lilac, P.gold, P.sky, P.pink][tick(t, 2300) % 6];
  box(buf, x + 12, y + 13, 7, 7, P.cream);
  box(buf, x + 13, y + 14, 5, 3, day);
  box(buf, x + 13, y + 18, 4, 1, P.steel);
  dot(buf, x + 15, y + 13, P.red);
  const lift = tick(t, 900) % 5 === 0 ? 1 : 0;
  box(buf, x + 21, y + 14, 9, 9, P.gold);
  box(buf, x + 21, y + 14, 9, 1, P.amber);
  box(buf, x + 23, y + 17, 5, 1, P.orange); box(buf, x + 23, y + 19, 4, 1, P.orange);
  if (lift) { box(buf, x + 28, y + 21, 2, 2, "#dcb07c"); dot(buf, x + 28, y + 21, P.amber); }
  else dot(buf, x + 29, y + 22, P.amber);
  dot(buf, x + 25, y + 14, P.red);
  box(buf, x + 3, y + 22, 3, 3, P.violet); box(buf, x + 7, y + 22, 3, 3, P.teal); box(buf, x + 11, y + 22, 3, 3, P.coral); box(buf, x + 15, y + 22, 3, 3, P.cream);
}

function draftingTable(buf, x, y, t) {
  box(buf, x + 2, y + 11, 2, 9, P.wood); box(buf, x + 15, y + 11, 2, 9, P.wood);
  box(buf, x + 3, y + 11, 1, 9, P.brown); box(buf, x + 16, y + 11, 1, 9, P.brown);
  box(buf, x + 2, y + 16, 15, 1, P.brown);
  box(buf, x + 1, y + 20, 4, 1, P.brown); box(buf, x + 14, y + 20, 4, 1, P.brown);
  box(buf, x - 1, y, 21, 11, P.tan);
  box(buf, x, y, 19, 10, P.cream);
  box(buf, x - 1, y, 21, 1, P.sand);
  box(buf, x - 1, y + 10, 21, 2, P.wood);
  box(buf, x - 1, y + 10, 21, 1, P.sand);
  box(buf, x + 1, y + 2, 8, 7, P.green);
  for (let j = 0; j < 3; j += 1) for (let i = 0; i < 3; i += 1) dot(buf, x + 2 + i * 3, y + 3 + j * 2, P.lime);
  edge(buf, x + 1, y + 2, 8, 7, P.moss);
  box(buf, x + 10, y + 1, 8, 8, P.white);
  const grown = tick(t, 220) % 30;
  for (let i = 0; i < Math.min(grown, 6); i += 1) dot(buf, x + 11 + i, y + 7 - Math.floor(i * 0.7), P.blue);
  if (grown > 8) box(buf, x + 11, y + 2, Math.min(grown - 8, 5), 1, P.pink);
  if (grown > 15) edge(buf, x + 14, y + 5, 3, 3, P.violet);
  if (grown < 26) dot(buf, x + 11 + Math.min(grown, 6), y + 6 - Math.floor(Math.min(grown, 6) * 0.7), P.red);
  box(buf, x + 3, y + 9, 9, 1, P.gold);
  line(buf, x + 19, y + 1, x + 17, y - 6, P.slate);
  line(buf, x + 17, y - 6, x + 12, y - 8, P.slate);
  dot(buf, x + 17, y - 6, P.iron);
  box(buf, x + 9, y - 9, 5, 2, P.violet);
  box(buf, x + 9, y - 9, 5, 1, P.lilac);
  box(buf, x + 10, y - 7, 3, 1, P.cream);
  const pulse = 0.3 + 0.06 * Math.sin(t / 500);
  glow(buf, x + 11, y - 4, 8, P.gold, pulse);
  for (let j = 0; j < 7; j += 1) box(buf, x + 10 - Math.floor(j / 2), y - 6 + j, 3 + j, 1, P.gold, 0.1);
}

function rolls(buf, x, t) {
  const tubes = [[x + 1, 33, P.white], [x + 4, 28, P.rose], [x + 7, 36, P.cream], [x + 2, 39, P.ice]];
  for (const [tx, top, color] of tubes) {
    box(buf, tx, top, 3, FLOOR - top, color);
    box(buf, tx + 2, top, 1, FLOOR - top, P.fog);
    box(buf, tx, top, 3, 1, P.steel);
    dot(buf, tx + 1, top, P.iron);
  }
  box(buf, x, 46, 11, 13, P.lilac);
  box(buf, x, 46, 11, 1, P.white);
  for (let i = 1; i < 11; i += 2) box(buf, x + i, 47, 1, 11, P.violet, 0.55);
  box(buf, x, 51, 11, 1, P.violet); box(buf, x, 58, 11, 1, P.violet);
  if (tick(t, 1700) % 4 === 0) dot(buf, x + 5, 27, P.white);
}

function poster(buf, x, y) {
  box(buf, x + 1, y + 1, 17, 22, "#d9b6cf");
  box(buf, x, y, 17, 22, P.white);
  box(buf, x, y, 17, 1, P.fog);
  const cx = x + 8;
  const cy = y + 9;
  for (let j = -6; j <= 6; j += 1) for (let i = -6; i <= 6; i += 1) {
    const far = i * i + j * j;
    if (far > 40 || far < 5) continue;
    const turn = (Math.atan2(j, i) / (Math.PI * 2) + 1.25) % 1;
    dot(buf, cx + i, cy + j, WHEEL[Math.floor(turn * 12) % 12]);
  }
  dot(buf, cx, cy, P.ink);
  for (let i = 0; i < 5; i += 1) box(buf, x + 2 + i * 3, y + 18, 2, 2, [P.red, P.gold, P.green, P.sky, P.violet][i]);
  dot(buf, x + 8, y, P.red);
}

function potShelf(buf, x, y, t) {
  box(buf, x, y, 22, 2, P.tan);
  box(buf, x, y, 22, 1, P.sand);
  box(buf, x + 2, y + 2, 1, 3, P.wood); box(buf, x + 19, y + 2, 1, 3, P.wood);
  box(buf, x + 1, y + 2, 21, 1, "#d9b6cf");
  const colors = [P.pink, P.gold, P.mint, P.lilac];
  colors.forEach((color, i) => {
    const px = x + 1 + i * 4;
    box(buf, px, y - 5, 3, 5, color);
    box(buf, px + 2, y - 5, 1, 5, P.plum, 0.25);
    box(buf, px, y - 6, 3, 1, P.white);
    box(buf, px, y - 3, 3, 1, P.white, 0.75);
    box(buf, px, y - 1, 3, 1, P.plum, 0.25);
  });
  box(buf, x + 17, y - 6, 4, 6, P.ice);
  box(buf, x + 17, y - 6, 1, 6, P.white);
  line(buf, x + 18, y - 6, x + 17, y - 12, P.wood); dot(buf, x + 17, y - 13, P.pink); dot(buf, x + 17, y - 12, P.pink);
  line(buf, x + 19, y - 6, x + 19, y - 11, P.wood); dot(buf, x + 19, y - 12, P.sky);
  line(buf, x + 20, y - 6, x + 22, y - 10, P.wood); dot(buf, x + 22, y - 11, P.gold);
  dot(buf, x + 3, y - 4, P.pink); dot(buf, x + 3, y - 3, P.pink);
  const fall = t % 2600;
  dot(buf, x + 3, y + 2, P.pink);
  if (fall < 700) dot(buf, x + 3, y + 3 + (fall > 400 ? 1 : 0), P.pink);
  else if (fall < 1500) { const drop = Math.floor(((fall - 700) / 800) ** 2 * 9); dot(buf, x + 3, y + 5 + drop, P.pink); dot(buf, x + 3, y + 4 + drop, P.rose); }
  box(buf, x + 1, FLOOR + 2, 5, 1, P.pink);
  box(buf, x + 2, FLOOR + 1, 3, 1, P.rose);
  if (fall >= 1500 && fall < 1800) { dot(buf, x + 1, FLOOR, P.pink); dot(buf, x + 5, FLOOR, P.pink); }
}

const LAYERS = [
  (i, j) => (j < 4 ? P.ice : j < 8 ? "#c6ecf8" : j < 12 ? P.rose : j < 15 ? P.peach : undefined),
  (i, j) => ((i - 9) * (i - 9) + (j - 6) * (j - 6) <= 6 ? ((i - 9) * (i - 9) + (j - 6) * (j - 6) <= 2 ? P.cream : P.gold) : undefined),
  (i, j) => (j >= 13 + Math.round(Math.sin(i / 2.6) * 1.6) ? (j < 16 ? P.lilac : P.violet) : undefined),
  (i, j) => (j >= 17 + Math.round(Math.sin(i / 3 + 2) * 1.4) ? (j < 19 + Math.round(Math.sin(i / 3 + 2)) ? P.lime : P.green) : undefined),
  (i, j) => ((i === 3 && j > 11 && j < 20) ? P.brown : ((i - 3) * (i - 3) + (j - 10) * (j - 10) <= 5 ? ((i + j) % 3 === 0 ? P.rose : P.pink) : undefined)),
  (i, j) => (j > 18 && (i * 5 + j * 3) % 7 === 0 ? [P.red, P.gold, P.white][(i + j) % 3] : undefined),
];

function easel(buf, x, y, t) {
  const cw = 14;
  const ch = 22;
  line(buf, x + 2, y + ch + 3, x, FLOOR + 6, P.wood);
  line(buf, x + 3, y + ch + 3, x + 1, FLOOR + 6, P.brown);
  line(buf, x + cw - 1, y + ch + 3, x + cw + 1, FLOOR + 6, P.wood);
  line(buf, x + cw, y + ch + 3, x + cw + 2, FLOOR + 6, P.brown);
  box(buf, x + 7, y + ch + 3, 2, FLOOR + 2 - y - ch - 3, P.brown);
  box(buf, x + 7, y - 4, 2, 5, P.wood);
  box(buf, x + 6, y - 2, 4, 2, P.tan);
  box(buf, x, y, cw + 2, ch + 2, P.tan);
  box(buf, x + 1, y + 1, cw, ch, P.white);
  box(buf, x + cw + 1, y + 1, 1, ch + 1, P.wood);
  box(buf, x + 1, y + ch + 1, cw + 1, 1, P.wood);
  const lap = (t % 32000) / 32000;
  const total = cw * ch;
  const at = lap < 0.86 ? (lap / 0.86) * LAYERS.length : lap < 0.96 ? LAYERS.length : -1;
  if (at >= 0) {
    for (let j = 0; j < ch; j += 1) for (let i = 0; i < cw; i += 1) {
      const order = (j * cw + (j % 2 === 0 ? i : cw - 1 - i)) / total;
      for (let layer = 0; layer < LAYERS.length; layer += 1) {
        if (layer + order > at) break;
        const color = LAYERS[layer](i, j);
        if (color !== undefined) dot(buf, x + 1 + i, y + 1 + j, color);
      }
    }
    if (at < LAYERS.length) {
      const frac = at % 1;
      const row = Math.min(ch - 1, Math.floor(frac * ch));
      const col = Math.floor((frac * ch - row) * cw);
      dot(buf, x + 1 + (row % 2 === 0 ? col : cw - 1 - col), y + 1 + row, P.white, 0.7);
    }
  } else if (tick(t, 120) % 2 === 0) box(buf, x + 1, y + 1, cw, ch, P.cream, 0.5);
  box(buf, x - 1, y + ch + 2, cw + 4, 2, P.wood);
  box(buf, x - 1, y + ch + 2, cw + 4, 1, P.tan);
  box(buf, x + 2, y + ch + 1, 2, 1, P.pink); box(buf, x + 5, y + ch + 1, 2, 1, P.sky); box(buf, x + 10, y + ch + 1, 3, 1, P.gold);
}

function sideboard(buf, x, y, t) {
  box(buf, x, y, 36, 11, P.white);
  box(buf, x, y, 36, 1, P.cream);
  box(buf, x, y + 1, 36, 1, P.fog);
  box(buf, x + 35, y + 1, 1, 10, P.fog);
  box(buf, x + 1, y + 11, 2, 2, P.steel); box(buf, x + 33, y + 11, 2, 2, P.steel);
  const fronts = [P.rose, P.lilac, P.mint, P.cream];
  fronts.forEach((color, i) => {
    box(buf, x + 2 + i * 8, y + 3, 7, 7, color);
    box(buf, x + 2 + i * 8, y + 9, 7, 1, P.plum, 0.2);
    box(buf, x + 4 + i * 8, y + 5, 3, 1, P.white);
  });
  box(buf, x + 2, y - 2, 8, 2, P.violet); box(buf, x + 3, y - 4, 7, 2, P.pink); box(buf, x + 2, y - 5, 6, 1, P.mint);
  box(buf, x + 2, y - 2, 1, 2, P.lilac); box(buf, x + 3, y - 4, 1, 2, P.rose);
  box(buf, x + 27, y - 5, 4, 5, P.sky); box(buf, x + 27, y - 5, 1, 5, P.ice); box(buf, x + 28, y - 6, 2, 1, P.ice);
  const nod = tick(t, 850) % 2;
  line(buf, x + 28, y - 6, x + 26 - nod, y - 11, P.green); line(buf, x + 29, y - 6, x + 29, y - 12, P.green); line(buf, x + 29, y - 6, x + 32 + nod, y - 10, P.green);
  disc(buf, x + 26 - nod, y - 12, 1, P.pink); disc(buf, x + 29, y - 13, 1, P.gold); disc(buf, x + 32 + nod, y - 11, 1, P.rose);
  dot(buf, x + 26 - nod, y - 12, P.gold); dot(buf, x + 29, y - 13, P.orange); dot(buf, x + 32 + nod, y - 11, P.wine);
}

function sunPatches(buf, t) {
  const warm = 0.15 + 0.03 * Math.sin(t / 2100);
  for (const px of [48, 72, 95]) for (let j = 0; j < 80 - FLOOR; j += 1) box(buf, px + Math.floor(j * 0.55), FLOOR + j, 17, 1, P.white, warm + 0.05);
}

function motes(buf, t) {
  for (let i = 0; i < 9; i += 1) {
    const lap = (t / (5200 + i * 480) + noise(i, 3)) % 1;
    const mx = 50 + noise(i, 8) * 62 + Math.sin(t / 1300 + i * 2) * 2 + lap * 6;
    const my = 43 + lap * 22;
    dot(buf, mx, my, P.white, 0.55 * Math.sin(lap * Math.PI));
  }
}

export default {
  name: "studio",
  title: "Design studio",
  door: { side: "left", y: 77 },
  stations: [
    { x: 130, y: 77, pose: "act" },
    { x: 52, y: 73, pose: "type" },
    { x: 100, y: 73, pose: "type" },
    { x: 14, y: 77, pose: "act" },
    { x: 79, y: 77, pose: "act" },
  ],
  back(buf, t) {
    wall(buf, ["#f1cdd9", "#f5d9dc", "#f9e6dc"], P.lilac);
    for (let x = 6; x < 160; x += 12) box(buf, x, 0, 1, FLOOR - 3, P.white, 0.16);
    box(buf, 0, FLOOR - 3, 160, 1, P.white);
    box(buf, 0, FLOOR - 1, 160, 1, P.violet, 0.5);
    planks(buf, "#efd9b2", P.sand, P.tan);
    bigWindow(buf, 44, 9, 70, 30, t);
    cat(buf, 97, 40, t);
    box(buf, 50, 36, 4, 4, P.coral); box(buf, 50, 36, 4, 1, P.orange);
    box(buf, 51, 31, 2, 5, P.green); dot(buf, 50, 33, P.green); dot(buf, 53, 32, P.green); dot(buf, 51, 30, P.pink); dot(buf, 52, 31, P.lime);
    moodBoard(buf, 4, 9, t);
    poster(buf, 120, 9);
    potShelf(buf, 117, 46, t);
    sideboard(buf, 56, 46, t);
    rolls(buf, 0, t);
    draftingTable(buf, 23, 38, t);
    fairy(buf, t, [-3, 40, 116, 150, 163]);
    hanging(buf, 40, t, 0);
    hanging(buf, 116, t, 2.1, P.cream, P.lilac);
    hanging(buf, 150, t, 4.4, P.white, P.mint);
    rug(buf, 34, 63, 94, 15, P.lilac, P.rose, P.white);
    box(buf, 134, 61, 26, 6, P.cream);
    box(buf, 134, 66, 26, 1, P.sand);
    box(buf, 133, 62, 1, 4, P.cream);
    box(buf, 139, 63, 3, 1, P.pink); box(buf, 150, 64, 2, 1, P.sky); dot(buf, 146, 62, P.gold); dot(buf, 155, 63, P.violet);
    sunPatches(buf, t);
    easel(buf, 140, 35, t);
    box(buf, 24, 60, 5, 5, P.steel); box(buf, 24, 60, 5, 1, P.fog); box(buf, 25, 59, 3, 1, P.sky);
    box(buf, 31, 61, 4, 4, P.steel); box(buf, 31, 61, 4, 1, P.fog); box(buf, 32, 60, 2, 1, P.coral);
    chair(buf, 52, 73, P.pink, P.rose);
    chair(buf, 100, 73, P.violet, P.lilac);
    motes(buf, t);
  },
  front(buf, t) {
    desk(buf, 52, 73, t, { top: P.cream, side: P.sand, dark: P.tan, device: "monitor", glowColor: P.pink, extra: "plant" });
    desk(buf, 100, 73, t, { top: P.cream, side: P.sand, dark: P.tan, device: "laptop", glowColor: P.lilac, extra: "papers" });
  },
};
