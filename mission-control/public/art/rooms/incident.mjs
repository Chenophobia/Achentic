import { H, P, W, box, disc, dot, edge, glow, line, noise, text, tick } from "../core.mjs";
import { FLOOR, chair, clock, desk, lamp, rack, screen, tiles, wall } from "../kit.mjs";

const SOOT = "#120c16";
const DIM = "#3a2420";
const BX = 78;

function tape(buf, x0, y0, x1, y1) {
  const steps = Math.max(Math.abs(x1 - x0), 1);
  for (let i = 0; i <= steps; i += 1) {
    const x = x0 + Math.sign(x1 - x0) * i;
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    const dark = i % 6 > 3;
    dot(buf, x, y - 1, P.ink);
    dot(buf, x, y, dark ? P.brown : P.cream);
    dot(buf, x, y + 1, dark ? P.ink : P.gold);
    dot(buf, x, y + 2, dark ? P.ink : P.gold);
    dot(buf, x, y + 3, dark ? P.brown : P.amber);
    dot(buf, x, y + 4, P.ink);
  }
}

function beaconLamp(buf, t) {
  const angle = (t / 1300) * Math.PI * 2;
  const facing = Math.sin(angle);
  const across = Math.cos(angle);
  box(buf, BX - 4, 0, 9, 2, P.iron);
  box(buf, BX - 4, 1, 9, 1, P.slate);
  box(buf, BX - 3, 2, 7, 6, facing > -0.3 ? P.red : P.wine);
  box(buf, BX - 2, 8, 5, 1, facing > -0.3 ? P.red : P.wine);
  box(buf, BX - 3, 2, 1, 6, P.wine);
  if (facing > -0.4) box(buf, BX + Math.round(across * 2), 3, 2, 4, facing > 0.3 ? P.white : P.rose);
  glow(buf, BX, 6, 16, P.red, 0.3 + Math.max(0, facing) * 0.35);
}

function sweep(buf, t) {
  const angle = (t / 1300) * Math.PI * 2;
  const across = Math.cos(angle);
  const power = 0.1 + Math.max(0, Math.sin(angle)) * 0.1;
  for (let y = 9; y < H; y += 1) {
    const far = y - 9;
    const mid = BX + across * far * 1.25;
    const half = 3 + far * 0.3;
    box(buf, Math.round(mid - half), y, Math.round(half * 2), 1, P.red, power);
    box(buf, Math.round(mid - half / 2), y, Math.round(half), 1, P.coral, power * 0.6);
  }
}

function glitch(buf, x, y, w, h, t) {
  box(buf, x - 1, y - 1, w + 2, h + 2, P.ink);
  box(buf, x, y, w, h, "#10142a");
  const beat = tick(t, 130);
  const dead = beat % 17 === 0;
  if (dead) {
    box(buf, x + 2, y + Math.floor(h / 2), w - 4, 1, P.white);
  } else {
    const bars = [P.red, P.gold, P.pink, P.sky, P.fog];
    for (let j = 0; j < h; j += 1) {
      const torn = noise(Math.floor(j / 2), beat) > 0.72;
      const shift = torn ? Math.floor(noise(j, beat + 5) * 7) - 3 : 0;
      for (let i = 0; i < w; i += 1) {
        const band = Math.floor(((i - shift + w) % w) / (w / bars.length));
        if (j < 4 || j >= h - 3 || torn) dot(buf, x + i, y + j, bars[band % bars.length], torn ? 0.9 : 0.55);
      }
    }
    box(buf, x, y + 5, w, 9, beat % 6 < 3 ? P.red : P.wine);
    text(buf, x + Math.floor((w - 19) / 2) + (beat % 9 === 0 ? 1 : 0), y + 7, "ERROR", P.white);
    const rip = y + 4 + Math.floor(noise(beat, 3) * (h - 8));
    box(buf, x, rip, w, 1, P.sky, 0.7);
    box(buf, x + 3, rip + 1, w - 3, 1, P.pink, 0.5);
    for (let i = 0; i < 8; i += 1) dot(buf, x + Math.floor(noise(i, beat) * w), y + Math.floor(noise(beat, i) * h), P.white, 0.8);
  }
  dot(buf, x + w - 2, y + h, tick(t, 300) % 2 ? P.red : P.wine);
  glow(buf, x + Math.floor(w / 2), y + Math.floor(h / 2), 18, P.red, dead ? 0.03 : 0.13);
}

