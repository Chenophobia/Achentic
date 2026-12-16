import { H, P, W, box, checker, disc, dot, edge, glow, line, noise, text, tick } from "./core.mjs";

export const FLOOR = 56;

export function wall(buf, colors = [P.navy, "#343a6b", "#3d4479"], trim = P.night) {
  const each = Math.ceil(FLOOR / colors.length);
  colors.forEach((color, index) => box(buf, 0, index * each, W, each, color));
  for (let index = 1; index < colors.length; index += 1) checker(buf, 0, index * each - 1, W, 1, colors[index]);
  box(buf, 0, FLOOR - 3, W, 3, trim);
  box(buf, 0, FLOOR - 3, W, 1, colors.at(-1));
}

export function planks(buf, light = P.tan, dark = P.wood, gap = P.brown) {
  box(buf, 0, FLOOR, W, H - FLOOR, light);
  let row = 0;
  for (let y = FLOOR; y < H; y += 5 + (row % 2)) {
    box(buf, 0, y, W, 1, gap, 0.7);
    box(buf, 0, y + 1, W, 1, P.cream, 0.12);
    const shift = Math.floor(noise(row, 77) * 40);
    for (let x = shift; x < W; x += 47) box(buf, x, y + 1, 1, 5, gap, 0.55);
    for (let x = 0; x < W; x += 1) if (noise(x, y) > 0.9) box(buf, x, y + 2 + Math.floor(noise(y, x) * 3), 2 + Math.floor(noise(x, 9) * 3), 1, dark, 0.55);
    row += 1;
  }
  box(buf, 0, FLOOR, W, 2, dark, 0.55);
}

export function tiles(buf, a = P.fog, b = P.steel, size = 8) {
  for (let y = FLOOR; y < H; y += size) for (let x = 0; x < W; x += size) {
    const odd = ((x / size) + ((y - FLOOR) / size)) % 2 === 0;
    box(buf, x, y, size, size, odd ? a : b);
    box(buf, x, y, size, 1, P.white, odd ? 0.35 : 0.12);
  }
  box(buf, 0, FLOOR, W, 2, P.iron, 0.4);
}

export function carpet(buf, base = P.teal, fleck = "#173f4a", light = P.mint) {
  box(buf, 0, FLOOR, W, H - FLOOR, base);
  for (let y = FLOOR; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const n = noise(x * 3, y * 7);
    if (n > 0.8) dot(buf, x, y, fleck);
    else if (n < 0.05) dot(buf, x, y, light, 0.5);
  }
  box(buf, 0, FLOOR, W, 2, P.ink, 0.35);
}

const SKIES = {
  day: { sky: [P.sky, "#6fc0f8", P.ice], far: "#7d9cc9", near: "#4f6aa3", lit: P.gold, stars: false },
  dusk: { sky: ["#3b2a66", P.wine, P.coral, P.gold], far: "#4a2f5e", near: "#2a1d40", lit: P.gold, stars: false },
  night: { sky: ["#0d0b1a", P.night, "#2a2f5b"], far: "#1c1a33", near: "#131126", lit: P.gold, stars: true },
};

