import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, matchesGlob, relative, resolve } from "node:path";
import { jsonRows } from "./jsonl.mjs";
import { git, readText } from "./proc.mjs";

const NOTES = /\.md$/i;
const NOT_CODE = /(^|\/)(node_modules|dist|build|vendor|coverage)\/|^docs\/work\/|(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock)$|\.lock$|\.min\.\w+$|\.snap$/;
const GENERATED = /@generated|DO NOT EDIT/;

export const isNotes = (path) => NOTES.test(path);
export const isCode = (path) => !NOTES.test(path) && !NOT_CODE.test(path);

function linesIn(file) {
  let bytes;
  try {
    bytes = readFileSync(file);
  } catch {
    return undefined;
  }
  if (bytes.includes(0)) return undefined;
  const text = bytes.toString("utf8");
  if (GENERATED.test(text.slice(0, 400))) return undefined;
  return text === "" ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
}

export function projectFiles(repo) {
  const root = realpathSync(repo);
  const files = new Map();
  for (const path of git(root, "ls-files", "-z").split("\0").filter(Boolean)) {
    if (!isCode(path) && !isNotes(path)) continue;
    const lines = linesIn(join(root, path));
    if (lines !== undefined) files.set(path, lines);
  }
  return { root, files };
}

export function codeLines({ files }) {
  return [...files].reduce((total, [path, lines]) => total + (isCode(path) ? lines : 0), 0);
}

export function subagentFiles(dir) {
  const folder = join(dir, "subagents");
  return existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".jsonl")).sort().map((name) => join(folder, name)) : [];
}

export function sessionFiles(session, claudeHome = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude")) {
  const projects = join(claudeHome, "projects");
  if (!session || !existsSync(projects)) return [];
  const dir = readdirSync(projects).map((name) => join(projects, name)).find((name) => existsSync(join(name, `${session}.jsonl`)));
  return dir === undefined ? [] : [join(dir, `${session}.jsonl`), ...subagentFiles(join(dir, session))];
}

const TOKEN = /'[^']*'|"(?:\\.|[^"\\])*"|\$\{\w+\}|&&|\|\||[;|\n()]|(?:\\.|\$\{\w+\}|[^\s'"|;&\\()]|&(?!&))+/g;
const BREAKS = /^(&&|\|\||;|\n)$/;

const ASSIGNMENT = /^([A-Za-z_]\w*)=(.*)$/;

