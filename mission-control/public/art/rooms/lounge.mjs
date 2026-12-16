import { H, P, W, box, disc, dot, edge, glow, line, noise, text, tick } from "../core.mjs";
import { FLOOR, chair, desk, frameArt, planks, plant, rug, sign, wall, windowPane } from "../kit.mjs";

const DEEP = "#2a1838";
const WARM = [P.gold, P.coral, P.rose, P.cream, P.amber, P.pink];

function stringLights(buf, t) {
  const posts = [0, 38, 80, 112, 160];
  let n = 0;
  for (let k = 0; k < posts.length - 1; k += 1) {
    const from = posts[k];
    const to = posts[k + 1];
    let last = 2;
    for (let x = from; x <= to; x += 1) {
      const u = (x - from) / (to - from);
      const y = 2 + Math.round(Math.sin(u * Math.PI) * 4);
      dot(buf, x, y, P.ink);
      if (y !== last) dot(buf, x, last, P.ink);
      last = y;
      if ((x - from) % 6 === 3) {
        const lit = noise(n, tick(t, 420 + (n % 4) * 130)) > 0.22;
        const color = WARM[n % WARM.length];
        dot(buf, x, y + 1, P.ink);
        box(buf, x, y + 2, 1, 2, lit ? color : P.wine);
        if (lit) { dot(buf, x, y + 2, P.cream); glow(buf, x, y + 3, 4, color, 0.3); }
        n += 1;
      }
    }
    dot(buf, to, 1, P.slate);
  }
}

function coffee(buf, t) {
  box(buf, 3, 43, 27, 13, P.wood);
  box(buf, 2, 42, 29, 2, P.sand);
  box(buf, 2, 42, 29, 1, P.cream);
  box(buf, 3, 44, 27, 1, P.brown);
  edge(buf, 5, 46, 11, 9, P.brown);
  edge(buf, 17, 46, 11, 9, P.brown);
  dot(buf, 14, 50, P.gold);
  dot(buf, 19, 50, P.gold);
  box(buf, 6, 24, 13, 18, P.ink);
  box(buf, 7, 25, 11, 16, P.red);
  box(buf, 7, 25, 11, 1, P.coral);
  box(buf, 7, 25, 1, 16, P.coral);
  box(buf, 16, 26, 2, 15, P.wine);
  box(buf, 8, 27, 9, 4, P.night);
  const brew = tick(t, 160) % 8;
  for (let i = 0; i < 4; i += 1) dot(buf, 9 + i * 2, 28, i <= brew / 2 ? P.lime : P.moss);
  dot(buf, 15, 30, tick(t, 700) % 2 ? P.gold : P.amber);
  box(buf, 9, 32, 7, 8, DEEP);
  box(buf, 11, 32, 3, 2, P.steel);
  box(buf, 10, 37, 5, 3, P.white);
  box(buf, 10, 37, 5, 1, P.brown);
  dot(buf, 15, 38, P.white);
  const drip = tick(t, 110) % 6;
  if (drip < 3) dot(buf, 12, 34 + drip, P.brown);
  box(buf, 8, 40, 9, 1, P.iron);
  for (let i = 0; i < 4; i += 1) {
    const age = ((t + i * 600) % 2400) / 2400;
    const x = 12 + Math.sin(age * 6 + i * 2) * 1.6;
    dot(buf, x, 36 - age * 10, P.white, (1 - age) * 0.75);
    if (age > 0.3 && age < 0.8) dot(buf, x + 1, 35 - age * 10, P.white, (1 - age) * 0.4);
  }
  box(buf, 22, 37, 3, 5, P.mint);
  box(buf, 22, 37, 3, 1, P.white);
  box(buf, 26, 38, 3, 4, P.gold);
  box(buf, 26, 38, 3, 1, P.cream);
  box(buf, 21, 35, 1, 3, P.brown);
  box(buf, 4, 13, 24, 2, P.wood);
  box(buf, 4, 13, 24, 1, P.tan);
  box(buf, 4, 15, 24, 1, P.ink, 0.3);
  for (let i = 0; i < 5; i += 1) {
    const color = [P.cream, P.mint, P.rose, P.gold, P.sky][i];
    box(buf, 5 + i * 5, 9, 3, 4, color);
    dot(buf, 8 + i * 5, 10, color);
    box(buf, 5 + i * 5, 9, 3, 1, P.white);
  }
  box(buf, 5, 17, 5, 5, P.brown);
  box(buf, 6, 18, 3, 1, P.tan);
  box(buf, 11, 18, 4, 4, P.sand);
  box(buf, 11, 18, 4, 1, P.cream);
  glow(buf, 12, 30, 9, P.gold, 0.12);
}

