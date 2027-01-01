import { appendFileSync } from "node:fs";

const [megabytes, file] = process.argv.slice(2);
appendFileSync(file, `${process.pid}\n`);
const held = [];
const timer = setInterval(() => {
  if (held.length * 20 < Number(megabytes)) return held.push(Buffer.alloc(20 << 20, 1));
  appendFileSync(file, "full\n");
  clearInterval(timer);
  setInterval(() => {}, 1000);
}, 50);