function codeScreen(buf, t) {
  box(buf, 121, 11, 15, 15, P.ink);
  box(buf, 122, 12, 13, 13, "#1a0c12");
  if (tick(t, 420) % 3 !== 0) text(buf, 123, 13, "503", P.red);
  let last = 19;
  for (let i = 0; i < 12; i += 1) {
    const y = Math.min(23, 19 + Math.floor(i / 3) + (noise(i, tick(t, 600)) > 0.6 ? 1 : 0));
    line(buf, 122 + i, last, 123 + i, y, P.coral);
    last = y;
  }
  dot(buf, 134, 23, tick(t, 200) % 2 ? P.white : P.red);
  box(buf, 127, 26, 3, 1, P.ink);
}

function statusBank(buf, t) {
  box(buf, 43, 32, 29, 7, P.ink);
  box(buf, 43, 32, 29, 1, P.iron);
  for (let j = 0; j < 2; j += 1) for (let i = 0; i < 9; i += 1) {
    const id = j * 9 + i;
    const n = noise(id, tick(t, 240 + (id % 5) * 70));
    box(buf, 45 + i * 3, 34 + j * 2, 2, 1, n > 0.6 ? P.red : n > 0.3 ? P.wine : id % 7 === 0 ? P.gold : P.amber);
  }
}

function phone(buf, t) {
  box(buf, 31, 25, 11, 14, P.ink);
  box(buf, 32, 26, 9, 12, P.red);
  box(buf, 32, 26, 9, 1, P.coral);
  box(buf, 32, 26, 1, 12, P.coral);
  box(buf, 40, 27, 1, 11, P.wine);
  box(buf, 33, 28, 3, 8, P.wine);
  box(buf, 33, 27, 4, 2, P.ink);
  box(buf, 33, 35, 4, 2, P.ink);
  box(buf, 34, 29, 2, 6, P.ink);
  for (let j = 0; j < 3; j += 1) for (let i = 0; i < 2; i += 1) dot(buf, 38 + i, 30 + j * 2, P.cream);
  const ring = tick(t, 260) % 6 < 3;
  dot(buf, 38, 27, ring ? P.gold : P.orange);
  if (ring) { dot(buf, 30, 24, P.gold); dot(buf, 42, 24, P.gold); dot(buf, 29, 27, P.gold, 0.6); dot(buf, 43, 27, P.gold, 0.6); }
  const swing = Math.round(Math.sin(t / 500) * 1.2);
  for (let j = 0; j < 8; j += 1) dot(buf, 35 + (j % 2) + Math.round((swing * j) / 8), 37 + j, P.ink);
  text(buf, 31, 19, "SOS", P.coral);
}

function extinguisher(buf) {
  box(buf, 21, 36, 9, 1, P.iron);
  box(buf, 22, 40, 6, 13, P.red);
  box(buf, 22, 40, 1, 13, P.coral);
  box(buf, 27, 40, 1, 13, P.wine);
  box(buf, 23, 39, 4, 1, P.red);
  box(buf, 22, 53, 6, 1, P.wine);
  box(buf, 24, 36, 2, 3, P.ink);
  box(buf, 23, 35, 5, 1, P.ink);
  dot(buf, 26, 37, P.gold);
  line(buf, 27, 37, 29, 39, P.ink);
  box(buf, 29, 39, 1, 8, P.ink);
  box(buf, 23, 44, 4, 3, P.cream);
  dot(buf, 24, 45, P.red);
  box(buf, 21, 49, 8, 1, P.iron);
}