function sofa(buf) {
  box(buf, 36, 58, 44, 1, P.ink, 0.4);
  box(buf, 38, 40, 40, 12, P.teal);
  box(buf, 38, 40, 40, 1, P.mint);
  box(buf, 39, 41, 38, 2, "#2f8f96");
  box(buf, 57, 42, 1, 9, "#173f4a");
  box(buf, 36, 45, 5, 12, "#2f8f96");
  box(buf, 36, 45, 5, 1, P.mint);
  box(buf, 75, 45, 5, 12, P.teal);
  box(buf, 75, 45, 5, 1, P.mint);
  box(buf, 79, 46, 1, 11, "#173f4a");
  box(buf, 41, 50, 34, 4, "#2f8f96");
  box(buf, 41, 50, 34, 1, P.mint);
  box(buf, 41, 54, 34, 3, "#173f4a");
  box(buf, 38, 57, 2, 2, P.brown);
  box(buf, 76, 57, 2, 2, P.brown);
  box(buf, 42, 43, 8, 7, P.pink);
  box(buf, 42, 43, 8, 1, P.rose);
  box(buf, 49, 44, 1, 6, P.wine);
  dot(buf, 45, 46, P.rose);
  box(buf, 66, 44, 7, 6, P.gold);
  box(buf, 66, 44, 7, 1, P.cream);
  box(buf, 72, 45, 1, 5, P.amber);
}

function neon(buf, t) {
  const beat = tick(t, 90);
  const buzz = noise(beat, 91) > 0.9 || (tick(t, 3300) % 5 === 0 && beat % 3 === 0);
  box(buf, 85, 8, 24, 10, DEEP);
  edge(buf, 85, 8, 24, 10, buzz ? P.wine : P.pink);
  dot(buf, 85, 8, DEEP); dot(buf, 108, 8, DEEP); dot(buf, 85, 17, DEEP); dot(buf, 108, 17, DEEP);
  text(buf, 88, 11, "CHILL", buzz ? P.wine : P.rose);
  if (!buzz) {
    text(buf, 88, 10, "CHILL", P.pink);
    text(buf, 88, 11, "CHILL", P.white);
    glow(buf, 97, 13, 17, P.pink, 0.2);
  }
  dot(buf, 90, 7, P.ink); dot(buf, 104, 7, P.ink);
  box(buf, 90, 4, 1, 3, P.ink);
  box(buf, 104, 4, 1, 3, P.ink);
}

function arcade(buf, t) {
  const x = 88;
  box(buf, x - 1, 57, 18, 1, P.ink, 0.4);
  box(buf, x, 22, 16, 35, P.ink);
  box(buf, x + 1, 23, 14, 33, P.purple);
  box(buf, x + 1, 23, 1, 33, P.violet);
  box(buf, x + 13, 24, 2, 32, P.plum);
  box(buf, x + 1, 23, 14, 5, P.gold);
  box(buf, x + 1, 23, 14, 1, P.cream);
  const marquee = tick(t, 200) % 3;
  for (let i = 0; i < 6; i += 1) dot(buf, x + 3 + i * 2, 25, i % 3 === marquee ? P.red : P.orange);
  box(buf, x + 2, 29, 12, 12, P.ink);
  box(buf, x + 3, 30, 10, 10, "#10142a");
  const step = tick(t, 180);
  for (let j = 0; j < 2; j += 1) for (let i = 0; i < 3; i += 1) {
    const ax = x + 3 + ((i * 3 + (step % 4 < 2 ? 0 : 1) + (j % 2)) % 9);
    if (noise(i + j * 3, tick(t, 5400)) > 0.25) { dot(buf, ax, 31 + j * 2, j ? P.lime : P.pink); dot(buf, ax + 1, 31 + j * 2, j ? P.lime : P.pink); }
  }
  const ship = x + 4 + Math.round((Math.sin(t / 600) + 1) * 3.5);
  box(buf, ship - 1, 38, 3, 1, P.sky);
  dot(buf, ship, 37, P.ice);
  const shot = step % 6;
  if (shot < 5) dot(buf, ship, 36 - shot, P.gold);
  for (let i = 0; i < 4; i += 1) if ((step + i) % 3) dot(buf, x + 3 + Math.floor(noise(i, 17) * 10), 30 + ((step + i * 3) % 10), P.white, 0.4);
  glow(buf, x + 8, 35, 12, P.sky, 0.14);
  box(buf, x + 1, 41, 14, 4, P.violet);
  box(buf, x + 1, 41, 14, 1, P.lilac);
  box(buf, x + 4, 40, 1, 2, P.fog);
  dot(buf, x + 4 + (tick(t, 500) % 3) - 1, 39, P.red);
  dot(buf, x + 9, 42, tick(t, 300) % 2 ? P.red : P.wine);
  dot(buf, x + 11, 42, tick(t, 300) % 2 ? P.sky : P.blue);
  dot(buf, x + 13, 43, P.gold);
  box(buf, x + 3, 47, 10, 7, P.plum);
  box(buf, x + 5, 48, 2, 3, P.ink);
  box(buf, x + 9, 48, 2, 3, P.ink);
  dot(buf, x + 5, 48, tick(t, 900) % 2 ? P.gold : P.orange);
  dot(buf, x + 9, 48, P.orange);
  line(buf, x + 2, 46, x + 6, 55, P.pink);
  line(buf, x + 3, 46, x + 7, 55, P.gold);
}

