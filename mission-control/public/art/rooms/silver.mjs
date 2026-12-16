import { H, P, W, box, disc, dot, glow, line, noise, tick } from "../core.mjs";
import { FLOOR, MINERALS, bat, cavern, drip, dust, ground, seam, stalactite, stalagmite } from "../cavekit.mjs";

const S = { ...MINERALS.silver, rock: ["#1b2230", "#293346", "#3a475e"] };
const BOULDER = ["#2a3446", "#47556e", "#66768f"];
const SILVER = ["#58647c", "#9aa7bd", "#dfe6f2"];
const BRICK = ["#232936", "#3d4658", "#566178"];
const MOON = "#bcd6ff";
const MOULDS = [49, 56, 63, 70];
const STEP = 3000;

function ingot(buf, x, y, heat = 0, lit = 0) {
  box(buf, x, y, 6, 3, SILVER[1]);
  box(buf, x + 1, y, 4, 1, SILVER[2]);
  box(buf, x, y + 2, 6, 1, SILVER[0]);
  dot(buf, x + 5, y + 1, SILVER[0]);
  dot(buf, x, y, SILVER[1]);
  if (lit > 0) box(buf, x + 1, y, 4, 1, P.white, lit);
  if (heat > 0) {
    box(buf, x, y, 6, 3, heat > 0.6 ? P.orange : "#b0452a", Math.min(0.95, heat * 1.2));
    if (heat > 0.75) box(buf, x + 1, y, 4, 1, P.gold, (heat - 0.75) * 4);
  }
}

function sparkle(buf, x, y, strong = true) {
  dot(buf, x, y, P.white);
  if (!strong) return;
  dot(buf, x - 1, y, P.white, 0.6); dot(buf, x + 1, y, P.white, 0.6);
  dot(buf, x, y - 1, P.white, 0.6); dot(buf, x, y + 1, P.white, 0.6);
}

function shaft(buf, t) {
  box(buf, 76, 0, 14, 11, "#131c40");
  box(buf, 76, 6, 14, 5, "#1c2a58");
  for (const [sx, sy, rate] of [[78, 2, 700], [87, 1, 900], [80, 7, 1100], [88, 6, 800]]) if (noise(tick(t, rate), sx) > 0.3) dot(buf, sx, sy, P.white, 0.9);
  disc(buf, 84, 4, 2, "#eef4ff");
  dot(buf, 85, 3, MOON); dot(buf, 83, 5, "#cfdcf5");
  glow(buf, 84, 4, 9, MOON, 0.45);
  box(buf, 74, 0, 2, 12, S.rock[2]); box(buf, 75, 0, 1, 13, "#7f8ba0");
  box(buf, 90, 0, 2, 12, S.rock[0]); box(buf, 90, 0, 1, 12, P.ink);
  for (let x = 74; x < 93; x += 1) {
    const lip = 10 + Math.round(noise(x, 31) * 2.4);
    if (x < 77 || x > 88) box(buf, x, lip - 3, 1, 4, S.rock[0]);
    dot(buf, x, lip + 1, "#8fa0bd", x < 90 && x > 75 ? 0.9 : 0.4);
  }
}

function beam(buf, t) {
  for (let y = 11; y < 71; y += 1) {
    const k = (y - 11) / 60;
    const left = 77 - k * 13;
    const right = 89 + k * 13;
    box(buf, Math.round(left), y, Math.round(right - left), 1, MOON, 0.15 - k * 0.05);
    if (y % 2) box(buf, Math.round(left + 4 + k * 4), y, Math.round(right - left - 8 - k * 8), 1, P.white, 0.08);
  }
  for (let i = 0; i < 12; i += 1) {
    const fall = (noise(i, 50) * 60 + t / (160 + i * 23)) % 56;
    const k = fall / 56;
    const x = 83 + (noise(i, 51) - 0.5) * (12 + k * 24) + Math.sin(t / 900 + i) * 1.5;
    const bright = noise(i, tick(t, 300 + i * 40)) > 0.4 ? 0.9 : 0.35;
    dot(buf, x, 13 + fall, P.white, bright);
  }
}

