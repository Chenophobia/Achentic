import { P, box, dot, frame, line, rgb, tick } from "./core.mjs";

const SW = 38;
const SH = 36;
const CX = 14;
const FEET = 34;

export const LOOKS = {
  dev: { skin: "#f2c7a0", skinShade: "#d49a78", hair: "#3a2a3a", hairLight: "#5b4660", top: P.amber, topShade: P.orange, topLight: P.gold, legs: P.iron, legsShade: P.night, shoe: P.white, gear: "none", trim: "headphones", helmet: P.gold, style: "messy", prop: "laptop" },
  research: { skin: "#e8b48a", skinShade: "#c2855f", hair: "#a2452e", hairLight: "#d9702a", top: P.blue, topShade: P.navy, topLight: P.sky, legs: P.sand, legsShade: P.tan, shoe: P.brown, gear: "glasses", trim: "glasses", helmet: P.sky, style: "bun", prop: "book" },
  design: { skin: "#f5d0b0", skinShade: "#dba283", hair: "#1f1d36", hairLight: "#3d3a66", top: P.violet, topShade: P.purple, topLight: P.lilac, legs: P.ink, legsShade: P.ink, shoe: P.red, gear: "none", trim: "beret", helmet: P.lilac, style: "bob", prop: "brush" },
  frontend: { skin: "#c98a5e", skinShade: "#9a5f3e", hair: "#f0c040", hairLight: "#ffe89a", top: P.pink, topShade: P.wine, topLight: P.rose, legs: P.navy, legsShade: P.night, shoe: P.mint, gear: "none", trim: "cap", helmet: P.rose, style: "short", prop: "tablet" },
  backend: { skin: "#f2c7a0", skinShade: "#d49a78", hair: "#5a3a29", hairLight: "#8a5a3a", top: P.teal, topShade: "#173f4a", topLight: P.mint, legs: P.brown, legsShade: "#3a2418", shoe: P.ink, gear: "none", trim: "beanie", helmet: P.mint, style: "beard", prop: "mug" },
  qa: { skin: "#7a4a30", skinShade: "#54301f", hair: "#1a1420", hairLight: "#3a2a3a", top: P.green, topShade: P.moss, topLight: P.lime, legs: P.slate, legsShade: P.iron, shoe: P.amber, gear: "none", trim: "hardhat", helmet: P.lime, style: "short", prop: "clipboard" },
  review: { skin: "#eec0a0", skinShade: "#c9906e", hair: "#c9d1e0", hairLight: "#f4f4f4", top: P.navy, topShade: P.night, topLight: P.blue, legs: P.night, legsShade: P.ink, shoe: P.ink, gear: "monocle", trim: "monocle", helmet: P.fog, style: "swept", prop: "stamp" },
};

function shadeOf(color, by = 0.45) {
  const [r, g, b] = rgb(color);
  const part = (value, tint) => Math.round(value * (1 - by) + tint * by * 0.35).toString(16).padStart(2, "0");
  return `#${part(r, 40)}${part(g, 20)}${part(b, 70)}`;
}

function outlined(sprite) {
  const { w, h, data } = sprite;
  const out = frame(w, h);
  out.data.set(data);
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if (solid(x, y)) continue;
    const near = [[x, y + 1], [x, y - 1], [x + 1, y], [x - 1, y]].find(([i, j]) => solid(i, j));
    if (!near) continue;
    const at = (near[1] * w + near[0]) * 4;
    const dark = shadeOf(`#${[data[at], data[at + 1], data[at + 2]].map((value) => value.toString(16).padStart(2, "0")).join("")}`, 0.72);
    dot(out, x, y, dark);
  }
  return out;
}

