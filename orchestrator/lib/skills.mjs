import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

const configDir = () => process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude");
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;
const FORK = /^context:\s*["']?fork["']?(?:\s+#.*|\s*)$/m;
const NAME = /^name:[ \t]*(?:"([^"]*)"|'([^']*)'|(.*?))(?:[ \t]+#.*)?[ \t\r]*$/m;

const head = (file) => readFileSync(file, "utf8").match(FRONTMATTER)?.[1] ?? "";
const named = (file) => head(file).match(NAME)?.slice(1).find(Boolean);
const below = (dir, options) => (existsSync(dir) ? readdirSync(dir, options) : []);
const command = (path) => (path?.endsWith(".md") ? path.slice(0, -".md".length).replaceAll("/", ":") : undefined);

function own(root, prefix = "") {
  const skills = below(join(root, "skills")).map((folder) => ({
    file: join(root, "skills", folder, "SKILL.md"),
    answers: (skill, file) => skill === `${prefix}${folder}` || (prefix === "" && skill === named(file)),
  }));
  const commands = below(join(root, "commands"), { recursive: true }).map((path) => ({
    file: join(root, "commands", path),
    answers: (skill) => command(path) !== undefined && skill === `${prefix}${command(path)}`,
  }));
  return [...skills.filter(({ file }) => existsSync(file)), ...commands];
}

function installed() {
  const file = join(configDir(), "plugins/installed_plugins.json");
  if (!existsSync(file)) return [];
  const { plugins = {} } = JSON.parse(readFileSync(file, "utf8"));
  return Object.entries(plugins).flatMap(([name, copies]) => copies.map((copy) => [name.split("@")[0], copy.installPath]));
}

function shipped([plugin, root]) {
  return below(root, { recursive: true }).flatMap((path) => {
    const file = join(root, path);
    if (basename(path) === "SKILL.md") return [{ file, answers: (skill) => skill === `${plugin}:${basename(dirname(file))}` || skill === named(file) }];
    const name = command(`/${path}`.split("/commands/")[1]);
    return name === undefined ? [] : [{ file, answers: (skill) => skill === `${plugin}:${name}` }];
  });
}

export function forks(called, folders) {
  const skill = called.replace(/^\//, "");
  const [scope, rest] = skill.split(":");
  const roots = folders.filter(Boolean);
  const offered = [
    ...[configDir(), ...roots.map((folder) => join(folder, ".claude"))].flatMap((root) => own(root)),
    ...(rest === undefined ? [] : roots.flatMap((folder) => own(join(folder, scope, ".claude"), `${scope}:`))),
    ...installed().flatMap(shipped),
  ];
  const found = offered.find(({ file, answers }) => answers(skill, file));
  return found !== undefined && FORK.test(head(found.file));
}