function furnace(buf, t, pump) {
  const f = tick(t, 110);
  box(buf, 9, 0, 10, 23, BRICK[1]);
  box(buf, 9, 0, 2, 23, BRICK[2]); box(buf, 17, 0, 2, 23, BRICK[0]);
  for (let y = 4; y < 22; y += 6) { box(buf, 8, y, 12, 1, P.iron); dot(buf, 9, y, P.steel); dot(buf, 18, y, P.ink); }
  for (let j = 0; j < 6; j += 1) {
    const half = 7 + j;
    box(buf, 14 - half, 21 + j, half * 2 + 1, 1, BRICK[1]);
    dot(buf, 14 - half, 21 + j, BRICK[2]); dot(buf, 15 - half, 21 + j, BRICK[2]); dot(buf, 14 + half, 21 + j, BRICK[0]);
  }
  box(buf, 1, 27, 27, 35, BRICK[1]);
  for (let row = 0; row < 9; row += 1) {
    const y = 27 + row * 4;
    box(buf, 1, y + 3, 27, 1, BRICK[0]);
    for (let x = 1 + (row % 2) * 3; x < 28; x += 6) {
      box(buf, x, y, 1, 3, BRICK[0]);
      if (noise(x, row + 9) > 0.45) box(buf, x + 1, y, 4, 1, BRICK[2], 0.8);
      if (noise(x, row + 19) > 0.8) box(buf, x + 1, y, 5, 3, "#4d4a5e");
    }
  }
  box(buf, 1, 27, 2, 35, BRICK[2], 0.6); box(buf, 26, 27, 2, 35, BRICK[0]);
  for (const y of [28, 54]) { box(buf, 0, y, 29, 2, P.slate); box(buf, 0, y, 29, 1, P.steel); for (let x = 2; x < 28; x += 5) dot(buf, x, y + 1, P.iron); }
  const rows = [[4, 0], [8, 1], [10, 2]];
  for (let j = 0; j < 14; j += 1) {
    const wide = j < 3 ? rows[j][0] : 12;
    box(buf, 14 - wide / 2 - 1, 35 + j, wide + 3, 1, P.ink);
  }
  box(buf, 6, 49, 17, 2, P.iron); box(buf, 6, 49, 17, 1, P.steel);
  for (let j = 0; j < 13; j += 1) {
    const wide = j < 3 ? rows[j][0] : 12;
    const x0 = 14 - wide / 2;
    const heat = j / 12;
    box(buf, x0, 36 + j, wide + 1, 1, heat > 0.7 ? P.gold : heat > 0.35 ? P.orange : "#a8381f");
  }
  for (let i = 0; i < 11; i += 1) {
    const tall = 2 + Math.floor(noise(i, f) * (5 + pump * 4));
    box(buf, 9 + i, 49 - tall, 1, tall, P.gold);
    if (tall > 3) box(buf, 9 + i, 49 - tall + 2, 1, tall - 2, P.cream);
    if (noise(i, f + 7) > 0.6) dot(buf, 9 + i, 48 - tall, P.orange);
  }
  box(buf, 10, 47, 9, 2, P.cream, 0.7 + pump * 0.3);
  box(buf, 3, 40, 2, 3, P.ink); dot(buf, 3, 41, noise(f, 3) > 0.4 ? P.orange : P.amber);
  box(buf, 24, 40, 2, 3, P.ink); dot(buf, 25, 41, noise(f, 4) > 0.4 ? P.gold : P.orange);
  glow(buf, 14, 44, 25, P.orange, 0.3 + pump * 0.1 + noise(f, 1) * 0.05);
  glow(buf, 14, 45, 11, P.gold, 0.3 + pump * 0.15);
  box(buf, 2, 62, 28, 3, P.orange, 0.16 + pump * 0.06);
  for (let i = 0; i < 7; i += 1) {
    const rise = (t / (45 + i * 6) + i * 13) % 24;
    const x = 9 + noise(i, tick(t / (45 + i * 6) + i * 13, 24)) * 11 + Math.sin(rise / 3 + i) * 1.5;
    dot(buf, x, 37 - rise, rise < 9 ? P.gold : P.orange, 1 - rise / 26);
  }
  for (let i = 0; i < 3; i += 1) {
    const rise = (t / 90 + i * 9) % 26;
    dot(buf, 14 + Math.sin(rise / 4 + i * 2) * 2, 2 + ((26 - rise) % 6), P.steel, 0.25);
  }
}