function headFront(s, look, top, blink, gaze = 0) {
  const x = CX - 6;
  box(s, x + 1, top, 10, 1, look.hair);
  box(s, x, top + 1, 12, 9, look.skin);
  box(s, x + 1, top + 10, 10, 1, look.skinShade);
  box(s, x, top + 1, 12, 3, look.hair);
  box(s, x + 2, top + 1, 5, 1, look.hairLight);
  box(s, x, top + 4, 1, 3, look.hair);
  box(s, x + 11, top + 4, 1, 3, look.hair);
  box(s, x + 11, top + 7, 1, 3, look.skinShade);
  if (look.style === "messy") { dot(s, x + 3, top + 4, look.hair); dot(s, x + 4, top + 4, look.hair); dot(s, x + 8, top + 4, look.hair); dot(s, x - 1, top + 2, look.hair); dot(s, x + 12, top + 3, look.hair); dot(s, x + 5, top - 1, look.hair); dot(s, x + 8, top - 1, look.hair); }
  if (look.style === "bob") { box(s, x - 1, top + 2, 2, 8, look.hair); box(s, x + 11, top + 2, 2, 8, look.hair); box(s, x + 1, top + 4, 4, 1, look.hair); dot(s, x - 1, top + 3, look.hairLight); }
  if (look.style === "bun") { box(s, x + 4, top - 3, 4, 3, look.hair); dot(s, x + 5, top - 3, look.hairLight); box(s, x + 8, top + 4, 3, 1, look.hair); box(s, x - 1, top + 3, 1, 4, look.hair); }
  if (look.style === "short") { box(s, x + 1, top + 4, 2, 1, look.hair); box(s, x + 9, top + 4, 2, 1, look.hair); }
  if (look.style === "swept") { box(s, x + 5, top + 4, 6, 1, look.hair); box(s, x + 9, top + 5, 2, 1, look.hair); dot(s, x + 12, top + 2, look.hair); box(s, x + 6, top, 4, 1, look.hairLight); }
  if (look.style === "beard") { box(s, x, top + 7, 12, 3, look.hair); box(s, x + 1, top + 10, 10, 1, look.hair); box(s, x + 3, top + 7, 6, 1, look.skin); box(s, x + 5, top + 9, 2, 1, look.skinShade); }
  const ey = top + 6;
  if (blink) { box(s, x + 2, ey + 1, 2, 1, look.skinShade); box(s, x + 8, ey + 1, 2, 1, look.skinShade); }
  else {
    box(s, x + 2 + gaze, ey, 2, 2, P.ink); box(s, x + 8 + gaze, ey, 2, 2, P.ink);
    dot(s, x + 2 + gaze, ey, P.white); dot(s, x + 8 + gaze, ey, P.white);
  }
  if (look.style !== "beard") { dot(s, x + 1, top + 8, P.coral, 0.55); dot(s, x + 10, top + 8, P.coral, 0.55); box(s, x + 5, top + 9, 2, 1, look.skinShade); }
  gearFront(s, look, x, top);
}

