#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const repo = process.cwd();
const notesAt = process.argv.indexOf("--notes");
const root = notesAt === -1 ? repo : process.argv[notesAt + 1];
const standard = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "docs-standard.json"), "utf8"),
);
const baseAt = process.argv.indexOf("--base");
const rules = notesAt === -1 ? standard.pages : standard.notes.pages;
const problems = [];
const report = (file, line, message) => problems.push(`${file}:${line}: ${message}`);
const git = (...args) =>
  execFileSync("git", args, { cwd: repo, encoding: "utf8" }).split("\n").filter(Boolean);
const under = (path, prefix) => (prefix.endsWith("/") ? path.startsWith(prefix) : path === prefix);
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const slug = (title) =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .trim()
    .replace(/ /g, "-");

function ruleFor(path) {
  const direct = path.startsWith("docs/") && path.split("/").length === 2;
  return rules.find((page) =>
    page.match.endsWith("/") ? path.startsWith(page.match) && !direct : path === page.match,
  );
}

function frontMatterOf(lines) {
  if (lines[0] !== "---") return { keys: undefined, sources: [], bodyStart: 0 };
  const end = lines.indexOf("---", 1);
  if (end === -1) return { keys: undefined, sources: [], bodyStart: 0 };
  const keys = new Map();
  const sources = [];
  for (const line of lines.slice(1, end)) {
    const pair = line.match(/^(\w+):\s*(.*)$/);
    const item = line.match(/^\s+-\s+(.+)$/);
    if (pair) keys.set(pair[1], pair[2].trim().replace(/^["']|["']$/g, ""));
    else if (item && [...keys.keys()].at(-1) === "sources") sources.push(item[1].trim());
  }
  return { keys, sources, bodyStart: end + 1 };
}

function read(path) {
  const lines = readFileSync(join(root, path), "utf8").split("\n");
  const front = frontMatterOf(lines);
  const body = [];
  const fences = [];
  let fence;
  lines.forEach((text, index) => {
    if (index < front.bodyStart) return;
    const mark = text.match(/^\s*(```+|~~~+)\s*(.*)$/);
    if (fence === undefined && mark) {
      fence = { line: index + 1, info: mark[2].trim(), code: [] };
      fences.push(fence);
    } else if (fence !== undefined && mark && mark[2] === "") fence = undefined;
    else if (fence !== undefined) fence.code.push(text);
    else body.push({ line: index + 1, text, plain: text.replace(/`[^`]*`/g, "``") });
  });
  const headings = body.flatMap(({ line, text }) => {
    const found = text.match(/^(#{1,6})\s+(.+?)\s*$/);
    return found ? [{ line, depth: found[1].length, title: found[2] }] : [];
  });
  return { path, lines, front, body, fences, headings };
}

function checkFrontMatter(page, rule) {
  if (!rule.frontMatter) return;
  const { keys, sources } = page.front;
  if (keys === undefined)
    return report(page.path, 1, `front matter is missing; it needs ${rule.frontMatter.join(", ")}`);
  for (const key of rule.frontMatter)
    if (!keys.has(key)) report(page.path, 1, `front matter has no ${key}`);
  if (keys.has("type") && keys.get("type") !== rule.type)
    report(page.path, 1, `front matter type is ${keys.get("type")}; pages here are ${rule.type}`);
  for (const source of sources)
    if (!existsSync(join(root, source)))
      report(page.path, 1, `sources names ${source}, which does not exist`);
}

function checkHeadingShape(page) {
  const { headings, path } = page;
  const first = page.body.find((entry) => entry.text.trim() !== "");
  if (
    headings.filter((heading) => heading.depth === 1).length !== 1 ||
    first?.line !== headings[0]?.line ||
    headings[0]?.depth !== 1
  ) {
    report(path, first?.line ?? 1, "a page starts with its one H1 and has no other");
  }
  const seen = new Set();
  headings.forEach((heading, index) => {
    if (heading.depth > standard.limits.headingDepth)
      report(path, heading.line, `heading is deeper than H${standard.limits.headingDepth}`);
    if (index > 0 && heading.depth > headings[index - 1].depth + 1)
      report(path, heading.line, "heading skips a level");
    if (/[.:;,!?]$/.test(heading.title)) report(path, heading.line, "heading ends in punctuation");
    if (seen.has(heading.title))
      report(path, heading.line, `heading "${heading.title}" appears twice`);
    seen.add(heading.title);
  });
}

function checkSections(page, rule) {
  if (rule.headings === undefined) return;
  const found = page.headings.filter((heading) => heading.depth === 2);
  let at = 0;
  for (const wanted of rule.headings) {
    if (wanted === "*") return;
    const optional = wanted.endsWith("?");
    const title = optional ? wanted.slice(0, -1) : wanted;
    if (found[at]?.title === title) at += 1;
    else if (!optional)
      return report(
        page.path,
        found[at]?.line ?? 1,
        `section "${title}" is missing or out of order; a ${rule.type} page has, in order: ${rule.headings.join(", ")}`,
      );
  }
  if (found[at] !== undefined)
    report(
      page.path,
      found[at].line,
      `section "${found[at].title}" is not part of a ${rule.type} page`,
    );
}

function checkFences(page) {
  for (const fence of page.fences) {
    const [language, flag] = fence.info.split(/\s+/);
    if (!language) report(page.path, fence.line, "code block names no language");
    if (
      /^(sh|bash|shell|zsh|console)$/.test(language ?? "") &&
      fence.code.some((text) => text.startsWith("$ "))
    ) {
      report(page.path, fence.line, "command starts with a $ prompt");
    }
    if (flag !== "check") continue;
    const outcome = spawnSync("sh", ["-c", fence.code.join("\n")], {
      cwd: repo,
      encoding: "utf8",
      timeout: 60_000,
    });
    if (outcome.status !== 0)
      report(
        page.path,
        fence.line,
        `checked command failed (exit ${outcome.status}): ${(outcome.stderr || outcome.stdout || "").trim().split("\n").at(-1)}`,
      );
  }
}

function anchorsOf(path) {
  return new Set(read(path).headings.map((heading) => slug(heading.title)));
}

function checkTarget(page, line, target) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return;
  const [file, anchor] = target.split("#");
  const path = file === "" ? page.path : normalize(join(dirname(page.path), decodeURI(file)));
  if (!existsSync(join(root, path)))
    return report(page.path, line, `link to ${target} goes nowhere`);
  if (anchor && path.endsWith(".md") && !anchorsOf(path).has(anchor))
    report(page.path, line, `link to ${target} names a heading that is not there`);
}

function checkLinks(page) {
  const targets = [];
  for (const { line, plain } of page.body) {
    for (const [, text, target] of plain.matchAll(/!?\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)) {
      targets.push(target);
      checkTarget(page, line, target);
      if (standard.linkText.includes(text.trim().toLowerCase()))
        report(page.path, line, `link text "${text}" does not say where the link goes`);
    }
    if (/(?<![(<[])\bhttps?:\/\//.test(plain.replace(/\]\([^)]*\)/g, "]()")))
      report(page.path, line, "bare URL; give it link text");
  }
  return targets;
}

function paragraphs(page) {
  const blocks = [];
  let open;
  for (const entry of page.body) {
    const prose = entry.plain.trim() !== "" && !/^\s*([#|>]|[-*+]\s|\d+\.\s|<)/.test(entry.plain);
    if (!prose) open = undefined;
    else if (open === undefined) {
      open = { line: entry.line, text: entry.plain.trim() };
      blocks.push(open);
    } else open.text += ` ${entry.plain.trim()}`;
  }
  return blocks;
}

function checkWords(page) {
  for (const { line, plain } of page.body) {
    for (const word of standard.words) {
      if (new RegExp(`(?<![\\w-])${escaped(word)}(?![\\w-])`, "i").test(plain))
        report(page.path, line, `"${word}" is on the list of words not to use`);
    }
    if (/\w!(\s|$)/.test(plain)) report(page.path, line, "exclamation mark");
    if (/\p{Extended_Pictographic}/u.test(plain)) report(page.path, line, "emoji or pictograph");
  }
}

function checkLengths(page) {
  const { limits } = standard;
  for (const block of paragraphs(page)) {
    const sentences = block.text.split(/(?<=[.?!])\s+/);
    if (sentences.length > limits.paragraphSentences)
      report(
        page.path,
        block.line,
        `paragraph has ${sentences.length} sentences; the limit is ${limits.paragraphSentences}`,
      );
    for (const sentence of sentences.filter(
      (one) => one.split(/\s+/).length > limits.sentenceWords,
    )) {
      report(
        page.path,
        block.line,
        `sentence has ${sentence.split(/\s+/).length} words; the limit is ${limits.sentenceWords}: "${sentence.slice(0, 50)}..."`,
      );
    }
  }
}

function checkProse(page) {
  checkWords(page);
  checkLengths(page);
}

function checkPage(path) {
  const rule = ruleFor(path);
  if (rule === undefined) {
    report(
      path,
      1,
      notesAt === -1
        ? "is not part of the documentation tree in scripts/docs-standard.json; move it under docs/ or to docs/archive/"
        : "is not a note page; use features/, reference/, architecture.md or runbook.md",
    );
    return { path, targets: [] };
  }
  const page = read(path);
  checkFrontMatter(page, rule);
  checkHeadingShape(page);
  checkSections(page, rule);
  if (notesAt !== -1) checkNote(page, rule);
  checkFences(page);
  const targets = checkLinks(page).map((target) =>
    normalize(join(dirname(path), target.split("#")[0])),
  );
  const length = page.lines.length - (page.lines.at(-1) === "" ? 1 : 0);
  if (rule.maxLines !== undefined && length > rule.maxLines)
    report(path, rule.maxLines, `has ${length} lines; the limit is ${rule.maxLines}`);
  if (rule.prose) checkProse(page);
  return { path, targets, sources: page.front.sources };
}

function held(ref, path) {
  return spawnSync("git", ["cat-file", "-e", `${ref}:${path}`], { cwd: repo }).status === 0;
}

function addedSince(path) {
  if (baseAt === -1) return false;
  const base = process.argv[baseAt + 1];
  return held(base, path) && !held(git("merge-base", base, "HEAD")[0], path);
}

function sectionsOf(page) {
  const found = page.headings.filter((heading) => heading.depth === 2);
  return found.map(({ line, title }, at) => ({
    line,
    title,
    lines: page.lines.slice(line, (found[at + 1]?.line ?? page.lines.length + 1) - 1),
  }));
}

const isPath = (word) =>
  /^[\w.@-]*\/[\w.@/-]+$|^[\w@.-]+\.(?:[cm]?[jt]sx?|json|sh|md|css|html|py|swift|ya?ml|toml|sql)$/.test(
    word,
  );

function checkFile(page, line, path) {
  if (!existsSync(join(repo, path)) && !addedSince(path))
    report(page.path, line, `names the file ${path}, which is gone`);
}

function checkFileLine(page, line, text) {
  const item = text.match(/^[-*]\s+`([^`]+)`(.*)$/);
  if (!item && !/^\s+\S/.test(text))
    return report(page.path, line, "start each line under Files with a path in backticks");
  const rest = item ? item[2] : text;
  if (item) checkFile(page, line, item[1]);
  for (const [, path] of rest.matchAll(/`([^`]+)`/g)) if (isPath(path)) checkFile(page, line, path);
  for (const word of rest.replace(/`[^`]*`/g, " ").split(/[\s,;()]+/)) {
    const path = word.replace(/[.:]+$/, "");
    if (isPath(path)) report(page.path, line, `put ${path} in backticks, so that it is checked`);
  }
}

function checkNote(page, rule) {
  for (const { line, title, lines } of sectionsOf(page)) {
    if (rule.headings?.includes(title) && lines.every((text) => text.trim() === ""))
      report(page.path, line, `section "${title}" is empty`);
    if (title !== "Files") continue;
    lines.forEach((text, at) => {
      if (text.trim() !== "") checkFileLine(page, line + at + 1, text);
    });
  }
}

function checkMap(checked) {
  const features = checked.filter((page) => page.path.startsWith("features/"));
  const map = checked.find((page) => page.path === "architecture.md");
  for (const { path } of features)
    if (!map?.targets.includes(path)) report("architecture.md", 1, `does not link to ${path}`);
}

function notePages() {
  return readdirSync(root, { recursive: true }).filter((path) => path.endsWith(".md"));
}

function pages() {
  if (notesAt !== -1) return notePages();
  return git("ls-files", "--cached", "--others", "--exclude-standard", "--", "*.md")
    .filter((path) => existsSync(join(root, path)))
    .filter((path) => !standard.ignore.some((prefix) => under(path, prefix)));
}

function covers(source, changed) {
  const folder =
    source.endsWith("/") ||
    (existsSync(join(root, source)) && statSync(join(root, source)).isDirectory());
  return (
    changed === source ||
    (folder && changed.startsWith(source.endsWith("/") ? source : `${source}/`))
  );
}

function affected(base) {
  const changed = git("diff", "--name-only", `${base}...HEAD`);
  for (const path of pages().filter((candidate) => ruleFor(candidate) !== undefined)) {
    const hit = read(path).front.sources.filter((source) =>
      changed.some((file) => covers(source, file)),
    );
    if (hit.length > 0) console.log(`${path} (describes ${hit.join(", ")})`);
  }
}

function check() {
  for (const path of notesAt === -1 ? standard.required : [])
    if (!existsSync(join(root, path))) report(path, 1, "is required and missing");
  const checked = pages().map(checkPage);
  if (notesAt !== -1) checkMap(checked);
  const index = checked.find((page) => page.path === "docs/README.md");
  for (const page of checked) {
    if (
      index !== undefined &&
      page.path.startsWith("docs/") &&
      page.path !== index.path &&
      !index.targets.includes(page.path)
    ) {
      report(index.path, 1, `does not list ${page.path}`);
    }
  }
  if (problems.length === 0) return console.log(`docs: ok (${checked.length} pages)`);
  console.error(problems.join("\n"));
  console.error(`docs: ${problems.length} problem(s). The standard is scripts/docs-standard.json.`);
  process.exitCode = 1;
}

const at = process.argv.indexOf("--affected");
if (at === -1) check();
else affected(process.argv[at + 1] ?? "main");