function bellows(buf, pump) {
  const right = Math.round(39 + pump * 6);
  box(buf, 27, 47, 5, 2, P.steel); box(buf, 27, 48, 5, 1, P.iron);
  for (let i = 0; i < 12; i += 1) {
    const top = Math.round(46 + ((right - 46) * i) / 11);
    box(buf, 31 + i, top, 1, 50 - top, i % 2 ? "#6b3f2a" : "#8f5a3c");
    if (i % 3 === 1) dot(buf, 31 + i, top + 1, P.tan);
  }
  line(buf, 30, 46, 43, right - 1, P.tan);
  line(buf, 30, 45, 43, right - 2, P.wood);
  box(buf, 30, 50, 14, 2, P.wood); box(buf, 30, 50, 14, 1, P.tan);
  line(buf, 43, right - 2, 47, right - 4, P.brown);
  dot(buf, 47, right - 4, P.steel);
  for (const x of [33, 41]) { dot(buf, x, 48, P.steel); }
  if (pump > 0.55) { dot(buf, 26, 47, P.cream, 0.6); dot(buf, 24, 46 + Math.round(pump * 2), P.gold, 0.5); }
}

function trolley(buf, t) {
  box(buf, 38, 13, 42, 1, P.steel); box(buf, 38, 14, 42, 1, P.iron);
  for (const x of [40, 59, 78]) { line(buf, x, 7, x, 12, P.iron); dot(buf, x, 12, P.steel); }
  const step = tick(t, STEP) % 4;
  const phase = t % STEP;
  const from = MOULDS[(step + 3) % 4];
  const to = MOULDS[step];
  const k = Math.min(1, phase / 700);
  const lip = Math.round(from + (to - from) * k * k * (3 - 2 * k));
  const px = lip - 5;
  const pouring = phase > 850 && phase < 2500;
  const swing = pouring ? 0 : Math.round(Math.sin(t / 240) * (k < 1 ? 1 : 0.6));
  box(buf, px - 3, 11, 7, 2, P.slate); dot(buf, px - 2, 12, P.ink); dot(buf, px + 2, 12, P.ink); box(buf, px - 3, 11, 7, 1, P.fog);
  line(buf, px, 15, px + swing, 22, P.steel);
  for (let y = 16; y < 22; y += 2) dot(buf, px + Math.round((swing * (y - 15)) / 7), y, P.iron);
  disc(buf, px, 17, 1, P.slate); dot(buf, px, 17, P.fog);
  const cx = px + swing;
  line(buf, cx - 4, 25, cx, 22, P.steel); line(buf, cx + 4, 25, cx, 22, P.steel);
  box(buf, cx - 5, 25, 11, 2, P.ink);
  box(buf, cx - 4, 25, 9, 6, "#465069");
  box(buf, cx - 3, 31, 7, 1, "#465069"); box(buf, cx - 4, 25, 1, 6, P.slate); box(buf, cx + 4, 25, 1, 6, P.ink);
  box(buf, cx - 4, 25, 9, 1, P.steel);
  box(buf, cx - 3, 25, 7, 1, noise(tick(t, 130), 9) > 0.5 ? P.gold : P.cream);
  box(buf, cx - 4, 28, 9, 1, P.iron); dot(buf, cx - 2, 27, P.steel); dot(buf, cx + 2, 30, P.ink);
  glow(buf, cx, 25, 8, P.orange, 0.3);
  if (pouring) {
    const reach = Math.min(1, (phase - 850) / 250);
    const end = Math.round(26 + reach * 18);
    dot(buf, cx + 5, 25, P.cream); dot(buf, cx + 5, 26, P.gold);
    for (let y = 26; y <= end; y += 1) dot(buf, lip, y, (y + tick(t, 70)) % 3 === 0 ? P.gold : P.cream);
    dot(buf, lip - 1, 27, P.orange, 0.6);
    glow(buf, lip, 36, 7, P.orange, 0.22);
    if (reach >= 1) for (let i = 0; i < 3; i += 1) {
      const life = (t / 60 + i * 5) % 7;
      dot(buf, lip + (i - 1) * (1 + life / 2), 43 - (life < 4 ? life : 7 - life), P.gold, 1 - life / 8);
    }
  }
}