function gearFront(s, look, x, top) {
  const dark = shadeOf(look.helmet, 0.32);
  box(s, x, top - 2, 12, 4, look.helmet); box(s, x + 2, top - 3, 8, 1, look.helmet);
  box(s, x + 1, top - 2, 3, 1, P.white); box(s, x + 9, top - 1, 3, 3, dark);
  box(s, x - 1, top + 2, 14, 1, dark);
  box(s, x + 4, top - 3, 4, 4, P.iron); box(s, x + 5, top - 2, 2, 2, P.cream); dot(s, x + 5, top - 2, P.white);
  if (look.gear === "headphones") { box(s, x + 1, top - 1, 10, 1, P.iron); box(s, x - 1, top, 2, 2, P.iron); box(s, x + 11, top, 2, 2, P.iron); box(s, x - 2, top + 3, 3, 5, P.teal); box(s, x + 11, top + 3, 3, 5, P.teal); box(s, x - 2, top + 4, 1, 3, P.mint); box(s, x + 13, top + 4, 1, 3, "#173f4a"); }
  if (look.gear === "glasses") { box(s, x + 1, top + 5, 4, 4, P.ink); box(s, x + 7, top + 5, 4, 4, P.ink); box(s, x + 2, top + 6, 2, 2, P.ice); box(s, x + 8, top + 6, 2, 2, P.ice); dot(s, x + 3, top + 7, P.ink); dot(s, x + 9, top + 7, P.ink); box(s, x + 5, top + 6, 2, 1, P.ink); }
  if (look.gear === "beret") { box(s, x - 1, top - 1, 13, 3, P.red); box(s, x + 1, top - 2, 10, 1, P.red); box(s, x + 2, top - 2, 5, 1, P.coral); box(s, x - 1, top + 1, 13, 1, P.wine); dot(s, x + 7, top - 3, P.wine); }
  if (look.gear === "cap") { box(s, x, top - 1, 12, 4, P.sky); box(s, x + 1, top - 2, 10, 1, P.sky); box(s, x + 2, top - 1, 4, 1, P.ice); box(s, x - 1, top + 3, 14, 1, P.blue); box(s, x + 5, top, 2, 2, P.white); }
  if (look.gear === "beanie") { box(s, x, top - 1, 12, 4, P.coral); box(s, x + 1, top - 2, 10, 1, P.coral); box(s, x, top + 2, 12, 2, P.red); for (let i = 0; i < 12; i += 2) dot(s, x + i, top + 2, P.wine); box(s, x + 5, top - 4, 2, 2, P.cream); box(s, x + 2, top - 1, 4, 1, P.peach); }
  if (look.gear === "hardhat") { box(s, x, top - 2, 12, 4, P.gold); box(s, x + 2, top - 3, 8, 1, P.gold); box(s, x + 5, top - 3, 2, 5, P.amber); box(s, x - 1, top + 2, 14, 1, P.amber); box(s, x + 1, top - 2, 3, 1, P.cream); }
  if (look.gear === "monocle") { box(s, x + 7, top + 5, 4, 4, P.gold); box(s, x + 8, top + 6, 2, 2, P.ice); dot(s, x + 9, top + 7, P.ink); line(s, x + 10, top + 9, x + 11, top + 12, P.gold); }
}

function torsoFront(s, look, top, wide = 8) {
  const x = CX - wide / 2;
  box(s, CX - 2, top - 1, 4, 1, look.skinShade);
  box(s, x, top, wide, 7, look.top);
  box(s, x, top, 2, 6, look.topLight);
  box(s, x + wide - 2, top + 1, 2, 6, look.topShade);
  box(s, x + 1, top + 6, wide - 1, 1, look.topShade);
  if (look.trim === "headphones") { box(s, CX - 2, top, 4, 2, look.topShade); line(s, CX - 1, top + 2, CX - 1, top + 4, P.cream); line(s, CX, top + 2, CX, top + 4, P.cream); box(s, CX - 2, top + 5, 4, 1, look.topShade); }
  if (look.trim === "hardhat") { box(s, CX - 1, top, 2, 7, P.white); box(s, x, top + 3, wide, 1, P.gold); }
  if (look.trim === "monocle") { box(s, CX - 1, top, 2, 6, P.white); box(s, CX - 1, top + 1, 2, 3, P.red); dot(s, CX - 2, top, P.white); dot(s, CX + 1, top, P.white); }
  if (look.trim === "glasses") { box(s, CX - 1, top, 2, 2, P.cream); dot(s, CX - 1, top + 3, P.gold); dot(s, CX - 1, top + 5, P.gold); }
  if (look.trim === "beret") { box(s, x, top, wide, 1, look.topShade); box(s, CX - 3, top + 3, 6, 1, P.lilac); }
  if (look.trim === "cap") { box(s, CX - 2, top + 2, 4, 3, P.white); dot(s, CX - 1, top + 3, P.pink); dot(s, CX, top + 3, P.sky); }
  if (look.trim === "beanie") { for (let j = 1; j < 7; j += 2) box(s, x, top + j, wide, 1, look.topShade); box(s, CX - 1, top, 1, 7, look.topShade); }
}

function arm(s, look, x0, y0, x1, y1, hand = true) {
  line(s, x0, y0, x1, y1, look.top);
  line(s, x0 + 1, y0, x1 + 1, y1, look.topShade);
  if (hand) box(s, x1, y1, 2, 2, look.skin);
}

