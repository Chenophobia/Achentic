export const W = 160;
export const H = 80;

export const P = {
  ink: "#14121f", night: "#1f1d36", navy: "#2a2f5b", blue: "#3b5dc9", sky: "#41a6f6", ice: "#a4ddf5",
  white: "#f4f4f4", fog: "#c9d1e0", steel: "#94a3b8", slate: "#566c86", iron: "#333c57",
  plum: "#3e2347", wine: "#7a2a4d", red: "#c93a4b", coral: "#ef7d57", peach: "#f5b78a",
  brown: "#5a3a29", wood: "#8a5a3a", tan: "#b9835a", sand: "#e0c08a", cream: "#f6e7c1",
  gold: "#ffcd75", amber: "#e8a23a", orange: "#d9702a",
  moss: "#26593f", green: "#38b764", lime: "#a7f070", teal: "#257179", mint: "#73d9c8",
  purple: "#5d275d", violet: "#8b5fbf", lilac: "#c3a3e6", pink: "#e06aa0", rose: "#f4a6c0",
};

const parsed = new Map();

export function rgb(color) {
  const hex = P[color] ?? color;
  let found = parsed.get(hex);
  if (found === undefined) {
    found = [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
    parsed.set(hex, found);
  }
  return found;
}

export function frame(w = W, h = H) {
  return { w, h, data: new Uint8ClampedArray(w * h * 4) };
}

export function dot(buf, x, y, color, alpha = 1) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= buf.w || py >= buf.h) return;
  const [r, g, b] = rgb(color);
  const at = (py * buf.w + px) * 4;
  const d = buf.data;
  if (alpha >= 1 || d[at + 3] === 0) {
    d[at] = r; d[at + 1] = g; d[at + 2] = b; d[at + 3] = 255;
    return;
  }
  d[at] += (r - d[at]) * alpha;
  d[at + 1] += (g - d[at + 1]) * alpha;
  d[at + 2] += (b - d[at + 2]) * alpha;
}

export function box(buf, x, y, w, h, color, alpha = 1) {
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) dot(buf, x + i, y + j, color, alpha);
}

export function edge(buf, x, y, w, h, color) {
  box(buf, x, y, w, 1, color);
  box(buf, x, y + h - 1, w, 1, color);
  box(buf, x, y, 1, h, color);
  box(buf, x + w - 1, y, 1, h, color);
}

export function line(buf, x0, y0, x1, y1, color, alpha = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i += 1) dot(buf, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, color, alpha);
}

export function disc(buf, cx, cy, r, color, alpha = 1) {
  for (let j = -r; j <= r; j += 1) for (let i = -r; i <= r; i += 1) if (i * i + j * j <= r * r + r * 0.6) dot(buf, cx + i, cy + j, color, alpha);
}

export function checker(buf, x, y, w, h, color, phase = 0, alpha = 1) {
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) if ((x + i + y + j + phase) % 2 === 0) dot(buf, x + i, y + j, color, alpha);
}

export function bands(buf, x, y, w, h, colors) {
  const each = h / colors.length;
  colors.forEach((color, index) => {
    const top = Math.round(y + index * each);
    const bottom = Math.round(y + (index + 1) * each);
    box(buf, x, top, w, bottom - top, color);
    if (index > 0) checker(buf, x, top, w, 1, colors[index - 1]);
  });
}

export function stamp(buf, x, y, rows, legend, flip = false) {
  rows.forEach((row, j) => {
    const width = row.length;
    for (let i = 0; i < width; i += 1) {
      const color = legend[row[i]];
      if (color !== undefined) dot(buf, x + (flip ? width - 1 - i : i), y + j, color);
    }
  });
}

export function glow(buf, cx, cy, r, color, strength = 0.35) {
  for (let j = -r; j <= r; j += 1) for (let i = -r; i <= r; i += 1) {
    const far = Math.sqrt(i * i + j * j) / r;
    if (far < 1) dot(buf, cx + i, cy + j, color, strength * (1 - far) * (1 - far));
  }
}

export function noise(a, b = 0) {
  let n = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function tick(t, ms) {
  return Math.floor(t / ms);
}

const FONT = {
  A: "0101111011101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111", F: "111100110100100",
  G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010", K: "101101110101101", L: "100100100100111",
  M: "101111111101101", N: "110101101101101", O: "010101101101010", P: "110101110100100", Q: "010101101110011", R: "110101110101101",
  S: "011100010001110", T: "111010010010010", U: "101101101101111", V: "101101101101010", W: "101101111111101", X: "101101010101101",
  Y: "101101010010010", Z: "111001010100111", 0: "111101101101111", 1: "010110010010111", 2: "110001010100111", 3: "110001010001110",
  4: "101101111001001", 5: "111100110001110", 6: "011100110101010", 7: "111001010010010", 8: "010101010101010", 9: "010101011001110",
  "-": "000000111000000", ".": "000000000000010", "!": "010010010000010", "?": "110001010000010", ":": "000010000010000", "/": "001001010100100",
  "+": "000010111010000", ">": "100010001010100", "<": "001010100010001", "#": "101111101111101", "%": "101001010100101", "=": "000111000111000",
};
FONT.A = "010101111101101";
FONT[8] = "111101111101111";
FONT[9] = "111101111001110";
FONT[6] = "011100111101111";

export function text(buf, x, y, string, color) {
  let at = x;
  for (const letter of String(string).toUpperCase()) {
    const glyph = FONT[letter];
    if (glyph) for (let i = 0; i < 15; i += 1) if (glyph[i] === "1") dot(buf, at + (i % 3), y + Math.floor(i / 3), color);
    at += 4;
  }
  return at;
}