export function skyline(buf, x, y, w, h, t, time = "night") {
  const look = SKIES[time];
  const each = Math.ceil(h / look.sky.length);
  look.sky.forEach((color, index) => box(buf, x, y + index * each, w, Math.min(each, h - index * each), color));
  if (look.stars) for (let i = 0; i < w * h / 14; i += 1) {
    const sx = x + Math.floor(noise(i, 1) * w);
    const sy = y + Math.floor(noise(i, 2) * h * 0.6);
    if ((tick(t, 400) + i) % 7 !== 0) dot(buf, sx, sy, P.white, 0.5 + noise(i, 3) * 0.5);
  }
  if (time === "night") { disc(buf, x + w - 7, y + 6, 3, P.cream); disc(buf, x + w - 6, y + 5, 2, look.sky[0]); }
  if (time === "day") {
    const drift = (t / 900) % (w + 16);
    for (const [offset, level] of [[0, 4], [w / 2, 9]]) {
      const cx = x + ((drift + offset) % (w + 16)) - 8;
      for (let i = 0; i < 9; i += 1) for (let j = 0; j < 3; j += 1) if (cx + i >= x && cx + i < x + w && !(j === 0 && (i < 2 || i > 6))) dot(buf, cx + i, y + level + j, P.white);
    }
  }
  if (time === "dusk") disc(buf, x + Math.floor(w * 0.3), y + h - 6, 4, P.gold);
  for (let i = 0; i < w; i += 5) {
    const tall = 4 + Math.floor(noise(i, 11) * (h * 0.45));
    box(buf, x + i, y + h - tall, 5, tall, look.far);
  }
  for (let i = 0; i < w; i += 7) {
    const tall = 3 + Math.floor(noise(i, 23) * (h * 0.4));
    const wide = Math.min(6, x + w - (x + i));
    box(buf, x + i, y + h - tall, wide, tall, look.near);
    for (let wy = y + h - tall + 1; wy < y + h - 1; wy += 2) for (let wx = x + i + 1; wx < x + i + wide - 1; wx += 2) {
      const on = noise(wx * 5, wy * 3 + Math.floor(t / 2600 + noise(wx, wy) * 4)) > (time === "day" ? 0.9 : 0.5);
      if (on) dot(buf, wx, wy, look.lit, time === "day" ? 0.5 : 1);
    }
  }
}

export function windowPane(buf, x, y, w, h, t, time = "night", frame = P.cream) {
  skyline(buf, x, y, w, h, t, time);
  line(buf, x + 2, y + h - 3, x + 7, y + 2, P.white, 0.18);
  line(buf, x + 5, y + h - 3, x + 10, y + 2, P.white, 0.12);
  edge(buf, x - 1, y - 1, w + 2, h + 2, frame);
  box(buf, x + Math.floor(w / 2), y, 1, h, frame);
  box(buf, x - 2, y + h + 1, w + 4, 2, frame);
  box(buf, x - 2, y + h + 2, w + 4, 1, P.steel, 0.6);
}

export function screen(buf, x, y, w, h, t, kind = "code", bezel = P.ink) {
  box(buf, x - 1, y - 1, w + 2, h + 2, bezel);
  box(buf, x, y, w, h, "#10142a");
  const step = tick(t, 140);
  if (kind === "code") {
    const scroll = tick(t, 260);
    for (let row = 0; row < Math.floor((h - 1) / 2); row += 1) {
      const id = row + scroll;
      const indent = Math.floor(noise(id, 5) * 4);
      const length = 2 + Math.floor(noise(id, 9) * (w - indent - 3));
      const color = [P.mint, P.gold, P.pink, P.sky, P.lime, P.fog][Math.floor(noise(id, 13) * 6)];
      box(buf, x + 1 + indent, y + 1 + row * 2, Math.min(length, w - indent - 2), 1, color);
      if (noise(id, 17) > 0.6) box(buf, x + 1 + indent, y + 1 + row * 2, 2, 1, P.violet);
    }
    if (step % 4 < 2) dot(buf, x + 2 + (step % (w - 4)), y + h - 2, P.white);
  }
  if (kind === "tests") {
    const rows = Math.floor((h - 1) / 2);
    const done = step % (rows * 3 + 10);
    for (let row = 0; row < rows; row += 1) {
      const ok = noise(row, Math.floor(t / (140 * (rows * 3 + 10)))) > 0.14;
      const shown = done > row * 3;
      dot(buf, x + 1, y + 1 + row * 2, shown ? (ok ? P.lime : P.red) : P.slate);
      box(buf, x + 3, y + 1 + row * 2, 3 + Math.floor(noise(row, 4) * (w - 7)), 1, shown ? P.fog : P.iron);
    }
  }
  if (kind === "chart") {
    for (let i = 0; i < w - 2; i += 2) {
      const tall = 1 + Math.floor((0.5 + 0.5 * Math.sin((i + t / 300) / 3)) * (h - 3) * (0.5 + noise(i, 3) * 0.5));
      box(buf, x + 1 + i, y + h - 1 - tall, 1, tall, i % 4 === 0 ? P.sky : P.mint);
    }
    line(buf, x + 1, y + h - 3, x + w - 2, y + 2 + (step % 3), P.gold, 0.9);
  }
  if (kind === "diff") {
    for (let row = 0; row < Math.floor((h - 1) / 2); row += 1) {
      const id = row + tick(t, 500);
      const sort = noise(id, 31);
      const color = sort > 0.66 ? P.green : sort > 0.4 ? P.red : P.slate;
      box(buf, x + 1, y + 1 + row * 2, 1, 1, color);
      box(buf, x + 3, y + 1 + row * 2, 2 + Math.floor(noise(id, 7) * (w - 6)), 1, color, sort > 0.4 ? 1 : 0.7);
    }
  }
  if (kind === "alarm") {
    const on = step % 4 < 2;
    box(buf, x, y, w, h, on ? P.red : P.wine);
    const cx = x + Math.floor(w / 2);
    box(buf, cx - 1, y + 2, 2, h - 6, on ? P.white : P.rose);
    box(buf, cx - 1, y + h - 3, 2, 2, on ? P.white : P.rose);
  }
  dot(buf, x, y, bezel); dot(buf, x + w - 1, y, bezel);
  line(buf, x + w - 4, y, x + w - 1, y + 3, P.white, 0.12);
}