function fish(buf, x, y, color, light, right) {
  const d = right ? 1 : -1;
  box(buf, x - 1, y, 3, 2, color);
  dot(buf, x, y, light);
  dot(buf, x + d * 2, y, color);
  dot(buf, x - d * 2, y, color);
  dot(buf, x - d * 2, y + 1, color);
  dot(buf, x + d, y, P.ink);
}

function tank(buf, t) {
  const x = 116;
  const y = 22;
  const w = 22;
  const h = 18;
  box(buf, x - 1, y + h + 1, w + 2, 15, P.wood);
  box(buf, x - 2, y + h, w + 4, 2, P.sand);
  box(buf, x - 2, y + h, w + 4, 1, P.cream);
  box(buf, x, y + h + 3, w, 12, P.brown);
  edge(buf, x + 1, y + h + 4, 9, 10, P.wood);
  edge(buf, x + 12, y + h + 4, 9, 10, P.wood);
  dot(buf, x + 8, y + h + 9, P.gold);
  dot(buf, x + 13, y + h + 9, P.gold);
  box(buf, x - 1, y - 2, w + 2, 2, P.ink);
  box(buf, x - 1, y - 2, w + 2, 1, P.iron);
  box(buf, x - 1, y, w + 2, h, P.ink);
  box(buf, x, y, w, h, P.blue);
  box(buf, x, y, w, 5, P.sky);
  box(buf, x, y + 5, w, 5, "#3a83dd");
  const ripple = tick(t, 350) % 4;
  for (let i = 0; i < w; i += 4) box(buf, x + ((i + ripple) % w), y, 2, 1, P.ice);
  box(buf, x, y + h - 3, w, 3, P.sand);
  for (let i = 0; i < w; i += 3) dot(buf, x + i, y + h - 3, P.cream);
  dot(buf, x + 5, y + h - 2, P.tan);
  dot(buf, x + 14, y + h - 1, P.tan);
  for (const [wx, tall, seed] of [[3, 7, 0], [6, 5, 2], [17, 8, 4], [20, 5, 6]]) {
    for (let j = 0; j < tall; j += 1) dot(buf, x + wx + Math.round(Math.sin(t / 600 + j / 2 + seed) * (j / 5)), y + h - 4 - j, j % 2 ? P.green : P.lime);
  }
  box(buf, x + 10, y + h - 6, 5, 3, P.slate);
  box(buf, x + 11, y + h - 7, 3, 1, P.steel);
  dot(buf, x + 12, y + h - 5, P.ink);
  const swimmers = [[0, 4, 5200, P.coral, P.gold], [0.4, 8, 7100, P.gold, P.cream], [0.7, 11, 6100, P.pink, P.rose]];
  for (const [phase, depth, lap, color, light] of swimmers) {
    const u = ((t / lap) + phase) % 1;
    const right = u < 0.5;
    const along = right ? u * 2 : 2 - u * 2;
    fish(buf, x + 3 + Math.round(along * (w - 7)), y + depth + Math.round(Math.sin(t / 500 + phase * 9)), color, light, right);
  }
  for (let i = 0; i < 5; i += 1) {
    const age = ((t + i * 470) % 2350) / 2350;
    const bx = x + 12 + Math.round(Math.sin(age * 8 + i) * 1.2);
    dot(buf, bx, y + h - 7 - age * (h - 9), P.white, 0.9 - age * 0.4);
    if (i % 2 === 0) dot(buf, bx + 1, y + h - 8 - age * (h - 9), P.ice, 0.6);
  }
  line(buf, x + 2, y + h - 5, x + 6, y + 2, P.white, 0.18);
  box(buf, x, y, 1, h, P.ice, 0.4);
  glow(buf, x + 11, y + 8, 18, P.sky, 0.14);
}

