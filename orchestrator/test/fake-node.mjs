import { appendFileSync, mkdirSync } from "node:fs";

const cfg = `${process.env.HOME ?? ""}/.fake-node`;
mkdirSync(cfg, { recursive: true });

const args = process.argv.slice(2);

appendFileSync(`${cfg}/calls`, `${JSON.stringify({ script: args[0] ?? "", args, cwd: process.cwd(), env: process.env })}\n`);
