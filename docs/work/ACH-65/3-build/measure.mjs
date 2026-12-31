import { spawn } from "node:child_process";
import { homedir, loadavg } from "node:os";
import { join, resolve } from "node:path";

const port = 7170;

async function measure(name, tree) {
  const child = spawn(process.execPath, [join(tree, "mission-control/server.mjs")], { env: { ...process.env, ACHENTIC_HOME: join(homedir(), ".achentic"), CLAUDE_CONFIG_DIR: join(homedir(), ".claude"),ACHENTIC_MC_PORT: String(port), ACHENTIC_MC_HOST: "127.0.0.1", ACHENTIC_MC_VIEW_ONLY: "1", ACHENTIC_MC_TOKEN: "", ACHENTIC_GLITCHTIP_TOKEN: "" }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((done) => child.stdout.once("data", done));
  const get = async (path) => (await fetch(`http://127.0.0.1:${port}${path}`)).json();
  let sizes = "";
  const page = async () => {
    const from = performance.now();
    const [apps] = await Promise.all([get("/api/overview"), get("/api/workforce"), get("/api/machines")]);
    const lists = await Promise.all(apps.map((app) => get(`/api/apps/${app.name}/tickets`)));
    const board = performance.now() - from;
    await Promise.all(apps.map((app) => get(`/api/apps/${app.name}/monitoring`)));
    sizes = lists.map((list) => list.length).join(", ");
    return { board, round: performance.now() - from };
  };
  const wrong = async () => {
    const from = performance.now();
    await (await fetch(`http://127.0.0.1:${port}/nothing-here`)).text();
    return performance.now() - from;
  };
  const span = (values) => `${Math.round(Math.min(...values))}-${Math.round(Math.max(...values))} ms`;
  const first = await page();
  const one = [];
  for (let round = 0; round < 5; round += 1) one.push(await page());
  const three = [];
  const missing = [];
  for (let round = 0; round < 5; round += 1) {
    const pages = [page(), page(), page()];
    for (let probe = 0; probe < 5; probe += 1) {
      await new Promise((done) => setTimeout(done, 20));
      missing.push(await wrong());
    }
    three.push(...(await Promise.all(pages)));
  }
  console.log(`${name}: tickets per project ${sizes}; load ${loadavg().map((load) => load.toFixed(1)).join(" ")}`);
  console.log(`| ${name} | ${Math.round(first.board)} ms (${Math.round(first.round)}) | ${span(one.map((time) => time.board))} (${span(one.map((time) => time.round))}) | ${span(three.map((time) => time.board))} (${span(three.map((time) => time.round))}) | ${span(missing)} |`);
  const exited = new Promise((done) => child.once("exit", done));
  child.kill();
  await exited;
}

await measure("before", resolve(process.argv[2]));
await measure("after", resolve("."));