function recordPlayer(buf, t) {
  box(buf, 73, 47, 14, 9, P.wood);
  box(buf, 73, 47, 14, 1, P.tan);
  box(buf, 74, 49, 12, 6, P.brown);
  for (let i = 0; i < 5; i += 1) box(buf, 75 + i * 2, 49, 1, 6, [P.red, P.gold, P.teal, P.cream, P.violet][i]);
  box(buf, 73, 56, 2, 2, P.brown);
  box(buf, 85, 56, 2, 2, P.brown);
  box(buf, 73, 43, 14, 4, P.cream);
  box(buf, 73, 43, 14, 1, P.white);
  box(buf, 73, 46, 14, 1, P.sand);
  box(buf, 75, 41, 9, 3, P.ink);
  box(buf, 76, 40, 7, 1, P.ink);
  box(buf, 76, 44, 7, 1, P.ink);
  const spin = tick(t, 130) % 4;
  box(buf, 78, 41, 3, 3, P.coral);
  dot(buf, 79, 42, P.cream);
  dot(buf, 76 + [0, 6, 6, 0][spin], 41 + [0, 0, 2, 2][spin], P.slate);
  dot(buf, 77 + [1, 3, 4, 2][spin], 40 + [0, 0, 4, 4][spin], P.slate);
  line(buf, 85, 41, 82, 43, P.steel);
  dot(buf, 85, 41, P.gold);
  for (let i = 0; i < 3; i += 1) {
    const age = ((t + i * 1100) % 3300) / 3300;
    const nx = Math.round(81 + Math.sin(age * 7 + i * 2) * 3 + age * 4);
    const ny = Math.round(38 - age * 16);
    const color = [P.gold, P.rose, P.mint][i];
    if (age > 0.85) continue;
    box(buf, nx, ny - 3, 1, 4, color);
    box(buf, nx - 1, ny, 2, 1, color);
    dot(buf, nx + 1, ny - 3 + (i % 2), color);
    if (i === 1) { dot(buf, nx + 2, ny - 2, color); }
  }
}

function hanging(buf, x, drop, t, seed) {
  box(buf, x, 0, 1, drop, P.brown);
  line(buf, x, drop - 3, x - 3, drop, P.brown);
  line(buf, x, drop - 3, x + 3, drop, P.brown);
  box(buf, x - 3, drop, 7, 4, P.coral);
  box(buf, x - 3, drop, 7, 1, P.peach);
  box(buf, x - 2, drop + 4, 5, 1, P.wine);
  disc(buf, x, drop - 1, 2, P.green);
  dot(buf, x - 1, drop - 2, P.lime);
  dot(buf, x + 2, drop - 2, P.moss);
  for (const [off, long] of [[-4, 7], [-2, 4], [3, 9], [5, 5]]) {
    for (let j = 0; j < long; j += 1) {
      const sx = x + off + Math.round(Math.sin(t / 900 + seed + j / 3) * (j / 6));
      dot(buf, sx, drop + 1 + j, j % 3 === 2 ? P.lime : P.green);
    }
  }
}

function beanBag(buf) {
  box(buf, 79, 77, 18, 2, P.ink, 0.35);
  box(buf, 81, 68, 14, 10, P.coral);
  box(buf, 80, 71, 16, 6, P.coral);
  box(buf, 83, 66, 9, 2, P.coral);
  box(buf, 84, 66, 6, 1, P.peach);
  box(buf, 81, 68, 3, 2, P.peach);
  box(buf, 81, 76, 14, 2, P.wine);
  box(buf, 93, 70, 3, 7, P.red);
  box(buf, 85, 70, 7, 2, P.red);
  box(buf, 86, 70, 5, 1, P.wine);
  dot(buf, 87, 65, P.wine);
}

