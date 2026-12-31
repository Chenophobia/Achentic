import childProcess from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { isMainThread } from "node:worker_threads";
import { createMissionControl } from "../../server.mjs";

const { appendFileSync, readFileSync, openSync, readSync } = fs;
const counted = process.env.COUNT_FILE;
const note = (...words) => appendFileSync(counted, `${JSON.stringify(words)}\n`);
const opened = new Map();

fs.readFileSync = (file, ...rest) => {
  const content = readFileSync(file, ...rest);
  note("read", String(file), Buffer.byteLength(content));
  return content;
};
fs.openSync = (file, ...rest) => {
  const handle = openSync(file, ...rest);
  opened.set(handle, String(file));
  return handle;
};
fs.readSync = (handle, ...rest) => {
  const got = readSync(handle, ...rest);
  note("read", opened.get(handle) ?? "", got);
  return got;
};
for (const name of ["execFileSync", "spawn", "spawnSync"]) {
  const real = childProcess[name];
  childProcess[name] = (command, ...rest) => {
    note("command", command, 0);
    return real(command, ...rest);
  };
}
syncBuiltinESMExports();

if (isMainThread && process.argv[1].endsWith("counted-server.mjs")) {
  const server = createMissionControl({ home: process.env.ACHENTIC_HOME, claudeHome: process.env.CLAUDE_CONFIG_DIR, token: "", minFreeGb: 0.001 });
  server.listen(0, "127.0.0.1", () => console.log(server.address().port));
}
