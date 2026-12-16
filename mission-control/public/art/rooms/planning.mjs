import { P, W, box, dot, edge, glow, line, noise, tick } from "../core.mjs";
import { FLOOR, chair, clock, desk, door, planks, plant, rug, wall, windowPane } from "../kit.mjs";

const SEATS = [70, 106];
const NOTE_COLORS = [P.gold, P.rose, P.mint, P.lilac, P.peach, P.lime, P.ice, P.coral];

function wainscot(buf) {
  box(buf, 0, 41, W, 12, "#6fa37a");
  box(buf, 0, 40, W, 1, P.wood);
  box(buf, 0, 41, W, 1, "#8fc09a");
  for (let x = 4; x < W; x += 12) {
    edge(buf, x, 43, 9, 8, "#578a63");
    box(buf, x + 1, 44, 7, 1, "#8fc09a", 0.7);
  }
}

function bunting(buf, t) {
  const sway = Math.sin(t / 1300);
  const colors = [P.coral, P.gold, P.green, P.sky, P.pink, P.mint];
  for (let x = 0; x < W; x += 1) {
    const sag = Math.round(1.5 + 1.5 * Math.sin(((x % 54) / 54) * Math.PI));
    dot(buf, x, sag, P.brown);
    if (x % 6 === 2) {
      const color = colors[Math.floor(x / 6) % colors.length];
      const lean = Math.round(sway * (noise(x, 3) > 0.5 ? 1 : 0.6));
      box(buf, x - 1, sag + 1, 3, 1, color);
      box(buf, x - 1 + (lean > 0 ? 1 : 0), sag + 2, 2, 1, color);
      dot(buf, x + lean, sag + 3, color);
    }
  }
}

function part(buf, x0, y0, x1, y1, k, color) {
  if (k <= 0) return;
  const f = Math.min(1, k);
  line(buf, x0, y0, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, color);
}

const STROKES = [
  [3, 3, 10, 3, P.blue], [10, 3, 10, 8, P.blue], [10, 8, 3, 8, P.blue], [3, 8, 3, 3, P.blue],
  [11, 5, 16, 5, P.ink], [15, 4, 16, 5, P.ink],
  [17, 3, 24, 3, P.red], [24, 3, 24, 8, P.red], [24, 8, 17, 8, P.red], [17, 8, 17, 3, P.red],
  [20, 9, 20, 13, P.ink], [19, 12, 20, 13, P.ink],
  [17, 14, 24, 14, P.green], [24, 14, 24, 19, P.green], [24, 19, 17, 19, P.green], [17, 19, 17, 14, P.green],
  [16, 17, 11, 17, P.ink], [12, 16, 11, 17, P.ink],
  [3, 20, 3, 12, P.slate], [3, 20, 11, 20, P.slate],
  [4, 18, 6, 15, P.orange], [6, 15, 8, 17, P.orange], [8, 17, 10, 13, P.orange],
  [26, 4, 31, 4, P.violet], [26, 6, 30, 6, P.violet], [26, 8, 31, 8, P.violet],
  [27, 13, 28, 15, P.green], [28, 15, 31, 11, P.green],
];