function heatOf(index, t) {
  const loop = STEP * 4;
  const since = (((t - index * STEP - 850) % loop) + loop) % loop;
  if (since < 1650) return 1;
  return Math.max(0, 1 - (since - 1650) / 7600);
}

function moulds(buf, t) {
  box(buf, 44, 47, 33, 3, BRICK[1]); box(buf, 44, 47, 33, 1, BRICK[2]); box(buf, 44, 49, 33, 1, BRICK[0]);
  for (const x of [45, 73]) { box(buf, x, 50, 3, 11, BRICK[1]); box(buf, x, 50, 1, 11, BRICK[2]); box(buf, x + 2, 50, 1, 11, BRICK[0]); }
  box(buf, 48, 52, 25, 1, BRICK[0], 0.7);
  MOULDS.forEach((mx, index) => {
    const heat = heatOf(index, t);
    box(buf, mx - 3, 44, 7, 3, "#161a24");
    box(buf, mx - 3, 44, 1, 3, P.slate); box(buf, mx + 3, 44, 1, 3, P.iron);
    box(buf, mx - 2, 44, 5, 2, SILVER[1]);
    box(buf, mx - 2, 44, 5, 1, SILVER[2]);
    if (heat > 0) {
      box(buf, mx - 2, 44, 5, 2, heat > 0.55 ? P.orange : "#b0452a", Math.min(1, heat * 1.3));
      if (heat > 0.8) box(buf, mx - 2, 44, 5, 1, heat >= 1 ? P.cream : P.gold, (heat - 0.8) * 5);
      glow(buf, mx, 44, 6, P.orange, heat * 0.3);
    } else if (tick(t + index * 400, 190) % 12 === 0) dot(buf, mx, 44, P.white);
    if (heat > 0.25 && heat < 1) {
      const wisp = (t / 110 + index * 3) % 8;
      dot(buf, mx - 1 + Math.sin(wisp + index) * 1.2, 42 - wisp, P.fog, 0.35 * (1 - wisp / 8));
    }
  });
}

function bucket(buf, t) {
  box(buf, 45, 62, 7, 6, "#5a3a29"); box(buf, 45, 62, 1, 6, P.wood); box(buf, 44, 63, 9, 1, P.steel); box(buf, 44, 66, 9, 1, P.iron);
  box(buf, 46, 62, 5, 1, "#4a7ea8"); dot(buf, 47 + (tick(t, 400) % 3), 62, P.ice);
  for (let i = 0; i < 4; i += 1) {
    const rise = (t / 150 + i * 4) % 14;
    dot(buf, 48 + Math.sin(rise / 2.5 + i * 1.7) * 2, 60 - rise, P.fog, 0.4 * (1 - rise / 14));
  }
}

function pallet(buf, t) {
  box(buf, 69, 60, 33, 2, P.wood); box(buf, 69, 60, 33, 1, P.tan);
  for (const x of [70, 83, 97]) box(buf, x, 62, 4, 2, P.brown);
  box(buf, 68, 64, 35, 1, P.ink, 0.45);
  const places = [];
  for (let row = 0; row < 6; row += 1) {
    const count = row === 5 ? 2 : row === 4 ? 3 : 4;
    const shift = row % 2 ? 3 : 0;
    for (let i = 0; i < count; i += 1) places.push([72 + shift + i * 7 + (row === 5 ? 7 : 0), 57 - row * 3, row]);
  }
  for (const [x, y, row] of places) ingot(buf, x, y, 0, row > 3 ? 0.45 : row > 1 ? 0.15 : 0);
  box(buf, 71, 42, 31, 18, MOON, 0.07);
  const turn = tick(t, 170) % (places.length + 9);
  if (turn < places.length) { const [x, y] = places[turn]; sparkle(buf, x + 2, y); box(buf, x + 1, y, 4, 1, P.white, 0.7); }
  const late = (turn + 11) % (places.length + 9);
  if (late < places.length) { const [x, y] = places[late]; dot(buf, x + 4, y, P.white); }
  line(buf, 71, 44, 71, 59, "#6b4a35"); line(buf, 101, 47, 101, 59, "#6b4a35");
  line(buf, 71, 50, 101, 53, "#3a2a22", 0.6);
}