function cable(buf, t) {
  const sway = Math.sin(t / 800) * 2;
  let px = 118;
  let py = 0;
  for (let i = 1; i <= 22; i += 1) {
    const x = Math.round(118 + (sway * i * i) / 484 + Math.sin(i / 4) * 1.2);
    line(buf, px, py, x, i, P.ink);
    dot(buf, x - 1, i, i % 5 < 2 ? P.gold : P.iron);
    px = x;
    py = i;
  }
  dot(buf, px, py + 1, P.orange);
  dot(buf, px - 1, py + 1, P.gold);
  for (let i = 0; i < 9; i += 1) line(buf, 100 + i, Math.round(Math.sin((i / 8) * Math.PI) * 3), 101 + i, Math.round(Math.sin(((i + 1) / 8) * Math.PI) * 3), P.ink);
  const cycle = tick(t, 1500);
  const q = (t % 1500) / 1500;
  const small = (t % 370) < 60;
  if (q < 0.45) {
    if (q < 0.12) glow(buf, px, py + 1, 9, P.gold, 0.7);
    if (q < 0.08) { box(buf, px - 1, py, 3, 3, P.white); }
    for (let i = 0; i < 9; i += 1) {
      const vx = (noise(i, cycle) - 0.5) * 34;
      const vy = -8 - noise(cycle, i) * 10;
      const x = px + vx * q;
      const y = py + 1 + vy * q + 90 * q * q;
      dot(buf, x, y, q < 0.2 ? P.white : q < 0.33 ? P.gold : P.orange);
      if (q < 0.3) dot(buf, x - Math.sign(vx), y - 1, P.gold, 0.6);
    }
  } else if (small) {
    dot(buf, px + 1, py + 2, P.white);
    dot(buf, px - 1, py + 2, P.gold);
    glow(buf, px, py + 1, 5, P.gold, 0.4);
  }
}

function burntRack(buf, t) {
  rack(buf, 136, 16, 18, 40, t);
  for (let row = 0; row < 9; row += 1) for (let i = 0; i < 4; i += 1) {
    const n = noise(row * 5 + i, tick(t, 150 + ((row + i) % 4) * 90));
    dot(buf, 139 + i * 2, 19 + row * 4, n > 0.5 ? P.red : n > 0.25 ? P.wine : P.amber);
  }
  box(buf, 138, 26, 14, 7, SOOT);
  box(buf, 139, 27, 12, 5, "#1f1016");
  dot(buf, 141, 29, tick(t, 90) % 3 === 0 ? P.gold : P.orange);
  dot(buf, 146, 30, tick(t, 110) % 4 === 0 ? P.white : P.red);
  line(buf, 142, 28, 148, 31, P.iron);
  box(buf, 137, 14, 16, 2, SOOT, 0.7);
  checkerSoot(buf);
  glow(buf, 145, 29, 9, P.orange, 0.2 + (tick(t, 90) % 3) * 0.06);
  for (let i = 0; i < 8; i += 1) {
    const age = ((t + i * 560) % 4480) / 4480;
    const x = 144 + Math.sin(age * 7 + i * 2) * 2.5 - age * 9;
    const y = 17 - age * 20;
    const r = age < 0.25 ? 0 : age < 0.6 ? 1 : 2;
    const alpha = Math.min(1, age * 6) * (1 - age) * 0.85;
    disc(buf, x + 1, y + 1, r, P.slate, alpha);
    disc(buf, x, y, r, P.steel, alpha);
    if (r > 0) dot(buf, x - 1, y - 1, P.fog, alpha);
  }
  tape(buf, 133, 20, 157, 46);
  tape(buf, 157, 22, 133, 48);
}

function checkerSoot(buf) {
  for (let i = 0; i < 14; i += 1) {
    const x = 137 + Math.floor(noise(i, 71) * 16);
    const y = 17 + Math.floor(noise(i, 73) * 10);
    dot(buf, x, y, SOOT, 0.8);
    dot(buf, x + 1, y, SOOT, 0.5);
  }
}

function hatch(buf, t) {
  box(buf, 1, 18, 20, 38, P.ink);
  box(buf, 2, 19, 18, 37, P.plum);
  box(buf, 2, 19, 18, 1, P.wine);
  box(buf, 2, 19, 1, 37, P.wine);
  box(buf, 18, 20, 2, 36, SOOT);
  edge(buf, 5, 23, 12, 12, SOOT);
  edge(buf, 5, 38, 12, 14, SOOT);
  box(buf, 6, 24, 10, 10, "#4a2a52");
  for (const [row, from, to] of [[26, 11, 11], [27, 10, 12], [28, 10, 12], [29, 9, 13], [30, 9, 13], [31, 8, 14]]) box(buf, from, row, to - from + 1, 1, P.gold);
  box(buf, 11, 28, 1, 2, P.ink);
  dot(buf, 11, 31, P.ink);
  box(buf, 16, 37, 2, 3, P.gold);
  box(buf, 6, 11, 11, 6, P.ink);
  const lit = tick(t, 500) % 2 === 0;
  box(buf, 7, 12, 9, 4, lit ? P.red : P.wine);
  if (lit) glow(buf, 11, 14, 8, P.red, 0.3);
}