function board(buf, t) {
  const x = 26;
  const y = 10;
  const w = 34;
  const h = 23;
  box(buf, x - 1, y - 1, w + 2, h + 2, P.slate);
  box(buf, x - 1, y - 1, w + 2, 1, P.steel);
  box(buf, x, y, w, h, P.white);
  box(buf, x, y, w, 1, P.fog);
  box(buf, x + w - 1, y, 1, h, P.fog);
  box(buf, x - 2, y + h + 1, w + 4, 2, P.steel);
  box(buf, x - 2, y + h + 2, w + 4, 1, P.slate);
  box(buf, x + 2, y + h, 4, 1, P.red); box(buf, x + 8, y + h, 4, 1, P.blue); box(buf, x + 14, y + h, 4, 1, P.green);
  box(buf, x + w - 7, y + h - 1, 5, 2, P.iron); box(buf, x + w - 7, y + h - 1, 5, 1, P.fog);
  const cycle = 17000;
  const at = t % cycle;
  const drawn = (at / 12500) * STROKES.length;
  const wipe = at > 15000 ? (at - 15000) / 2000 : 0;
  STROKES.forEach((s, index) => part(buf, x + s[0], y + s[1], x + s[2], y + s[3], drawn - index, s[4]));
  if (drawn < STROKES.length) {
    const s = STROKES[Math.floor(drawn)];
    const f = drawn % 1;
    const px = x + s[0] + (s[2] - s[0]) * f;
    const py = y + s[1] + (s[3] - s[1]) * f;
    dot(buf, px + 1, py - 1, P.ink); dot(buf, px + 2, py - 2, s[4]); dot(buf, px + 3, py - 3, s[4]);
  }
  if (wipe > 0) {
    const edgeX = Math.round(wipe * w);
    box(buf, x, y + 1, Math.min(edgeX, w - 1), h - 1, P.white);
    for (let j = 2; j < h - 1; j += 3) if (noise(j, 5) > 0.4) box(buf, x + 1 + Math.floor(noise(j, 9) * Math.max(1, edgeX - 6)), y + j, 3, 1, P.fog);
    if (edgeX < w - 3) { box(buf, x + edgeX, y + 6 + Math.round(Math.sin(at / 90) * 4), 3, 6, P.iron); box(buf, x + edgeX, y + 6 + Math.round(Math.sin(at / 90) * 4), 3, 1, P.fog); }
  }
}

function stickies(buf, t) {
  const x0 = 64;
  const y0 = 9;
  const total = 21;
  const cycle = 26000;
  const shown = 12 + Math.min(9, tick(t % cycle, 2400));
  for (let id = 0; id < total; id += 1) {
    const order = Math.floor(noise(id, 71) * 9);
    if (id >= 12 && order >= shown - 12) continue;
    const col = id % 3;
    const row = Math.floor(id / 3);
    const x = x0 + col * 6 + Math.floor(noise(id, 1) * 2);
    const y = y0 + row * 4 + Math.floor(noise(id, 2) * 2) - (col === 1 ? 1 : 0);
    const color = NOTE_COLORS[Math.floor(noise(id, 3) * NOTE_COLORS.length)];
    const flutter = noise(id, tick(t, 420)) > 0.86;
    box(buf, x + 1, y + 1, 5, 4, P.brown, 0.25);
    box(buf, x, y, 5, 4, color);
    box(buf, x, y, 5, 1, P.white, 0.45);
    box(buf, x + 1, y + 2, 2 + Math.floor(noise(id, 4) * 2), 1, P.ink, 0.45);
    if (flutter) { dot(buf, x + 4, y + 3, P.white); dot(buf, x + 3, y + 3, P.ink, 0.3); dot(buf, x, y + 3, P.white, 0.6); }
    else box(buf, x, y + 3, 5, 1, P.ink, 0.12);
    const born = id >= 12 ? (t % cycle) - (order + 1) * 2400 : 9999;
    if (born >= 0 && born < 500) { edge(buf, x - 1, y - 1, 7, 6, P.white); }
  }
  const fall = t % 13000;
  if (fall < 2600) {
    const k = fall / 2600;
    const fx = x0 + 20 + Math.round(Math.sin(k * 9) * 3);
    const fy = 14 + Math.round(k * k * 43);
    const flat = tick(t, 160) % 2 === 0;
    box(buf, fx, fy, flat ? 5 : 4, flat ? 2 : 4, P.gold);
    box(buf, fx, fy, flat ? 5 : 4, 1, P.cream);
  } else box(buf, x0 + 20, 57, 5, 2, P.gold, fall < 11500 ? 1 : 0.4);
}