function hoist(buf, t) {
  const lean = Math.sin(t / 1400) * 2.2;
  const end = 30;
  for (let y = 4; y <= end - 6; y += 1) {
    const x = 87 + Math.round((lean * (y - 4)) / (end - 4));
    dot(buf, x, y, y % 2 ? P.steel : P.slate);
  }
  const hx = 87 + Math.round(lean);
  box(buf, hx - 2, end - 6, 5, 3, P.slate); box(buf, hx - 2, end - 6, 5, 1, P.fog); dot(buf, hx, end - 5, P.ink);
  line(buf, hx, end - 3, hx, end - 1, P.steel);
  dot(buf, hx + 1, end, P.steel); dot(buf, hx, end + 1, P.steel); dot(buf, hx - 1, end, P.steel);
  line(buf, hx, end, hx - 4, end + 4, P.tan); line(buf, hx, end, hx + 4, end + 4, P.tan);
  ingot(buf, hx - 3, end + 4, 0, 0.5); ingot(buf, hx - 3, end + 7, 0, 0.2);
  box(buf, hx - 4, end + 5, 1, 5, P.tan); box(buf, hx + 3, end + 5, 1, 5, P.tan);
  if (tick(t, 240) % 9 === 0) sparkle(buf, hx, end + 4);
}

function shelves(buf, t) {
  for (const x of [104, 136]) {
    box(buf, x, 15, 3, 46, P.wood); box(buf, x, 15, 1, 46, P.tan); box(buf, x + 2, 15, 1, 46, P.brown);
    for (let y = 20; y < 58; y += 8) dot(buf, x + 1, y, P.brown);
  }
  box(buf, 103, 14, 37, 2, P.brown); box(buf, 103, 14, 37, 1, P.wood);
  const places = [];
  [26, 37, 48].forEach((y, level) => {
    box(buf, 103, y, 37, 2, P.wood); box(buf, 103, y, 37, 1, P.tan); box(buf, 103, y + 2, 37, 1, P.ink, 0.5);
    for (const x of [107, 133]) { dot(buf, x, y + 2, P.iron); dot(buf, x + (x < 120 ? 1 : -1), y + 3, P.iron); }
    box(buf, 107, y - 8, 29, 8, P.ink, 0.28);
    for (let i = 0; i < 4; i += 1) {
      if (level === 2 && i > 1) continue;
      const x = 108 + i * 7;
      places.push([x, y - 3]);
      if (noise(i, level + 70) > 0.3) places.push([x + (noise(i, level + 71) > 0.5 ? 1 : 0), y - 6]);
    }
  });
  for (const [x, y] of places) ingot(buf, x, y, 0, 0.1);
  box(buf, 123, 40, 11, 8, "#3a4257"); box(buf, 123, 40, 11, 1, P.steel); box(buf, 123, 43, 11, 1, P.slate);
  box(buf, 123, 40, 1, 8, P.slate); box(buf, 133, 40, 1, 8, P.ink);
  box(buf, 127, 43, 3, 3, P.gold); dot(buf, 128, 44, P.ink);
  for (const x of [124, 132]) { dot(buf, x, 41, P.fog); dot(buf, x, 46, P.fog); }
  const turn = tick(t + 900, 210) % (places.length + 6);
  if (turn < places.length) { const [x, y] = places[places.length - 1 - turn]; sparkle(buf, x + 3, y); box(buf, x + 1, y, 4, 1, P.white, 0.6); }
  line(buf, 107, 16, 112, 25, P.brown); line(buf, 135, 16, 130, 25, P.brown);
}