function commandsIn(command) {
  const commands = [[[]]];
  const values = new Map();
  const filled = (word) => word.replace(/\$\{(\w+)\}|\$(\w+)/g, (written, braced, bare) => values.get(braced ?? bare) ?? written);
  const end = () => {
    const words = commands.at(-1)[0];
    for (const word of words[0] === "export" ? words.slice(1) : words) {
      const set = word.match(ASSIGNMENT);
      if (!set) break;
      values.set(set[1], set[2].replace(/^['"]|['"]$/g, ""));
    }
  };
  for (const token of command.match(TOKEN) ?? []) {
    if (BREAKS.test(token) || token === "(" || token === ")") {
      end();
      if (token === "(" || token === ")") commands.push(token);
      commands.push([[]]);
    } else if (token === "|") commands.at(-1).push([]);
    else commands.at(-1).at(-1).push((token.startsWith("'") ? token : filled(token)).replace(/^['"]|['"]$/g, ""));
  }
  return commands;
}

const PRINTS = /^(cat|head|tail|sed|awk|nl|less|more|cut|sort|uniq|strings|grep|egrep|rg)$/;
const SEARCHES = /^(grep|egrep|rg)$/;
const KEYWORDS = /^(if|then|elif|else|while|until|do|!|\{|\()$/;

function unwrapped(words) {
  const at = words.findIndex((word) => !KEYWORDS.test(word) && !ASSIGNMENT.test(word));
  const [program = "", ...rest] = at === -1 ? [] : words.slice(at);
  return [basename(program), ...rest];
}

function opener(project, seen) {
  const named = (path, cwd) => {
    const full = isAbsolute(path) ? path : resolve(cwd, path);
    const real = existsSync(full) ? realpathSync(full) : full;
    const inside = relative(project.root, real);
    return project.files.has(inside) ? inside : undefined;
  };
  const lines = (path, from, to) => {
    const set = seen.get(path) ?? new Set();
    for (let line = Math.max(1, from); line <= Math.min(to, project.files.get(path)); line += 1) set.add(line);
    seen.set(path, set);
  };
  const whole = (path) => lines(path, 1, Infinity);
  const matching = (pattern, cwd) => {
    const inside = relative(project.root, resolve(cwd, pattern));
    return [...project.files.keys()].filter((path) => matchesGlob(path, inside) || path.startsWith(`${inside}/`) || inside === "");
  };
  const length = (path) => project.files.get(path);
  return { named, lines, whole, matching, length };
}

function printed(open, output, cwd, only) {
  const found = new Set();
  for (const line of output.split("\n")) {
    const full = line.match(/^(.+?)([:-])(\d+)\2/);
    const path = full && open.named(full[1], cwd);
    if (path) {
      open.lines(path, Number(full[3]), Number(full[3]));
      found.add(path);
      continue;
    }
    const bare = only && line.match(/^(\d+)[:-]/);
    if (bare) {
      open.lines(only, Number(bare[1]), Number(bare[1]));
      found.add(only);
      continue;
    }
    const prefix = line.match(/^([^:\s]+):/);
    const unnumbered = open.named(prefix ? prefix[1] : line.trim(), cwd);
    if (unnumbered && prefix) {
      open.whole(unnumbered);
      found.add(unnumbered);
    }
  }
  return found;
}

function patched(open, output, root) {
  let path;
  for (const line of output.split("\n")) {
    const file = line.match(/^(?:\+\+\+ b\/|diff --(?:cc|combined) )(.+)$/);
    if (file) path = open.named(file[1], root);
    else if (line.startsWith("diff --git")) path = undefined;
    const hunk = path && line.match(/^@@+(?: -\S+)+ \+(\d+)(?:,(\d+))? @@/);
    if (hunk) open.lines(path, Number(hunk[1]), Number(hunk[1]) + Number(hunk[2] ?? 1) - 1);
  }
}

function rangesOf([program, ...rest], length) {
  const words = rest.join(" ");
  if (program === "sed" && rest.includes("-n")) {
    const script = rest.find((word) => !word.startsWith("-"))?.split(";").map((one) => one.trim().match(/^(\d+)(?:,(\d+))?p$/));
    return script?.every(Boolean) ? script.map(([, from, to]) => [Number(from), Number(to ?? from)]) : undefined;
  }
  if (program === "awk") {
    const between = words.match(/^NR ?>= ?(\d+) ?&& ?NR ?<= ?(\d+) /) ?? words.match(/^NR ?== ?(\d+) ?, ?NR ?== ?(\d+) /);
    return between ? [[Number(between[1]), Number(between[2])]] : undefined;
  }
  if (program !== "head" && program !== "tail") return undefined;
  const count = Number(words.match(/(?:^| )-(?:n ?)?(\d+)/)?.[1]);
  if (count) return program === "head" ? [[1, count]] : [[length - count + 1, Infinity]];
  const from = program === "tail" && words.match(/(?:^| )-n ?\+(\d+)/)?.[1];
  return from ? [[Number(from), Infinity]] : undefined;
}

function searched([program], output) {
  const found = SEARCHES.test(program ?? "") ? [...output.matchAll(/^(\d+):/gm)].map(([, line]) => [Number(line), Number(line)]) : [];
  return found.length > 0 ? found : undefined;
}

function upTo(open, path, ranges) {
  if (ranges === undefined) return open.whole(path);
  for (const [from, to] of ranges) open.lines(path, from, to);
}

function shell(open, command, output, cwd, root) {
  let here = cwd;
  const outer = [];
  for (const one of commandsIn(command)) {
    if (one === "(") outer.push(here);
    if (one === ")") here = outer.pop() ?? here;
    if (typeof one === "string") continue;
    const [first, ...pipes] = one;
    let [program, ...rest] = unwrapped(first);
    let from = here;
    if (program === "git") {
      if (rest[0] === "-C" && rest[1]) [from, rest] = [resolve(from, rest[1]), rest.slice(2)];
      if (rest[0] === "grep") [program, rest] = ["grep", rest.slice(1)];
    }
    const piped = (path) => (pipes.length === 1 ? (rangesOf(pipes[0], open.length(path)) ?? searched(pipes[0], output)) : undefined);
    if (program === "cd" && rest[0]) here = resolve(here, rest[0]);
    if (program === "git" && /^(diff|show|log)$/.test(rest[0] ?? "")) {
      patched(open, output, root);
      const at = rest.find((word) => /^[^-][^:]*:./.test(word));
      const path = at && open.named(at.slice(at.indexOf(":") + 1), root);
      if (path) upTo(open, path, piped(path));
      continue;
    }
    const counts = (words) => words[0] === "wc" || (SEARCHES.test(words[0] ?? "") && words.some((word) => /^-[a-zA-Z]*[clLq]/.test(word)));
    if (!PRINTS.test(program ?? "") || counts(first) || pipes.some(counts)) continue;
    const args = rest.filter((word) => !word.startsWith("-") && !/^\d*[<>]/.test(word));
    const files = args.flatMap((word) => (/[*?{]/.test(word) ? open.matching(word, from) : [open.named(word, from)])).filter(Boolean);
    if (SEARCHES.test(program)) {
      const found = printed(open, output, from, files.length === 1 ? files[0] : undefined);
      if (found.size === 0 && files.length === 1 && output.trim() !== "") open.whole(files[0]);
      continue;
    }
    if (output.trim() === "" || rest.some((word) => word === "-i" || word.startsWith(">"))) continue;
    const numbered = program === "nl" || (program === "cat" && rest.includes("-n")) ? [...output.matchAll(/^ *(\d+)\t/gm)] : [];
    if (numbered.length > 0 && files.length === 1) {
      for (const [, line] of numbered) open.lines(files[0], Number(line), Number(line));
      continue;
    }
    for (const path of files) {
      const through = files.length === 1 && /^(cat|nl)$/.test(program) ? piped(path) : undefined;
      upTo(open, path, rangesOf([program, ...rest], open.length(path)) ?? through);
    }
  }
}

const textOf = (content) => (Array.isArray(content) ? content.map((block) => block.text ?? "").join("\n") : String(content ?? ""));

function result(open, root, use, output, cwd) {
  const input = use.input ?? {};
  if (use.name === "Bash") return shell(open, String(input.command ?? ""), output, cwd, root);
  if (use.name === "Grep") {
    if (input.output_mode !== "content") return;
    const only = input.path && open.named(input.path, cwd);
    const found = printed(open, output, cwd, only);
    if (only && found.size === 0 && !/^No (matches|files) found/.test(output)) open.whole(only);
    return;
  }
  const path = use.name === "Read" && open.named(String(input.file_path ?? ""), cwd);
  if (!path) return;
  const numbers = [...output.matchAll(/^\s*(\d+)[\t→]/gm)].map((match) => Number(match[1]));
  if (numbers.length === 0) return open.whole(path);
  for (const line of numbers) open.lines(path, line, line);
}

const SAVED = /^<persisted-output>[\s\S]*?saved to:\s*(\S+\/tool-results\/\S+)/;
const GAP = "diff --git gap";

function opens({ name, input = {} }) {
  return String((name === "Read" ? input.file_path : name === "Grep" ? input.path : input.command) ?? "");
}

function reopened(source, use, output) {
  if (use.name === "Read") {
    for (const [, at, line] of output.matchAll(/^\s*(\d+)[\t→](.*)$/gm)) source.lines[at - 1] = line;
    return Array.from(source.lines, (line) => line ?? GAP).join("\n");
  }
  const numbered = use.name === "Grep" || /\b(grep|rg)\b[^|;&]*\s-[a-zA-Z]*n/.test(opens(use));
  return numbered ? output.replace(/^\d+[:-]/gm, "") : output;
}

export function linesRead(records, project, since = 0) {
  const seen = new Map();
  const open = opener(project, seen);
  for (const record of records) {
    const uses = new Map();
    const saved = new Map();
    for (const row of jsonRows(readText(record))) {
      if (!Array.isArray(row.message?.content)) continue;
      for (const block of row.message.content) {
        if (block.type === "tool_use") uses.set(block.id, { ...block, cwd: row.cwd ?? project.root });
        const use = block.type === "tool_result" && uses.get(block.tool_use_id);
        if (!use || (block.is_error && use.name !== "Bash")) continue;
        const output = textOf(block.content);
        const source = [...saved].find(([path]) => opens(use).includes(path))?.[1];
        const path = output.match(SAVED)?.[1];
        if (path) saved.set(path, source ?? { use, lines: [] });
        const again = source && reopened(source, use, output);
        if (Date.parse(row.timestamp) < since) continue;
        result(open, project.root, use, output, use.cwd);
        if (source) result(open, project.root, source.use, again, source.use.cwd);
      }
    }
  }
  return seen;
}

export function shareRead(records, project, since) {
  const seen = linesRead(records, project, since);
  const total = codeLines(project);
  const count = (wanted) => [...seen].reduce((sum, [path, lines]) => sum + (wanted(path) ? lines.size : 0), 0);
  const code = count(isCode);
  return { share: total > 0 ? Math.round((code * 1000) / total) / 10 : 0, code, of: total, notes: count(isNotes) };
}