function roadmap(buf, t) {
  const x = 85;
  const y = 9;
  const w = 30;
  const h = 25;
  const hum = 0.9 + 0.1 * noise(tick(t, 130), 3);
  box(buf, x - 2, y - 3, w + 4, 3, P.iron);
  box(buf, x - 2, y - 3, w + 4, 1, P.slate);
  dot(buf, x - 2, y - 2, P.ink); dot(buf, x + w + 1, y - 2, P.ink);
  box(buf, x, y, w, h, P.fog);
  box(buf, x + 1, y, w - 2, h - 1, P.white);
  box(buf, x, y + h, w, 1, P.iron);
  const swing = Math.round(Math.sin(t / 800) * 1);
  line(buf, x + w / 2, y + h + 1, x + w / 2 + swing, y + h + 4, P.slate);
  edge(buf, x + w / 2 + swing - 1, y + h + 4, 3, 3, P.slate);
  box(buf, x + 1, y, w - 2, h - 1, P.ice, 0.2 * hum);
  box(buf, x + 2, y + 2, 10, 1, P.iron);
  for (let i = 0; i < 4; i += 1) box(buf, x + 3 + i * 7, y + 5, 1, 17, P.fog);
  const lanes = [[P.blue, 2, 9], [P.coral, 7, 10], [P.green, 12, 8], [P.violet, 17, 9], [P.amber, 4, 14]];
  const now = 3 + ((t / 700) % 26);
  lanes.forEach(([color, start, long], index) => {
    const ly = y + 6 + index * 3 + (index > 3 ? 1 : 0);
    box(buf, x + 1 + start, ly, long, 2, color, 0.5);
    const done = Math.max(0, Math.min(long, Math.floor(now) - start));
    box(buf, x + 1 + start, ly, done, 2, color);
    if (done > 0) box(buf, x + 1 + start, ly, done, 1, P.white, 0.3);
  });
  box(buf, x + Math.floor(now), y + 4, 1, 19, P.red);
  dot(buf, x + Math.floor(now) - 1, y + 4, P.red); dot(buf, x + Math.floor(now) + 1, y + 4, P.red);
  for (const [mx, my] of [[12, 22], [20, 22], [27, 22]]) {
    const hit = now > mx;
    dot(buf, x + mx, y + my, hit ? P.gold : P.steel); dot(buf, x + mx - 1, y + my, hit ? P.amber : P.fog); dot(buf, x + mx + 1, y + my, hit ? P.amber : P.fog);
    dot(buf, x + mx, y + my - 1, hit ? P.amber : P.fog); dot(buf, x + mx, y + my + 1, hit ? P.amber : P.fog);
  }
}

function beam(buf, t) {
  const sx = 92;
  const sy = 60;
  const top = 35;
  const hum = 0.85 + 0.15 * noise(tick(t, 130), 3);
  for (let y = top; y < sy; y += 1) {
    const k = (sy - y) / (sy - top);
    const xl = Math.round(sx + (85 - sx) * k);
    const xr = Math.round(sx + 1 + (114 - sx) * k);
    box(buf, xl, y, xr - xl + 1, 1, P.white, 0.26 * hum);
    dot(buf, xl, y, P.white, 0.35); dot(buf, xr, y, P.white, 0.35);
  }
  for (let i = 0; i < 14; i += 1) {
    const life = (t / (5200 + noise(i, 6) * 4000) + noise(i, 7)) % 1;
    const y = sy - 3 - life * (sy - top - 4);
    const k = (sy - y) / (sy - top);
    const span = (114 - 85) * k;
    const x = sx + (85 - sx) * k + 1 + (0.5 + 0.45 * Math.sin(t / 1700 + i * 2.1)) * Math.max(0, span - 2);
    dot(buf, x, y, P.white, 0.5 + 0.5 * Math.sin(t / 300 + i));
  }
}

const MOVES = [[2000, 9000], [4500, 13000], [7000, 16500], [11000, 20000], [15000, 23000]];

function column(i, at) {
  if (at >= MOVES[i][1]) return 2;
  if (at >= MOVES[i][0]) return 1;
  return 0;
}

function slot(i, at) {
  const mine = column(i, at);
  let above = 0;
  for (let j = 0; j < MOVES.length; j += 1) {
    if (j === i || column(j, at) !== mine) continue;
    const earlier = mine === 0 ? j < i : MOVES[j][mine - 1] < MOVES[i][mine - 1];
    if (earlier) above += 1;
  }
  return [mine, above];
}

