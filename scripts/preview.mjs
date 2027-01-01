import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { doorFrom } from "../mission-control/lib/door.mjs";
import { createMissionControl } from "../mission-control/server.mjs";
import { buildDemoHome, keepFresh, startDemoTrackers } from "../mission-control/test/support/demo-home.mjs";

const port = process.env.PORT;
const host = process.env.HOST;
if (!port || !host) {
  console.error("preview: set PORT and HOST, e.g. HOST=127.0.0.1 PORT=7160 sh scripts/preview.sh");
  process.exit(1);
}

const root = await mkdtemp(join(tmpdir(), "achentic-preview-"));
await writeFile(join(root, "owner"), String(process.pid));
const made = buildDemoHome(root);
await startDemoTrackers(made.monitoringFile);
keepFresh(made.claudeHome);

createMissionControl({ home: made.home, claudeHome: made.claudeHome, token: "", applyDecisions: false, door: doorFrom(process.env) }).listen(Number(port), host, () => {
  console.log(`preview on http://${host}:${port}  (made-up, changing data in ${root}; the real Achentic home is never read)`);
});