function tippedChair(buf, t) {
  box(buf, 116, 78, 24, 1, P.ink, 0.5);
  box(buf, 116, 74, 13, 4, P.slate);
  box(buf, 116, 74, 13, 1, P.steel);
  box(buf, 116, 77, 13, 1, P.iron);
  dot(buf, 116, 74, P.fog);
  box(buf, 127, 66, 4, 12, P.slate);
  box(buf, 127, 66, 1, 12, P.steel);
  box(buf, 130, 66, 1, 12, P.iron);
  box(buf, 127, 66, 4, 1, P.steel);
  box(buf, 131, 71, 5, 2, P.iron);
  box(buf, 131, 71, 5, 1, P.slate);
  box(buf, 136, 65, 1, 13, P.slate);
  box(buf, 137, 65, 1, 13, P.iron);
  const spin = tick(t, 160) % 4;
  for (const y of [65, 77]) {
    disc(buf, 138, y, 1, P.steel);
    dot(buf, 138 + [0, 1, 0, -1][spin], y + [-1, 0, 1, 0][spin], P.ink);
  }
}

function cone(buf, x, y) {
  box(buf, x - 3, y - 1, 7, 1, P.orange);
  box(buf, x - 2, y - 3, 5, 2, P.coral);
  box(buf, x - 2, y - 4, 5, 1, P.white);
  box(buf, x - 1, y - 6, 3, 2, P.coral);
  box(buf, x - 1, y - 7, 3, 1, P.white);
  dot(buf, x, y - 8, P.coral);
  dot(buf, x - 1, y - 3, P.peach);
  box(buf, x - 3, y, 7, 1, P.ink, 0.4);
}

function paper(buf, x, y, lean, tone = P.white) {
  box(buf, x, y, 5, 1, tone);
  box(buf, x + lean, y + 1, 5, 1, tone);
  box(buf, x + lean * 2, y + 2, 5, 1, P.fog);
  box(buf, x + 1 + lean, y + 1, 3, 1, P.steel);
}

function papers(buf, t) {
  paper(buf, 30, 62, 1);
  paper(buf, 37, 71, -1, P.cream);
  paper(buf, 78, 76, 1);
  paper(buf, 106, 60, -1);
  paper(buf, 82, 60, 1, P.cream);
  paper(buf, 148, 73, -1);
  box(buf, 33, 75, 4, 3, P.gold);
  dot(buf, 33, 75, P.cream);
  const fall = (t % 5200) / 5200;
  if (fall < 0.8) {
    const k = fall / 0.8;
    const x = 76 + Math.sin(k * 9) * 5 - k * 6;
    const y = 40 + k * 22;
    const flat = Math.cos(k * 9) > 0;
    box(buf, x, y, flat ? 5 : 3, flat ? 1 : 3, P.white);
    dot(buf, x + 1, y + (flat ? 0 : 1), P.steel);
  } else paper(buf, 70, 62, -1);
}

function cabinet(buf, t) {
  box(buf, 64, 44, 24, 12, P.iron);
  box(buf, 64, 44, 24, 1, P.slate);
  box(buf, 64, 44, 1, 12, P.slate);
  box(buf, 87, 45, 1, 11, SOOT);
  box(buf, 66, 46, 9, 4, P.night);
  box(buf, 66, 51, 9, 4, P.night);
  box(buf, 69, 47, 3, 1, P.steel);
  box(buf, 69, 52, 3, 1, P.steel);
  box(buf, 76, 48, 11, 5, P.night);
  box(buf, 77, 50, 11, 5, P.slate);
  box(buf, 77, 50, 11, 1, P.steel);
  box(buf, 79, 48, 3, 2, P.white);
  box(buf, 83, 47, 3, 3, P.cream);
  box(buf, 81, 52, 3, 1, P.steel);
  box(buf, 67, 41, 4, 3, P.white);
  box(buf, 71, 42, 2, 1, P.white);
  box(buf, 67, 41, 4, 1, P.brown);
  const drip = tick(t, 180) % 9;
  box(buf, 72, 43, 4, 1, P.brown);
  if (drip < 6) dot(buf, 76, 44 + drip * 2, P.brown);
  box(buf, 74, 56, 6, 1, P.brown, 0.8);
}

