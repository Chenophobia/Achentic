import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ROLES_DIR, roles } from "../../orchestrator/lib/roles.mjs";

const REPOSITORY = join(dirname(fileURLToPath(import.meta.url)), "../..");

function history(file) {
  try {
    const said = execFileSync("git", ["log", "--follow", "--format=%h%x09%cI%x09%s", "--", file], { cwd: ROLES_DIR, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return said.split("\n").filter(Boolean).map((line) => {
      const [commit, at, ...title] = line.split("\t");
      return { commit, at, title: title.join("\t") };
    });
  } catch {
    return [];
  }
}

export function agentFiles() {
  return roles().map(({ key, file, name, description, model, effort, hardEffort, securityEffort, tools, skills }) => ({
    id: key,
    name,
    description,
    file: file.slice(join(REPOSITORY, "/").length),
    model,
    effort,
    hardEffort,
    securityEffort,
    tools,
    skills,
    history: history(file),
  }));
}