function legsFront(s, look, top, spread = 0) {
  box(s, CX - 4, top, 8, 2, look.legs);
  box(s, CX - 4 - spread, top + 2, 3, 3, look.legs);
  box(s, CX + 1 + spread, top + 2, 3, 3, look.legs);
  box(s, CX + 3 + spread, top + 2, 1, 3, look.legsShade);
  box(s, CX - 1, top + 2, 2, 1, look.legsShade);
  box(s, CX - 5 - spread, top + 5, 4, 2, look.shoe);
  box(s, CX + 1 + spread, top + 5, 4, 2, look.shoe);
  box(s, CX - 5 - spread, top + 6, 4, 1, shadeOf(look.shoe, 0.4));
  box(s, CX + 1 + spread, top + 6, 4, 1, shadeOf(look.shoe, 0.4));
}

function prop(s, look, t, hx, hy) {
  const step = tick(t, 220);
  if (look.prop === "book") { box(s, hx - 5, hy - 2, 10, 5, P.wine); box(s, hx - 4, hy - 3, 8, 4, P.cream); box(s, hx, hy - 3, 1, 5, P.sand); for (let i = 0; i < 3; i += 1) { dot(s, hx - 3 + i, hy - 2, P.steel); dot(s, hx + 2 + i, hy - 1, P.steel); } if (step % 8 === 0) line(s, hx, hy - 3, hx + 2, hy - 6, P.white); }
  if (look.prop === "clipboard") { box(s, hx - 4, hy - 5, 7, 8, P.tan); box(s, hx - 3, hy - 4, 5, 6, P.white); box(s, hx - 2, hy - 6, 3, 2, P.steel); const done = step % 12; for (let i = 0; i < 3; i += 1) { box(s, hx - 1, hy - 3 + i * 2, 2, 1, P.steel); dot(s, hx - 3, hy - 3 + i * 2, done > i * 3 ? P.green : P.fog); } }
  if (look.prop === "tablet") { box(s, hx - 5, hy - 4, 10, 7, P.ink); box(s, hx - 4, hy - 3, 8, 5, P.night); box(s, hx - 4, hy - 3, 8, 1, P.pink); box(s, hx - 3, hy - 1, 3, 2, P.sky); box(s, hx + 1, hy - 1, 2, 2, step % 6 < 3 ? P.gold : P.mint); }
  if (look.prop === "mug") { box(s, hx - 2, hy - 3, 4, 4, P.white); box(s, hx + 2, hy - 2, 1, 2, P.white); box(s, hx - 2, hy - 3, 4, 1, P.brown); dot(s, hx - 1 + (step % 2), hy - 5 - (step % 3), P.fog, 0.8); dot(s, hx + (step % 2), hy - 7 - (step % 3), P.fog, 0.5); }
  if (look.prop === "laptop") { box(s, hx - 5, hy - 5, 10, 6, P.steel); box(s, hx - 4, hy - 4, 8, 4, P.fog); dot(s, hx, hy - 2, P.amber); box(s, hx - 6, hy + 1, 12, 1, P.slate); }
  if (look.prop === "stamp") { box(s, hx - 1, hy - 6, 3, 3, P.wood); box(s, hx - 2, hy - 3, 5, 2, P.red); box(s, hx - 2, hy - 1, 5, 1, P.wine); }
}