function coldLamp(buf, x, y, t) {
  const sway = Math.round(Math.sin(t / 1100 + x) * 1);
  line(buf, x, 6, x + sway, y, P.iron);
  const lx = x + sway;
  box(buf, lx - 2, y, 5, 1, P.steel); box(buf, lx - 2, y + 5, 5, 1, P.iron);
  box(buf, lx - 1, y + 1, 3, 4, noise(tick(t, 140), x) > 0.2 ? P.white : P.ice);
  dot(buf, lx - 2, y + 1, P.iron); dot(buf, lx + 2, y + 1, P.iron); dot(buf, lx - 2, y + 4, P.iron); dot(buf, lx + 2, y + 4, P.iron);
  const flicker = 0.9 + noise(tick(t, 140), x + 2) * 0.2;
  glow(buf, lx, y + 3, 16, P.ice, 0.25 * flicker);
  glow(buf, lx, y + 3, 7, P.white, 0.3 * flicker);
}

function doorway(buf) {
  for (let y = 32; y < 62; y += 1) {
    const inset = y < 36 ? 36 - y : 0;
    box(buf, 151 + inset, y, 9 - inset, 1, "#0b0d14");
  }
  box(buf, 149, 30, 2, 32, P.wood); box(buf, 149, 30, 1, 32, P.tan);
  box(buf, 147, 28, 13, 3, P.wood); box(buf, 147, 28, 13, 1, P.tan); box(buf, 147, 30, 13, 1, P.brown);
  dot(buf, 150, 29, P.steel);
  box(buf, 153, 52, 7, 10, MOON, 0.05);
}

function desk(buf, t) {
  box(buf, 139, 50, 2, 11, P.brown); box(buf, 147, 50, 2, 11, P.brown);
  box(buf, 138, 55, 12, 1, P.brown);
  box(buf, 137, 47, 13, 4, P.wood); box(buf, 137, 50, 13, 1, P.brown);
  for (let i = 0; i < 13; i += 1) { const y = 47 - Math.round(i * 0.25); box(buf, 137 + i, y - 1, 1, 2, P.tan); dot(buf, 137 + i, y + 1, P.wood); }
  for (let i = 0; i < 8; i += 1) {
    const y = 45 - Math.round(i * 0.25);
    box(buf, 138 + i, y - 1, 1, 2, P.cream);
    if (i === 4) dot(buf, 138 + i, y - 1, P.tan);
    else if (i % 2 === 1) dot(buf, 138 + i, y, P.steel);
  }
  const stroke = tick(t, 230) % 10;
  const qx = stroke < 7 ? 138 + stroke : 145 - (stroke - 7) * 2;
  const qy = 43 - Math.round((qx - 138) * 0.25) - (stroke >= 7 ? 1 : 0);
  line(buf, qx, qy, qx + 3, qy - 6, P.white);
  dot(buf, qx + 4, qy - 6, P.fog); dot(buf, qx + 4, qy - 5, P.fog); dot(buf, qx + 2, qy - 6, P.fog);
  dot(buf, qx, qy, P.ink);
  box(buf, 147, 42, 2, 2, P.ink); dot(buf, 147, 42, P.blue);
  box(buf, 146, 37, 1, 4, P.cream);
  const f = tick(t, 120) % 3;
  dot(buf, 146, 36, P.gold); dot(buf, 146, 35 - (f === 1 ? 1 : 0), f === 2 ? P.cream : P.amber);
  box(buf, 145, 41, 3, 1, P.steel);
  glow(buf, 146, 36, 9, P.gold, 0.26 + f * 0.03);
}

