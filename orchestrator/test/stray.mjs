import { spawn } from "node:child_process";
import { appendFileSync } from "node:fs";

const DEAF = 'process.on("SIGTERM", () => {}); setInterval(() => {}, 1000); console.log("ready");';
const PARENT = `
  const child = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(DEAF)}], { cwd: "/", detached: true, stdio: ["ignore", "pipe", "ignore"] });
  child.stdout.once("data", () => console.log(child.pid));
  setInterval(() => {}, 1000);
`;

export function leaveStray(cwd) {
  const stray = spawn(process.execPath, ["-e", PARENT], { cwd, detached: true, stdio: ["ignore", "pipe", "ignore"] });
  return new Promise((resolve) => stray.stdout.once("data", (child) => {
    appendFileSync(`${process.env.FAKE_PLAN}.strays`, `${stray.pid}\n${String(child).trim()}\n`);
    stray.stdout.destroy();
    stray.unref();
    resolve();
  }));
}