function floorLamp(buf, t) {
  box(buf, 109, 33, 1, 23, P.brown);
  box(buf, 107, 56, 5, 1, P.ink);
  box(buf, 107, 55, 5, 1, P.wood);
  for (let j = 0; j < 7; j += 1) {
    const half = 2 + Math.floor(j / 2);
    box(buf, 109 - half, 26 + j, half * 2 + 1, 1, j === 0 ? P.cream : P.gold);
    dot(buf, 109 + half, 26 + j, P.amber);
  }
  box(buf, 105, 32, 9, 1, P.amber);
  dot(buf, 111, 34 + (tick(t, 1200) % 2), P.cream);
  box(buf, 111, 33, 1, 1, P.ink);
  const soft = 0.3 + Math.sin(t / 1300) * 0.05;
  glow(buf, 109, 31, 15, P.gold, soft);
  for (let j = 0; j < 22; j += 1) box(buf, 105 - Math.floor(j / 4), 33 + j, 9 + Math.floor(j / 2), 1, P.gold, 0.07 * (1 - j / 24));
}

function exit(buf, t) {
  box(buf, 141, 18, 20, 38, P.ink);
  box(buf, 142, 19, 18, 37, P.wood);
  box(buf, 142, 19, 18, 1, P.tan);
  box(buf, 142, 19, 1, 37, P.tan);
  edge(buf, 145, 23, 12, 13, P.brown);
  edge(buf, 145, 39, 12, 13, P.brown);
  box(buf, 146, 24, 10, 11, P.wine);
  box(buf, 146, 24, 10, 4, "#3b2a66");
  box(buf, 146, 31, 10, 2, P.coral);
  box(buf, 146, 33, 10, 2, P.gold);
  box(buf, 151, 24, 1, 11, P.brown);
  box(buf, 143, 37, 2, 2, P.gold);
  box(buf, 146, 11, 11, 6, P.ink);
  text(buf, 148, 12, "", P.lime);
  box(buf, 147, 12, 9, 4, P.moss);
  dot(buf, 149 + (tick(t, 600) % 3) * 2, 14, P.lime);
  box(buf, 146, 40, 5, 4, P.cream);
  dot(buf, 147, 41, P.red);
  dot(buf, 149, 42, P.slate);
}

export default {
  name: "lounge",
  title: "Lounge",
  door: { side: "right", y: 77 },
  stations: [
    { x: 56, y: 73, pose: "type" },
    { x: 108, y: 77, pose: "act" },
    { x: 30, y: 77, pose: "act" },
    { x: 130, y: 77, pose: "act" },
  ],
  back(buf, t) {
    wall(buf, ["#4a2a55", "#5a3163", "#6a3a70"], DEEP);
    for (let x = 4; x < W; x += 8) box(buf, x, 40, 1, FLOOR - 43, DEEP, 0.18);
    box(buf, 0, 39, W, 1, "#7a4680");
    planks(buf, "#c98a6a", "#a8644e", "#6a3a3a");
    windowPane(buf, 40, 9, 36, 24, t, "dusk", P.cream);
    box(buf, 38, 8, 2, 28, P.wine);
    box(buf, 76, 8, 2, 28, P.wine);
    box(buf, 37, 7, 42, 2, P.brown);
    box(buf, 38, 8, 1, 28, P.pink, 0.6);
    box(buf, 76, 8, 1, 28, P.pink, 0.6);
    frameArt(buf, 22, 20, 12, 10, 2);
    frameArt(buf, 112, 6, 10, 9, 3);
    coffee(buf, t);
    neon(buf, t);
    sofa(buf);
    recordPlayer(buf, t);
    arcade(buf, t);
    floorLamp(buf, t);
    tank(buf, t);
    exit(buf, t);
    hanging(buf, 33, 7, t, 1);
    hanging(buf, 129, 5, t, 4);
    stringLights(buf, t);
    rug(buf, 36, 62, 62, 16, P.purple, P.wine, P.gold);
    rug(buf, 104, 66, 34, 11, P.teal, "#2f8f96", P.mint);
    beanBag(buf);
    plant(buf, 146, FLOOR + 8, "tree", t);
    plant(buf, 8, FLOOR + 22, "fern", t);
    glow(buf, 58, 30, 30, P.coral, 0.08);
    chair(buf, 56, 73, P.wine, P.pink);
  },
  front(buf, t) {
    desk(buf, 56, 73, t, { top: P.sand, side: P.tan, dark: P.wood, device: "laptop", glowColor: P.pink, extra: "plant" });
  },
};