function boulder(buf, cx, feetY, t) {
  const [dark, mid, light] = BOULDER;
  const top = feetY - 24;
  const half = (j) => Math.round(5 + 4 * Math.sin((j / 25) * Math.PI) + noise(j, cx) * 2);
  for (let j = -1; j < 26; j += 1) {
    const wide = half(Math.min(24, Math.max(0, j))) + 1;
    box(buf, cx - wide, top + j, wide * 2 + 1, 1, P.ink);
  }
  for (let j = 0; j < 25; j += 1) {
    const wide = half(j);
    box(buf, cx - wide, top + j, wide * 2 + 1, 1, mid);
    box(buf, cx - wide, top + j, 2, 1, light);
    box(buf, cx + wide - 1, top + j, 2, 1, dark);
    if (j < 2) box(buf, cx - wide + 1, top + j, wide * 2 - 1, 1, light);
    if (j > 20) box(buf, cx - wide, top + j, wide * 2 + 1, 1, dark, 0.5);
    if (j % 8 === 5) box(buf, cx - wide + 2, top + j, wide, 1, dark, 0.5);
  }
  const inside = (x, y) => y >= top + 1 && y < top + 24 && Math.abs(x - cx) < half(y - top) - 1;
  [[5, 0.55, 1], [12, -0.3, 2], [19, 0.25, 3]].forEach(([start, slope, id]) => {
    for (let i = -11; i <= 11; i += 1) {
      const y = top + start + Math.round(i * slope + Math.sin(i / 3 + id) * 0.8);
      const thick = noise(i, id + cx) > 0.25 ? 3 : 2;
      for (let n = 0; n < thick; n += 1) if (inside(cx + i, y + n)) dot(buf, cx + i, y + n, n === 0 ? SILVER[2] : SILVER[1]);
      if (inside(cx + i, y + thick)) dot(buf, cx + i, y + thick, SILVER[0]);
      if (noise(i, id * 7 + cx) > 0.86 && inside(cx + i, y)) dot(buf, cx + i, y, P.white);
    }
  });
  for (const [dx, dy] of [[-5, 9], [4, 15], [4, 3]]) { box(buf, cx + dx, top + dy, 3, 2, SILVER[2]); dot(buf, cx + dx + 2, top + dy + 1, SILVER[0]); dot(buf, cx + dx, top + dy, P.white); }
  box(buf, cx - 9, feetY, 19, 1, dark, 0.7);
  const spark = tick(t + cx * 53, 150) % 10;
  if (spark < 6) sparkle(buf, cx - 5 + Math.floor(noise(spark, cx) * 11), top + 4 + Math.floor(noise(spark, cx + 1) * 17), spark % 2 === 0);
  for (let i = 0; i < 4; i += 1) for (const dir of [-1, 1]) {
    const px = cx + dir * (10 + i * 2) + Math.floor(noise(i, cx + dir) * 2);
    box(buf, px, feetY - 1 - (i % 2), 2, 1 + (i % 2), i % 2 ? SILVER[1] : mid);
    dot(buf, px, feetY - 1 - (i % 2), i % 2 ? SILVER[2] : light);
  }
  glow(buf, cx, top + 12, 13, P.ice, 0.12);
}

function puddle(buf, t) {
  for (let j = 0; j < 3; j += 1) { const inset = j === 1 ? 0 : 3; box(buf, 70 + inset, 71 + j, 24 - inset * 2, 1, "#4a6a9c", 0.7); }
  box(buf, 74, 71, 12, 1, MOON, 0.5);
  const shimmer = tick(t, 260) % 14;
  box(buf, 73 + shimmer, 72, 3, 1, P.white, 0.7);
  dot(buf, 90 - shimmer, 73, P.white, 0.5);
  dot(buf, 83, 72, "#eef4ff"); dot(buf, 84, 72, "#eef4ff", 0.6);
}

function chainCoil(buf, t) {
  for (let i = 0; i < 12; i += 1) {
    const x = 106 + i;
    const y = 71 + Math.round(Math.sin(i / 1.6) * 1.4);
    dot(buf, x, y, i % 2 ? P.steel : P.slate);
  }
  dot(buf, 118, 70, P.steel); dot(buf, 119, 69, P.steel); dot(buf, 119, 68, P.fog);
  if (tick(t, 310) % 13 === 0) dot(buf, 110, 70, P.white);
  for (let i = 0; i < 9; i += 1) {
    const sway = Math.round(Math.sin(t / 1000 + 2) * (i / 6));
    dot(buf, 66 + sway, 9 + i * 2, P.slate); dot(buf, 66 + sway, 10 + i * 2, P.iron);
  }
  const sway = Math.round(Math.sin(t / 1000 + 2) * 1.5);
  dot(buf, 66 + sway, 27, P.steel); dot(buf, 67 + sway, 28, P.steel); dot(buf, 66 + sway, 29, P.steel); dot(buf, 65 + sway, 28, P.fog);
}