export function chair(buf, x, feetY, color = P.iron, light = P.slate) {
  box(buf, x - 6, feetY - 17, 12, 11, color);
  box(buf, x - 5, feetY - 18, 10, 1, color);
  box(buf, x - 5, feetY - 16, 10, 2, light);
  box(buf, x - 6, feetY - 17, 1, 11, light);
  box(buf, x - 1, feetY - 6, 2, 5, P.ink);
  box(buf, x - 5, feetY - 1, 10, 1, P.ink);
}

export function desk(buf, x, feetY, t, options = {}) {
  const { wide = 30, top = P.sand, side = P.tan, dark = P.wood, device = "laptop", glowColor = P.sky, extra = "mug" } = options;
  const left = x - 11;
  const y = feetY - 9;
  const dx = x + 11;
  box(buf, left, y, wide, 3, top);
  box(buf, left, y, wide, 1, P.cream);
  box(buf, left, y + 3, wide, 1, dark);
  box(buf, left + 1, y + 4, wide - 2, 7, side);
  box(buf, left + 1, y + 4, wide - 2, 1, dark, 0.5);
  box(buf, left + 1, y + 4, 2, 9, dark);
  box(buf, left + wide - 3, y + 4, 2, 9, dark);
  box(buf, left + 5, y + 6, 8, 4, dark, 0.45);
  dot(buf, left + 9, y + 8, P.gold);
  box(buf, x - 5, y - 1, 10, 1, P.iron);
  box(buf, x - 4, y - 1, 8, 1, P.slate);
  if (device === "laptop") {
    box(buf, dx - 4, y - 6, 9, 6, P.steel);
    box(buf, dx - 4, y - 6, 9, 1, P.fog);
    box(buf, dx - 3, y - 5, 7, 4, P.slate);
    dot(buf, dx, y - 3, glowColor);
    box(buf, dx - 5, y, 11, 1, P.fog);
    glow(buf, dx - 5, y - 6, 9, glowColor, 0.14 + (tick(t, 170) % 3) * 0.02);
  }
  if (device === "monitor") {
    box(buf, dx - 5, y - 10, 11, 8, P.ink);
    box(buf, dx - 4, y - 9, 9, 6, P.iron);
    box(buf, dx - 4, y - 9, 9, 1, P.slate);
    dot(buf, dx, y - 4, glowColor);
    box(buf, dx - 1, y - 2, 2, 2, P.ink);
    box(buf, dx - 3, y, 6, 1, P.ink);
    glow(buf, dx - 6, y - 8, 10, glowColor, 0.15 + (tick(t, 170) % 3) * 0.02);
  }
  const ex = left + 3;
  if (extra === "mug") { box(buf, ex, y - 3, 3, 3, P.white); dot(buf, ex - 1, y - 2, P.white); box(buf, ex, y - 3, 3, 1, P.brown); if (tick(t, 300) % 3 !== 0) dot(buf, ex + 1 + (tick(t, 300) % 2), y - 5 - (tick(t, 300) % 2), P.white, 0.5); }
  if (extra === "plant") plant(buf, ex + 1, y, "tiny", t);
  if (extra === "duck") { box(buf, ex - 1, y - 3, 4, 3, P.gold); box(buf, ex - 2, y - 5, 3, 3, P.gold); dot(buf, ex - 3, y - 4, P.orange); dot(buf, ex - 1, y - 4, P.ink); }
  if (extra === "papers") { box(buf, ex - 1, y - 1, 6, 1, P.white); box(buf, ex, y - 2, 6, 1, P.fog); }
}