function front(look, pose, t) {
  const s = frame(SW, SH);
  const beat = tick(t, 400) % 2;
  const blink = tick(t, 150) % 23 === 0;
  if (pose === "type") {
    const base = FEET - 13 + beat * 0;
    const tap = tick(t, 130) % 4;
    torsoFront(s, look, base);
    arm(s, look, CX - 5, base + 1, CX - 4, base + 5 + (tap === 0 ? 1 : 0));
    arm(s, look, CX + 4, base + 1, CX + 3, base + 5 + (tap === 2 ? 1 : 0));
    headFront(s, look, base - 12 + (tick(t, 900) % 6 === 0 ? 1 : 0), blink, tick(t, 1300) % 3 === 0 ? 1 : 0);
    return s;
  }
  if (pose === "act") {
    const base = FEET - 14 - beat;
    legsFront(s, look, FEET - 7);
    torsoFront(s, look, base);
    const swing = tick(t, 180) % 6;
    if (look.prop === "brush") {
      arm(s, look, CX - 5, base + 1, CX - 6, base + 5);
      box(s, CX - 9, base + 4, 5, 4, P.tan); dot(s, CX - 8, base + 5, P.red); dot(s, CX - 6, base + 5, P.sky); dot(s, CX - 7, base + 6, P.gold);
      const reach = [0, 1, 2, 3, 2, 1][swing];
      arm(s, look, CX + 4, base + 1, CX + 7, base - 1 - reach);
      line(s, CX + 8, base - 2 - reach, CX + 11, base - 5 - reach, P.wood); dot(s, CX + 12, base - 6 - reach, [P.red, P.gold, P.sky, P.pink, P.lime, P.violet][swing]);
    } else if (look.prop === "stamp") {
      arm(s, look, CX - 5, base + 1, CX - 5, base + 6);
      const down = swing < 2 ? 4 : 0;
      arm(s, look, CX + 4, base + 1, CX + 6, base + 1 + down, false);
      prop(s, look, t, CX + 7, base + 1 + down);
    } else if (look.prop === "mug") {
      arm(s, look, CX - 5, base + 1, CX - 5, base + 6);
      const sip = tick(t, 300) % 10 < 3 ? 4 : 0;
      arm(s, look, CX + 4, base + 1, CX + 5, base + 4 - sip, false);
      prop(s, look, t, CX + 6, base + 5 - sip);
    } else {
      arm(s, look, CX - 5, base + 1, CX - 3, base + 5, false);
      arm(s, look, CX + 4, base + 1, CX + 2, base + 5, false);
      prop(s, look, t, CX, base + 6);
      box(s, CX - 5, base + 6, 2, 2, look.skin); box(s, CX + 3, base + 6, 2, 2, look.skin);
    }
    headFront(s, look, base - 12, blink, tick(t, 1100) % 4 === 0 ? -1 : 0);
    return s;
  }
  const base = FEET - 14 - beat;
  legsFront(s, look, FEET - 7);
  torsoFront(s, look, base);
  arm(s, look, CX - 5, base + 1, CX - 5, base + 6);
  arm(s, look, CX + 4, base + 1, CX + 4, base + 6);
  headFront(s, look, base - 12, blink);
  return s;
}

