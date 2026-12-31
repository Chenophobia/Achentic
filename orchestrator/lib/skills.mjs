import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const configDir = () => process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude");
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;
const FORK = /^context:\s*["']?fork["']?\s*$/m;

function installed(plugin) {
  const file = join(configDir(), "plugins/installed_plugins.json");
  if (!existsSync(file)) return [];
  const { plugins = {} } = JSON.parse(readFileSync(file, "utf8"));
  return Object.entries(plugins).filter(([name]) => name.split("@")[0] === plugin).flatMap(([, copies]) => copies.map((copy) => copy.installPath));
}

const inside = (root, name) => [join(root, "skills", name, "SKILL.md"), join(root, "commands", `${name}.md`)];

function files(skill, cwd) {
  const [first, second] = skill.split(":");
  if (second === undefined) return [configDir(), join(cwd, ".claude")].flatMap((root) => inside(root, first));
  const shipped = installed(first).filter(existsSync).flatMap((root) =>
    readdirSync(root, { recursive: true })
      .filter((path) => `/${path}`.endsWith(`/${second}/SKILL.md`) || `/${path}`.endsWith(`/commands/${second}.md`))
      .map((path) => join(root, path)));
  return [...inside(join(cwd, first, ".claude"), second), ...shipped];
}

export function forks(skill, cwd) {
  const file = files(skill.replace(/^\//, ""), cwd).find(existsSync);
  return file !== undefined && FORK.test(readFileSync(file, "utf8").match(FRONTMATTER)?.[1] ?? "");
}