export function plant(buf, x, baseY, kind = "fern", t = 0) {
  const sway = tick(t, 700) % 2;
  if (kind === "tiny") { box(buf, x - 1, baseY - 2, 3, 2, P.coral); dot(buf, x, baseY - 3, P.green); dot(buf, x - 1, baseY - 4, P.lime); dot(buf, x + 1, baseY - 4 - sway, P.green); return; }
  box(buf, x - 4, baseY - 7, 9, 7, P.coral);
  box(buf, x - 5, baseY - 8, 11, 2, P.orange);
  box(buf, x - 4, baseY - 2, 9, 2, P.wine, 0.5);
  box(buf, x - 4, baseY - 7, 1, 6, P.peach);
  if (kind === "fern") {
    for (let i = -3; i <= 3; i += 1) {
      const lean = i * 2 + (i > 0 ? sway : -sway);
      line(buf, x, baseY - 8, x + lean, baseY - 20 + Math.abs(i) * 3, i % 2 === 0 ? P.green : P.moss);
      line(buf, x + (i < 0 ? -1 : 1), baseY - 9, x + lean + (i < 0 ? -1 : 1), baseY - 19 + Math.abs(i) * 3, P.lime, i % 2 === 0 ? 0.9 : 0.4);
    }
  }
  if (kind === "tree") {
    box(buf, x, baseY - 18, 1, 11, P.brown);
    disc(buf, x, baseY - 21, 6, P.moss); disc(buf, x - 3, baseY - 18, 4, P.green); disc(buf, x + 3 + sway, baseY - 19, 4, P.green); disc(buf, x - 1, baseY - 23, 3, P.lime);
    dot(buf, x + 2, baseY - 22, P.lime); dot(buf, x - 4, baseY - 19, P.lime);
  }
  if (kind === "cactus") {
    box(buf, x - 1, baseY - 20, 4, 13, P.green); box(buf, x - 1, baseY - 20, 1, 13, P.lime); box(buf, x + 2, baseY - 19, 1, 12, P.moss);
    box(buf, x - 5, baseY - 16, 3, 2, P.green); box(buf, x - 5, baseY - 19, 2, 4, P.green); box(buf, x + 4, baseY - 14, 3, 2, P.green); box(buf, x + 5, baseY - 18, 2, 5, P.moss);
    dot(buf, x, baseY - 21, P.pink); dot(buf, x + 1, baseY - 22, P.rose);
  }
}

export function lamp(buf, x, drop, t, color = P.gold, on = true) {
  box(buf, x, 0, 1, drop, P.ink);
  box(buf, x - 3, drop, 7, 2, P.iron);
  box(buf, x - 4, drop + 2, 9, 2, P.slate);
  box(buf, x - 2, drop + 4, 5, 1, on ? P.cream : P.iron);
  if (!on) return;
  const flicker = noise(tick(t, 90), x) > 0.97 ? 0.5 : 1;
  for (let j = 0; j < FLOOR - drop - 4; j += 1) {
    const half = 3 + Math.floor(j * 0.45);
    box(buf, x - half, drop + 5 + j, half * 2 + 1, 1, color, 0.075 * flicker * (1 - j / (FLOOR - drop)));
  }
  glow(buf, x, drop + 4, 7, color, 0.35 * flicker);
}