function side(look, t, dig = false) {
  const s = frame(SW, SH);
  const step = tick(t, dig ? 95 : 110) % 8;
  const hit = dig && (step === 5 || step === 6);
  const lift = dig ? (step === 2 || step === 3 ? 1 : 0) : step % 4 === 1 || step % 4 === 2 ? 1 : 0;
  const stride = dig ? 3 : [3, 2, 0, -2, -3, -2, 0, 2][step];
  const hip = FEET - 7 - lift;
  const base = hip - 7;
  const back = shadeOf(look.legs, 0.3);
  line(s, CX - 1, hip, CX - 1 - stride, FEET - 2, back); line(s, CX, hip, CX - stride, FEET - 2, back);
  box(s, CX - 1 - stride, FEET - 2 + (stride < -1 ? -1 : 0), 4, 2, shadeOf(look.shoe, 0.35));
  line(s, CX - 1, hip, CX - 1 + stride, FEET - 2, look.legs); line(s, CX, hip, CX + stride, FEET - 2, look.legs); line(s, CX + 1, hip, CX + 1 + stride, FEET - 2, look.legsShade);
  box(s, CX - 1 + stride, FEET - 2 + (stride > 1 ? -1 : 0), 4, 2, look.shoe);
  if (!dig) arm(s, look, CX, base + 1, CX + stride, base + 6);
  box(s, CX - 3, base, 6, 8, look.top);
  box(s, CX - 3, base, 1, 7, look.topShade);
  box(s, CX + 1, base, 2, 5, look.topLight);
  box(s, CX - 3, base + 7, 6, 1, look.topShade);
  if (!dig) { line(s, CX - 1, base + 1, CX - 1 - stride, base + 5, look.top); line(s, CX, base + 1, CX - stride, base + 5, look.topShade); box(s, CX - 1 - stride, base + 5, 2, 2, look.skin); }
  const top = base - 12 + (hit ? 1 : 0);
  const x = CX - 6 + (hit ? 1 : 0);
  box(s, x + 1, top, 10, 1, look.hair);
  box(s, x, top + 1, 12, 9, look.skin);
  box(s, x + 1, top + 10, 9, 1, look.skinShade);
  box(s, x, top + 1, 12, 3, look.hair);
  box(s, x, top + 4, 5, 4, look.hair);
  box(s, x, top + 8, 3, 2, look.hair);
  box(s, x + 4, top + 1, 5, 1, look.hairLight);
  dot(s, x + 12, top + 7, look.skin);
  box(s, x + 9, top + 6, 2, 2, P.ink); dot(s, x + 9, top + 6, P.white);
  dot(s, x + 8, top + 8, P.coral, 0.55);
  box(s, x + 9, top + 9, 2, 1, look.skinShade);
  box(s, x + 5, top + 6, 1, 2, look.skinShade);
  if (look.style === "beard") { box(s, x + 5, top + 8, 7, 2, look.hair); box(s, x + 6, top + 10, 5, 1, look.hair); }
  if (look.style === "bob") box(s, x - 1, top + 2, 6, 8, look.hair);
  if (look.style === "bun") { box(s, x - 3, top + 1, 4, 4, look.hair); dot(s, x - 2, top + 1, look.hairLight); }
  if (look.style === "messy") { dot(s, x - 1, top + 3, look.hair); dot(s, x + 4, top - 1, look.hair); dot(s, x + 7, top - 1, look.hair); dot(s, x + 9, top + 4, look.hair); }
  if (look.style === "swept") { box(s, x - 1, top + 2, 2, 5, look.hair); box(s, x + 7, top + 4, 4, 1, look.hair); }
  if (look.gear === "glasses") { box(s, x + 8, top + 5, 4, 4, P.ink); box(s, x + 9, top + 6, 2, 2, P.ice); dot(s, x + 10, top + 7, P.ink); box(s, x + 5, top + 6, 3, 1, P.ink); }
  if (look.gear === "monocle") { box(s, x + 8, top + 5, 4, 4, P.gold); box(s, x + 9, top + 6, 2, 2, P.ice); dot(s, x + 10, top + 7, P.ink); }
  const dark = shadeOf(look.helmet, 0.32);
  box(s, x, top - 2, 12, 4, look.helmet); box(s, x + 2, top - 3, 8, 1, look.helmet);
  box(s, x + 3, top - 2, 4, 1, P.white); box(s, x, top - 1, 3, 3, dark);
  box(s, x, top + 2, 14, 1, dark);
  box(s, x + 10, top - 2, 3, 3, P.iron); box(s, x + 12, top - 1, 1, 2, P.cream);
  if (dig) pick(s, look, step, base);
  return s;
}