function corner(buf, left, seed, tall) {
  for (let i = 0; i < 22; i += 1) {
    const x = left ? i : W - 1 - i;
    const h = Math.round(tall * (1 - i / 22) ** 1.3 + noise(i, seed) * 2);
    if (h <= 0) continue;
    box(buf, x, H - h, 1, h, "#0c0f17");
    dot(buf, x, H - h, "#2a3446");
  }
}

export default {
  name: "silver",
  title: "Silver treasury",
  mineral: "Silver",
  door: { side: "right", y: 77 },
  stations: [
    { x: 16, y: 76, pose: "mine" },
    { x: 60, y: 76, pose: "mine", flip: true },
    { x: 100, y: 76, pose: "mine" },
    { x: 144, y: 76, pose: "mine", flip: true },
    { x: 80, y: 77, pose: "act" },
  ],
  back(buf, t) {
    const pump = (Math.sin(t / 380) + 1) / 2;
    cavern(buf, S, { seed: 7, ceiling: 8 });
    shaft(buf, t);
    seam(buf, 24, 16, 30, S, t, 0.3);
    seam(buf, 30, 31, 22, S, t, -0.15);
    seam(buf, 94, 12, 26, S, t, 0.1);
    seam(buf, 134, 20, 24, S, t, 0.35);
    seam(buf, 50, 36, 16, S, t, 0.2);
    for (const [x, top, length] of [[30, 8, 7], [50, 9, 4], [68, 8, 4], [98, 9, 8], [126, 8, 6], [146, 8, 9], [156, 8, 12]]) stalactite(buf, x, top, length, S);
    doorway(buf);
    furnace(buf, t, pump);
    bellows(buf, pump);
    shelves(buf, t);
    coldLamp(buf, 120, 9, t);
    beam(buf, t);
    ground(buf, S, { seed: 7 });
    for (const [y, shift] of [[65, 0], [70, 9], [75, 3]]) {
      box(buf, 0, y, W, 1, S.rock[0], 0.45);
      for (let x = shift; x < W; x += 19) { box(buf, x, y + 1, 1, 4, S.rock[0], 0.4); dot(buf, x + 1, y + 1, S.rock[2], 0.5); }
    }
    for (let j = 0; j < 7; j += 1) { const half = 20 - Math.abs(j - 3) * 3; box(buf, 85 - half, 63 + j, half * 2, 1, MOON, 0.16); }
    puddle(buf, t);
    chainCoil(buf, t);
    box(buf, 2, 60, 27, 4, P.orange, 0.14 + pump * 0.05);
    moulds(buf, t);
    trolley(buf, t);
    bucket(buf, t);
    pallet(buf, t);
    hoist(buf, t);
    desk(buf, t);
    stalagmite(buf, 110, FLOOR + 3, 6, S, 4);
    for (const [x, y] of [[32, 70], [92, 72], [128, 69]]) { ingot(buf, x, y, 0, 0.1); }
    ingot(buf, 124, 71, 0, 0); ingot(buf, 126, 68, 0, 0.3);
    if (tick(t, 260) % 11 === 0) sparkle(buf, 128, 68);
    line(buf, 62, 66, 69, 68, P.iron); line(buf, 62, 68, 69, 66, P.slate); dot(buf, 61, 66, P.steel); dot(buf, 61, 68, P.steel);
    boulder(buf, 38, 76, t);
    boulder(buf, 122, 76, t);
    drip(buf, 98, 18, t);
    drip(buf, 156, 21, t, MOON);
    bat(buf, t, 2, 19);
    dust(buf, t, P.ice, 8, 5);
    box(buf, 0, 0, 5, H, P.ink, 0.25);
    box(buf, W - 5, 0, 5, H, P.ink, 0.3);
  },
  front(buf, t) {
    corner(buf, true, 3, 8);
    corner(buf, false, 5, 9);
    stalagmite(buf, 3, H, 12, { rock: ["#0c0f17", "#0c0f17", "#2a3446"] }, 5);
    stalagmite(buf, 155, H, 11, { rock: ["#0c0f17", "#0c0f17", "#2a3446"] }, 5);
    dust(buf, t, P.white, 5, 12);
  },
};