export function shelf(buf, x, y, w, t, rows = 2) {
  for (let row = 0; row < rows; row += 1) {
    const top = y + row * 10;
    box(buf, x, top + 8, w, 2, P.wood);
    box(buf, x, top + 8, w, 1, P.tan);
    box(buf, x, top + 10, w, 1, P.ink, 0.35);
    let at = x + 1;
    let n = 0;
    while (at < x + w - 3) {
      const id = x * 7 + row * 31 + n;
      const kind = noise(id, 1);
      if (kind > 0.88) { plant(buf, at + 1, top + 8, "tiny", t); at += 5; n += 1; continue; }
      const tall = 4 + Math.floor(noise(id, 2) * 4);
      const wide = 1 + Math.floor(noise(id, 3) * 2);
      const color = [P.red, P.blue, P.gold, P.green, P.violet, P.coral, P.teal, P.cream, P.pink][Math.floor(noise(id, 4) * 9)];
      box(buf, at, top + 8 - tall, wide, tall, color);
      dot(buf, at, top + 9 - tall, P.white, 0.5);
      if (wide > 1) box(buf, at, top + 5, wide, 1, P.ink, 0.4);
      at += wide + (noise(id, 5) > 0.75 ? 2 : 1);
      n += 1;
    }
  }
}

export function clock(buf, x, y, t) {
  disc(buf, x, y, 5, P.ink); disc(buf, x, y, 4, P.cream);
  for (let i = 0; i < 4; i += 1) dot(buf, x + [0, 4, 0, -4][i], y + [-4, 0, 4, 0][i], P.slate);
  const second = (t / 1000) * Math.PI * 2 / 12;
  line(buf, x, y, x + Math.round(Math.sin(second) * 3), y - Math.round(Math.cos(second) * 3), P.red);
  line(buf, x, y, x + 2, y - 1, P.ink);
  dot(buf, x, y, P.ink);
}

export function frameArt(buf, x, y, w, h, kind = 0) {
  box(buf, x, y, w, h, P.wood); box(buf, x, y, w, 1, P.tan);
  box(buf, x + 1, y + 1, w - 2, h - 2, [P.ice, P.cream, P.rose, P.night][kind % 4]);
  if (kind % 4 === 0) { box(buf, x + 1, y + h - 4, w - 2, 3, P.green); disc(buf, x + w - 4, y + 3, 1, P.gold); line(buf, x + 2, y + h - 4, x + 5, y + 3, P.slate); line(buf, x + 5, y + 3, x + 8, y + h - 4, P.slate); }
  if (kind % 4 === 1) { text(buf, x + 2, y + 2, "</>", P.blue); }
  if (kind % 4 === 2) { disc(buf, x + Math.floor(w / 2), y + Math.floor(h / 2), 2, P.red); dot(buf, x + 2, y + 2, P.pink); }
  if (kind % 4 === 3) { for (let i = 0; i < 6; i += 1) dot(buf, x + 2 + Math.floor(noise(i, x) * (w - 4)), y + 2 + Math.floor(noise(i, y) * (h - 4)), P.white); disc(buf, x + w - 4, y + h - 4, 2, P.violet); }
  box(buf, x + 1, y + h, w - 1, 1, P.ink, 0.3);
}