function pick(s, look, step, base) {
  const angle = ([-150, -128, -108, -62, -12, 16, 16, -48][step] * Math.PI) / 180;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const sx = CX + 2;
  const sy = base + 2;
  const hand = [sx + dx * 6, sy + dy * 6];
  const tip = [sx + dx * 16, sy + dy * 16];
  line(s, CX - 1, sy, hand[0] - dx * 2, hand[1] - dy * 2, look.topShade);
  line(s, hand[0] - dx * 3, hand[1] - dy * 3, tip[0], tip[1], P.wood);
  line(s, hand[0] - dx * 3, hand[1] - dy * 3 - 1, tip[0], tip[1] - 1, P.tan);
  for (let i = -6; i <= 6; i += 1) {
    const curl = Math.abs(i) > 2 ? (Math.abs(i) - 2) * 0.8 : 0;
    const px = tip[0] - dy * i - dx * curl;
    const py = tip[1] + dx * i - dy * curl;
    dot(s, px, py, Math.abs(i) > 4 ? P.fog : P.steel);
    dot(s, px + dx, py + dy, i < 0 ? P.white : P.slate);
    if (Math.abs(i) < 2) dot(s, px - dx, py - dy, P.iron);
  }
  line(s, sx, sy, hand[0], hand[1], look.top);
  line(s, sx, sy + 1, hand[0], hand[1] + 1, look.topShade);
  box(s, Math.round(hand[0]), Math.round(hand[1]), 2, 2, look.skin);
  box(s, Math.round(hand[0] - dx * 2), Math.round(hand[1] - dy * 2), 2, 2, look.skinShade);
  s.fx = [];
  if (step === 5) for (const [i, j, color] of [[1, -2, P.white], [2, 1, P.gold], [0, 3, P.gold], [3, -1, P.cream], [-1, -3, P.gold], [2, -4, P.white]]) s.fx.push([tip[0] + i, tip[1] + j, color]);
  if (step === 6) for (const [i, j, color] of [[-2, -5, P.gold], [1, -6, P.steel], [-4, -3, P.steel], [3, 3, P.gold], [-1, 4, P.slate]]) s.fx.push([tip[0] + i, tip[1] + j, color]);
  if (step === 7) for (const [i, j, color] of [[-4, -7, P.steel], [-6, -2, P.slate], [0, 6, P.slate]]) s.fx.push([tip[0] + i, tip[1] + j, color]);
}

function robot(pose, t) {
  const s = frame(SW, SH);
  const hover = tick(t, 300) % 2;
  const top = FEET - 24 - hover;
  const scan = tick(t, 90) % 12;
  const moving = pose === "walk";
  box(s, CX - 1, top - 1, 2, 3, P.slate);
  dot(s, CX - 1, top - 3, tick(t, 250) % 2 ? P.red : P.coral); dot(s, CX, top - 3, tick(t, 250) % 2 ? P.red : P.coral); dot(s, CX - 1, top - 2, P.wine); dot(s, CX, top - 2, P.wine);
  box(s, CX - 6, top + 2, 12, 9, P.fog);
  box(s, CX - 6, top + 2, 12, 1, P.white); box(s, CX - 6, top + 2, 1, 8, P.white);
  box(s, CX + 4, top + 3, 2, 8, P.steel); box(s, CX - 5, top + 10, 10, 1, P.steel);
  box(s, CX - 8, top + 5, 2, 4, P.slate); box(s, CX + 6, top + 5, 2, 4, P.slate);
  box(s, CX - 4, top + 4, 8, 4, P.ink);
  if (moving) { box(s, CX, top + 5, 3, 2, P.mint); dot(s, CX + 2, top + 5, P.white); }
  else if (pose === "type" || pose === "act") { const at = scan < 6 ? scan : 11 - scan; box(s, CX - 4 + at, top + 5, 2, 2, P.lime); dot(s, CX - 3 + at, top + 5, P.white); }
  else { box(s, CX - 3, top + 5, 2, 2, P.mint); box(s, CX + 1, top + 5, 2, 2, P.mint); }
  box(s, CX - 2, top + 9, 4, 1, P.slate);
  box(s, CX - 2, top + 11, 4, 1, P.iron);
  box(s, CX - 5, top + 12, 10, 8, P.steel);
  box(s, CX - 5, top + 12, 10, 1, P.fog); box(s, CX - 5, top + 12, 1, 7, P.fog);
  box(s, CX + 3, top + 13, 2, 7, P.slate); box(s, CX - 4, top + 19, 8, 1, P.slate);
  box(s, CX - 3, top + 14, 6, 4, P.night);
  for (let i = 0; i < 3; i += 1) dot(s, CX - 2 + i * 2, top + 15, tick(t, 160 + i * 70) % 3 === 0 ? P.lime : P.moss);
  box(s, CX - 2, top + 17, 1 + (tick(t, 200) % 4), 1, P.gold);
  const raise = pose === "act" || pose === "type" ? (tick(t, 260) % 4 < 2 ? 2 : 0) : 0;
  box(s, CX - 8, top + 13, 2, 6 - raise, P.slate); box(s, CX - 9, top + 18 - raise, 3, 2, P.iron);
  if (pose === "mine") {
    const spin = tick(t, 60) % 3;
    const push = tick(t, 240) % 2;
    box(s, CX + 6, top + 13, 3 + push, 4, P.slate); box(s, CX + 6, top + 13, 3 + push, 1, P.fog);
    for (let i = 0; i < 5; i += 1) { box(s, CX + 9 + push + i, top + 13 + Math.floor(i / 2) + (i > 3 ? 1 : 0), 1, 4 - i + (i > 3 ? 0 : 0) || 1, (i + spin) % 3 === 0 ? P.white : (i + spin) % 3 === 1 ? P.steel : P.iron); }
    s.fx = [];
    const burst = tick(t, 95) % 4;
    for (const [i, j, color] of [[[1, -2, P.gold], [2, 2, P.white]], [[2, -3, P.white], [0, 3, P.gold], [3, 0, P.cream]], [[-1, -4, P.gold], [3, 3, P.steel]], [[2, -1, P.gold]]][burst]) s.fx.push([CX + 13 + push + i, top + 15 + j, color]);
  } else { box(s, CX + 6, top + 13, 2, 6, P.slate); box(s, CX + 6, top + 18, 3, 2, P.iron); }
  box(s, CX - 3, top + 20, 6, 2, P.iron);
  box(s, CX - 2, top + 22, 4, 1, P.slate);
  const flame = tick(t, 80) % 3;
  box(s, CX - 1, top + 23, 2, 1 + flame, P.sky); dot(s, CX - 1 + (flame % 2), top + 24 + flame, P.ice, 0.8);
  if (moving) { dot(s, CX - 4, top + 24, P.ice, 0.5); dot(s, CX - 6, top + 23 + flame, P.ice, 0.3); }
  return s;
}