function kanban(buf, t) {
  const x = 118;
  const y = 10;
  const w = 21;
  const h = 24;
  const cycle = 27000;
  const at = t % cycle;
  box(buf, x - 1, y - 1, w + 2, h + 2, P.wood);
  box(buf, x - 1, y - 1, w + 2, 1, P.tan);
  box(buf, x, y, w, h, "#2c4a3e");
  box(buf, x + w, y + h + 1, 1, 1, P.brown);
  [P.coral, P.gold, P.lime].forEach((color, index) => {
    box(buf, x + 1 + index * 7, y + 1, 6, 2, color);
    box(buf, x + 1 + index * 7, y + 1, 6, 1, P.white, 0.3);
    if (index > 0) box(buf, x + index * 7, y + 1, 1, h - 2, "#3d6353");
  });
  const fade = at > 25500 ? 1 - (at - 25500) / 1500 : at < 600 ? at / 600 : 1;
  const colors = [P.rose, P.ice, P.cream, P.lilac, P.peach];
  for (let i = 0; i < MOVES.length; i += 1) {
    let [c, s] = slot(i, at);
    let px = x + 1 + c * 7;
    let py = y + 4 + s * 4;
    let lift = false;
    for (const moment of MOVES[i]) {
      const since = at - moment;
      if (since >= 0 && since < 800) {
        const [c0, s0] = slot(i, moment - 1);
        const k = since / 800;
        px = Math.round(x + 1 + (c0 + (c - c0) * k) * 7);
        py = Math.round(y + 4 + (s0 + (s - s0) * k) * 4 - Math.sin(k * Math.PI) * 2);
        lift = true;
      }
    }
    if (lift) box(buf, px + 1, py + 1, 6, 3, P.ink, 0.4);
    box(buf, px, py, 6, 3, colors[i], fade);
    box(buf, px, py, 1, 3, [P.red, P.blue, P.orange, P.violet, P.green][i], fade);
    box(buf, px + 2, py + 1, 3, 1, P.ink, 0.4 * fade);
    if (c === 2 && !lift) dot(buf, px + 5, py, P.green, fade);
  }
}

function coffee(buf, t) {
  const x = 3;
  box(buf, x, 44, 20, 13, P.wood);
  box(buf, x - 1, 42, 22, 2, P.sand);
  box(buf, x - 1, 42, 22, 1, P.cream);
  box(buf, x - 1, 44, 22, 1, P.brown);
  edge(buf, x + 1, 46, 8, 9, P.brown); edge(buf, x + 11, 46, 8, 9, P.brown);
  dot(buf, x + 7, 50, P.gold); dot(buf, x + 12, 50, P.gold);
  box(buf, x, 56, 20, 1, P.brown);
  box(buf, x + 1, 32, 8, 10, P.red);
  box(buf, x + 1, 32, 8, 1, P.coral);
  box(buf, x + 1, 32, 1, 10, P.coral);
  box(buf, x + 3, 34, 5, 2, P.ink);
  dot(buf, x + 4, 34, tick(t, 450) % 2 ? P.lime : P.green);
  dot(buf, x + 6, 34, P.gold);
  box(buf, x + 3, 37, 5, 5, P.wine);
  box(buf, x + 4, 39, 3, 3, P.white);
  box(buf, x + 4, 39, 3, 1, P.brown);
  const drip = tick(t, 180) % 6;
  if (drip < 2) dot(buf, x + 5, 37 + drip, P.brown);
  for (const [cx, shift] of [[x + 12, 0], [x + 17, 700]]) {
    box(buf, cx, 39, 3, 3, shift ? P.mint : P.gold);
    box(buf, cx, 39, 3, 1, P.brown);
    dot(buf, cx + 3, 40, shift ? P.mint : P.gold);
    steam(buf, cx + 1, 37, t + shift);
  }
}

function steam(buf, x, y, t) {
  for (let i = 0; i < 3; i += 1) {
    const life = (t / 1600 + i / 3) % 1;
    dot(buf, x + Math.round(Math.sin(life * 7 + i * 2) * 1.2), y - Math.round(life * 7), P.white, 0.75 * (1 - life));
  }
}

function sunshine(buf, t) {
  const warm = 0.85 + 0.15 * Math.sin(t / 2100);
  for (let j = 0; j < 18; j += 1) {
    const x = 10 + j;
    box(buf, x, 58 + j, 9, 1, P.gold, 0.2 * warm * (1 - j / 24));
    box(buf, x + 11, 58 + j, 9, 1, P.gold, 0.2 * warm * (1 - j / 24));
  }
  for (let j = 0; j < 12; j += 1) box(buf, 6 + Math.floor(j / 2), 43 + j, 16, 1, P.cream, 0.14 * warm);
}

