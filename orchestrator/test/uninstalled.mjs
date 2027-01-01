import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function copyUninstalled(from, to) {
  cpSync(from, to, { recursive: true, filter: (path) => !path.includes("node_modules") });
  const file = join(to, "package.json");
  if (!existsSync(file)) return;
  const { devDependencies, ...manifest } = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
}