const kept = new Map();

function sprite(role, auto, pose, t) {
  const phase = Math.floor(t / 10) % 3900;
  const key = `${auto ? "robot" : role}:${pose}:${phase}`;
  let found = kept.get(key);
  if (found === undefined) {
    const look = LOOKS[role] ?? LOOKS.dev;
    const raw = auto ? robot(pose, phase * 10) : pose === "walk" ? side(look, phase * 10) : pose === "mine" ? side(look, phase * 10, true) : front(look, pose, phase * 10);
    found = outlined(raw);
    for (const [fx, fy, color] of raw.fx ?? []) dot(found, fx, fy, color);
    if (kept.size > 4000) kept.clear();
    kept.set(key, found);
  }
  return found;
}

export function person(buf, x, feetY, who, pose, t, flip = false, alpha = 1) {
  const s = sprite(who.role, who.auto === true, pose, t);
  const left = Math.round(x) - (flip ? s.w - 1 - CX : CX);
  const top = Math.round(feetY) - FEET;
  for (let j = 0; j < s.h; j += 1) for (let i = 0; i < s.w; i += 1) {
    const at = (j * s.w + (flip ? s.w - 1 - i : i)) * 4;
    if (s.data[at + 3] === 0) continue;
    const px = left + i;
    const py = top + j;
    if (px < 0 || py < 0 || px >= buf.w || py >= buf.h) continue;
    const to = (py * buf.w + px) * 4;
    const d = buf.data;
    d[to] += (s.data[at] - d[to]) * alpha; d[to + 1] += (s.data[at + 1] - d[to + 1]) * alpha; d[to + 2] += (s.data[at + 2] - d[to + 2]) * alpha; d[to + 3] = 255;
  }
}

export function shadow(buf, x, feetY, wide = 7) {
  for (let i = -wide; i <= wide; i += 1) dot(buf, x + i, feetY, P.ink, 0.28);
  for (let i = -wide + 2; i <= wide - 2; i += 1) dot(buf, x + i, feetY + 1, P.ink, 0.2);
}