function view(buf, t) {
  windowPane(buf, 4, 9, 18, 21, t, "day", P.wood);
  box(buf, 2, 31, 22, 1, P.tan);
  const fly = (t / 90) % 150;
  if (fly < 17) {
    const bx = 4 + Math.floor(fly);
    const by = 15 + Math.round(Math.sin(fly / 2) * 2);
    const flap = tick(t, 140) % 2;
    if (bx !== 13) { dot(buf, bx, by, P.ink); dot(buf, bx - 1, by - 1 + flap, P.ink); dot(buf, bx + 1, by - 1 + flap, P.ink); }
  }
  plant(buf, 8, 31, "tiny", t);
}

function basket(buf, x, y) {
  box(buf, x, y, 9, 9, P.tan);
  box(buf, x, y, 9, 1, P.sand);
  box(buf, x + 8, y, 1, 9, P.wood);
  for (let j = 2; j < 9; j += 2) box(buf, x + 1, y + j, 7, 1, P.wood, 0.6);
  box(buf, x, y + 9, 9, 1, P.brown, 0.6);
  line(buf, x + 2, y - 1, x, y - 9, P.white); line(buf, x + 3, y - 1, x + 1, y - 9, P.fog);
  line(buf, x + 5, y - 1, x + 6, y - 7, P.ice); line(buf, x + 6, y - 1, x + 7, y - 7, P.sky);
  dot(buf, x, y - 9, P.red); dot(buf, x + 6, y - 7, P.blue);
}

function tableLink(buf, t) {
  const y = 64;
  box(buf, 89, y, 6, 3, P.sand);
  box(buf, 89, y, 6, 1, P.cream);
  box(buf, 89, y + 3, 6, 1, P.wood);
  box(buf, 89, y + 4, 6, 7, P.tan);
  box(buf, 89, y + 4, 6, 1, P.wood, 0.5);
  box(buf, 87, y - 5, 10, 5, P.fog);
  box(buf, 87, y - 5, 10, 1, P.white);
  box(buf, 87, y - 1, 10, 1, P.steel);
  box(buf, 91, y - 7, 3, 2, P.slate);
  dot(buf, 92, y - 7, P.ice);
  glow(buf, 92, y - 7, 5, P.white, 0.5);
  dot(buf, 88, y - 3, tick(t, 600) % 2 ? P.lime : P.green);
  for (let i = 0; i < 3; i += 1) dot(buf, 91 + i * 2, y - 3, P.slate);
  box(buf, 120, y - 3, 3, 3, P.coral);
  box(buf, 120, y - 3, 3, 1, P.brown);
  dot(buf, 123, y - 2, P.coral);
  steam(buf, 121, y - 5, t + 400);
}

export default {
  name: "planning",
  title: "Planning room",
  door: { side: "right", y: 77 },
  stations: [
    { x: SEATS[0], y: 73, pose: "type" },
    { x: SEATS[1], y: 73, pose: "type" },
    { x: 47, y: 77, pose: "act" },
    { x: 133, y: 77, pose: "act" },
    { x: 15, y: 77, pose: "act" },
  ],
  back(buf, t) {
    wall(buf, ["#f6e7c1", "#f2dfb2", "#ecd5a2"], P.wood);
    wainscot(buf);
    planks(buf, "#c9955f", P.wood, P.brown);
    view(buf, t);
    board(buf, t);
    stickies(buf, t);
    roadmap(buf, t);
    kanban(buf, t);
    door(buf, 141, t, false, "#4f8a5e");
    bunting(buf, t);
    clock(buf, 150, 8, t);
    plant(buf, 31, FLOOR + 1, "fern", t);
    basket(buf, 148, 61);
    coffee(buf, t);
    rug(buf, 52, 62, 82, 16, P.moss, "#2f6b4f", P.lime);
    sunshine(buf, t);
    beam(buf, t);
    for (const x of SEATS) chair(buf, x, 73, "#2f6b4f", P.green);
  },
  front(buf, t) {
    desk(buf, SEATS[0], 73, t, { device: "laptop", glowColor: P.lime, extra: "mug" });
    desk(buf, SEATS[1], 73, t, { device: "laptop", glowColor: P.gold, extra: "plant" });
    tableLink(buf, t);
  },
};