export function rack(buf, x, y, w, h, t) {
  box(buf, x, y, w, h, P.ink);
  box(buf, x + 1, y + 1, w - 2, h - 2, P.night);
  box(buf, x, y, w, 1, P.iron); box(buf, x, y, 1, h, P.iron);
  for (let row = 0; row < Math.floor((h - 3) / 4); row += 1) {
    const top = y + 2 + row * 4;
    box(buf, x + 2, top, w - 4, 3, P.iron);
    box(buf, x + 2, top, w - 4, 1, P.slate);
    for (let i = 0; i < Math.min(4, w - 8); i += 1) {
      const state = noise(x + i * 3 + row * 17, tick(t, 110 + (row * 37 + i * 13) % 160));
      dot(buf, x + 3 + i * 2, top + 1, state > 0.55 ? P.lime : state > 0.15 ? P.moss : P.gold);
    }
    for (let i = w - 6; i < w - 3; i += 1) dot(buf, x + i, top + 2, P.ink);
  }
}

export function whiteboard(buf, x, y, w, h, t, notes = true) {
  box(buf, x - 1, y - 1, w + 2, h + 2, P.steel);
  box(buf, x, y, w, h, P.white);
  box(buf, x, y, w, 1, P.fog); box(buf, x, y + h, w, 1, P.slate);
  box(buf, x + 2, y + h + 1, 4, 1, P.red); box(buf, x + 8, y + h + 1, 4, 1, P.blue);
  if (!notes) return;
  const grown = tick(t, 300) % 40;
  line(buf, x + 3, y + h - 4, x + 3 + Math.min(grown, 10), y + h - 4 - Math.min(grown, 10) * 0.6, P.blue);
  box(buf, x + 3, y + 3, 6, 4, P.sky); box(buf, x + 14, y + 3, 6, 4, P.pink); box(buf, x + 14, y + 11, 6, 4, P.lime);
  line(buf, x + 9, y + 5, x + 13, y + 5, P.ink); line(buf, x + 17, y + 7, x + 17, y + 10, P.ink);
  const colors = [P.gold, P.rose, P.mint, P.gold, P.lilac];
  for (let i = 0; i < 5; i += 1) if (x + 24 + (i % 3) * 6 + 4 < x + w) box(buf, x + 24 + (i % 3) * 6, y + 2 + Math.floor(i / 3) * 6, 4, 4, colors[i]);
}

export function sign(buf, x, y, label, color = P.mint, on = true) {
  const w = label.length * 4 + 3;
  box(buf, x, y, w, 9, P.ink);
  edge(buf, x, y, w, 9, P.iron);
  if (on) { text(buf, x + 2, y + 2, label, color); glow(buf, x + Math.floor(w / 2), y + 4, Math.floor(w / 2) + 3, color, 0.14); }
  else text(buf, x + 2, y + 2, label, P.iron);
}

export function rug(buf, x, y, w, h, a = P.wine, b = P.red, c = P.gold) {
  box(buf, x, y, w, h, a);
  edge(buf, x + 1, y + 1, w - 2, h - 2, c);
  box(buf, x + 3, y + 3, w - 6, h - 6, b);
  for (let i = x + 5; i < x + w - 5; i += 4) dot(buf, i, y + Math.floor(h / 2), c);
  for (let i = x; i < x + w; i += 2) { dot(buf, i, y - 1, a); dot(buf, i, y + h, a); }
}

export function door(buf, x, t, open = false, color = P.wood) {
  box(buf, x - 1, FLOOR - 37, 20, 37, P.ink);
  box(buf, x, FLOOR - 36, 18, 36, open ? "#0d0b1a" : color);
  if (open) { box(buf, x, FLOOR - 36, 4, 36, color); box(buf, x + 3, FLOOR - 36, 1, 36, P.brown); return; }
  box(buf, x, FLOOR - 36, 18, 1, P.tan); box(buf, x, FLOOR - 36, 1, 36, P.tan);
  edge(buf, x + 3, FLOOR - 32, 12, 12, P.brown); edge(buf, x + 3, FLOOR - 17, 12, 13, P.brown);
  box(buf, x + 14, FLOOR - 19, 2, 2, P.gold);
  box(buf, x + 5, FLOOR - 41, 9, 4, P.moss); text(buf, x + 6, FLOOR - 41, "", P.lime);
  dot(buf, x + 9, FLOOR - 39, tick(t, 500) % 2 ? P.lime : P.green);
}