function wallMarks(buf, t) {
  line(buf, 96, 34, 100, 39, SOOT);
  line(buf, 100, 39, 98, 44, SOOT);
  line(buf, 100, 39, 104, 42, SOOT);
  box(buf, 0, 9, 40, 1, P.iron);
  box(buf, 0, 10, 40, 1, SOOT);
  for (let x = 6; x < 40; x += 11) box(buf, x, 8, 2, 3, P.slate);
  box(buf, 123, 30, 11, 11, P.gold);
  edge(buf, 123, 30, 11, 11, P.ink);
  for (const [row, from, to] of [[32, 128, 128], [33, 127, 129], [34, 127, 129], [35, 126, 130], [36, 126, 130], [37, 125, 131], [38, 125, 131]]) box(buf, from, row, to - from + 1, 1, P.ink);
  box(buf, 128, 34, 1, 2, P.gold);
  dot(buf, 128, 37, P.gold);
  if (tick(t, 700) % 2) edge(buf, 122, 29, 13, 13, P.red);
}

export default {
  name: "incident",
  title: "Incident room",
  door: { side: "left", y: 77 },
  stations: [
    { x: 56, y: 73, pose: "type" },
    { x: 96, y: 73, pose: "type" },
    { x: 144, y: 77, pose: "act" },
    { x: 26, y: 77, pose: "act" },
  ],
  back(buf, t) {
    wall(buf, ["#1c1322", "#24172a", "#2c1b32"], P.ink);
    for (let x = 0; x < W; x += 32) box(buf, x, 0, 1, FLOOR - 3, SOOT, 0.5);
    tiles(buf, "#2e2036", "#261a2e", 8);
    box(buf, 0, FLOOR, W, H - FLOOR, P.ink, 0.15);
    wallMarks(buf, t);
    hatch(buf, t);
    const on = noise(tick(t, 110), 7) > 0.42 || tick(t, 2300) % 3 === 0;
    lamp(buf, 34, 7, t, P.amber, on);
    lamp(buf, 108, 5, t, P.amber, tick(t, 3100) % 4 !== 0);
    screen(buf, 44, 12, 27, 17, t, "alarm");
    box(buf, 56, 30, 3, 2, P.ink);
    glow(buf, 57, 20, 20, P.red, tick(t, 140) % 4 < 2 ? 0.16 : 0.05);
    statusBank(buf, t);
    glitch(buf, 86, 12, 29, 19, t);
    clock(buf, 78, 20, t * 9);
    codeScreen(buf, t);
    phone(buf, t);
    extinguisher(buf);
    cabinet(buf, t);
    burntRack(buf, t);
    cable(buf, t);
    box(buf, 134, 58, 22, 3, P.red, 0.16);
    box(buf, 138, 61, 14, 2, P.red, 0.1);
    for (let x = 22; x < 44; x += 1) for (let j = 0; j < 2; j += 1) dot(buf, x, 57 + j, (x + j) % 6 < 3 ? P.gold : P.ink);
    papers(buf, t);
    tippedChair(buf, t);
    cone(buf, 122, 64);
    chair(buf, 56, 73);
    chair(buf, 96, 73);
    beaconLamp(buf, t);
    sweep(buf, t);
  },
  front(buf, t) {
    desk(buf, 56, 73, t, { top: P.wood, side: P.brown, dark: DIM, device: "monitor", glowColor: P.red, extra: "papers" });
    desk(buf, 96, 73, t, { top: P.wood, side: P.brown, dark: DIM, device: "laptop", glowColor: P.coral, extra: "mug" });
    box(buf, 45, 64, 30, 1, P.tan);
    box(buf, 85, 64, 30, 1, P.tan);
    dot(buf, 67, 59, tick(t, 200) % 2 ? P.red : P.white);
    box(buf, 99, 62, 4, 2, P.gold);
    box(buf, 93, 63, 5, 1, P.white);
  },
};
