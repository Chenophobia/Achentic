import { spawn } from "node:child_process";
import { appendFileSync } from "node:fs";

const DEAF = 'process.on("SIGTERM", () => {}); setInterval(() => {}, 1000); console.log("ready");';

process.on("SIGTERM", () => {});
const child = spawn(process.execPath, ["-e", DEAF], { detached: true, stdio: ["ignore", "pipe", "ignore"] });
child.stdout.once("data", () => appendFileSync(`${process.env.FAKE_PLAN}.pids`, `${process.pid} ${child.pid}\n`));
setInterval(() => {}, 1000);
await new Promise(() => {});
