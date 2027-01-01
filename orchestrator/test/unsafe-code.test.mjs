import assert from "node:assert/strict";
import { test } from "node:test";
import { codeCheck } from "../lib/unsafe.mjs";

const SHELL = 'import { execFile, execSync, spawn } from "node:child_process";\n';
const PATH = 'import { createReadStream, readFileSync } from "node:fs";\nimport { basename, join, relative, resolve } from "node:path";\n';

const FOUND = {
  "command-from-text": [
    [`${SHELL}export const log = (branch) => execSync(\`git log \${branch}\`);`, 2],
    [`${SHELL}export function log(branch) {\n  const line = "git log " + branch;\n  return execSync(line);\n}`, 4],
    [`${SHELL}export const log = (branch) => execSync(["git", "log", branch].join(" "));`, 2],
    [`${SHELL}export const log = (branch) => spawn("sh", ["-c", \`git log \${branch}\`]);`, 2],
    [`${SHELL}export const log = (branch) => spawn(\`git log \${branch}\`, { shell: true });`, 2],
    [`${SHELL}export const log = (branch) => spawn("git", ["log", branch], { shell: true });`, 2],
    ['import { exec } from "node:child_process";\nimport { promisify } from "node:util";\nconst run = promisify(exec);\nexport const log = (branch) => run(`git log ${branch}`);', 4],
    ['import * as programs from "node:child_process";\nexport const log = (branch) => programs.exec("git log " + branch);', 2],
    [`${SHELL}export const run = (req) => execSync(req.body.command);`, 2],
    [`${SHELL}export function run(req) {\n  const { command } = req.query;\n  exec(command);\n}`, 4],
    [`${SHELL}export const run = (req) => spawn(req.body.program, ["--version"]);`, 2],
    [`${SHELL}export const run = (req) => spawn("sh", ["-c", req.body.command]);`, 2],
    [`${SHELL}export const run = (req) => execFile(req.query.tool);`, 2],
    [`${SHELL}export const run = (req) => spawn(req.body.command, { shell: true });`, 2],
  ],
  "query-from-text": [
    ["export const rows = (req, db) => db.query(req.body.sql);", 1],
    ["export function rows(req, pool) {\n  const { sql } = req.query;\n  return pool.query(sql);\n}", 3],
    ["export const rows = (req, db) => db.prepare(req.query.q).all();", 1],
    ["export const rows = (req, prisma) => prisma.$queryRawUnsafe(req.body.sql);", 1],
    ["export const rows = (req, app) => app.locals.db.all(req.body.sql);", 1],
    ["export const rows = (req) => getDb().prepare(req.body.sql).all();", 1],
    ["export const card = (db, id) => db.prepare(`SELECT * FROM cards WHERE id = ${id}`).get();", 1],
    ['export const card = (db, id) => db.query("SELECT * FROM cards WHERE id = " + id);', 1],
    ['export function card(db, id) {\n  let text = "SELECT * FROM cards";\n  if (id) text += " WHERE id = " + id;\n  return db.query(text);\n}', 4],
    ["export const drop = (prisma, name) => prisma.$executeRawUnsafe(`DELETE FROM cards WHERE name = '${name}'`);", 1],
    ["export const table = (req, db) => db.exec(`CREATE TABLE ${req.body.name} (id INTEGER)`);", 1],
  ],
  "input-as-code": [
    ["export const sum = (text) => eval(text);", 1],
    ['export const sum = (text) => new Function("x", text);', 1],
    ['const name = new URLSearchParams(location.search).get("name");\ndocument.querySelector("h1").innerHTML = `Hello ${name}`;', 2],
    ["export function Hello({ request }) {\n  const { name } = request.query;\n  return <p dangerouslySetInnerHTML={{ __html: name }} />;\n}", 3],
    ["export function hello(req, res) {\n  res.end(`<h1>Hello ${req.query.name}</h1>`);\n}", 2],
    ["export function hello(req, res) {\n  const page = `<h1>${req.params.name}</h1>`;\n  res.status(200).send(page);\n}", 3],
    ['export const hello = (c) => c.html(`<h1>${c.req.query("name")}</h1>`);', 1],
  ],
  "path-from-input": [
    [`${PATH}export const file = (c) => readFileSync(join("files", c.req.param("name")));`, 3],
    [`${PATH}export const file = (req) => readFileSync(join("files", req.params.name));`, 3],
    [`${PATH}export function file(req, res) {\n  const url = new URL(req.url, "http://localhost");\n  const name = decodeURIComponent(url.pathname);\n  createReadStream("files" + name).pipe(res);\n}`, 6],
    [`${PATH}export async function file(req) {\n  const { name } = await req.json();\n  return resolve("files", name);\n}`, 5],
    ['export const file = (req, res) => res.sendFile(req.query.path);', 1],
  ],
  "redirect-to-input": [
    ["export const back = (req, res) => res.redirect(req.query.next);", 1],
    ['export const back = (req, res) => res.redirect(302, req.query.next ?? "/");', 1],
    ["export const back = (req, res) => res.redirect(`/${req.query.next}`);", 1],
    ["export function back(req, res) {\n  res.writeHead(302, { Location: req.query.next });\n  res.end();\n}", 2],
    ['export const back = (req, res) => res.setHeader("location", req.query.next);', 1],
    ["export function back(req, res) {\n  res.writeHead(302, { location: req.query.next });\n  res.end();\n}", 2],
    ["export const back = (req) => new Response(null, { status: 302, headers: { location: req.query.next } });", 1],
    ['export const back = (req, res) => res.set("Location", req.query.next);', 1],
    ['export const back = (req, res) => res.status(302).set("location", req.query.next).end();', 1],
    ['export const back = (req) => {\n  const headers = new Headers();\n  headers.set("location", req.query.next);\n};', 3],
    ['const next = new URLSearchParams(location.search).get("next");\nwindow.location.href = next;', 2],
    ['const next = new URLSearchParams(location.search).get("next");\nwindow.open(next);', 2],
    ['export const back = (c) => c.redirect(c.req.query("next"));', 1],
  ],
  "weak-random": [
    ["export const token = Math.random().toString(36).slice(2);", 1],
    ["export function makeSessionId() {\n  return Math.random().toString(36);\n}", 2],
    ["export const user = (name) => ({ name, apiKey: `k${Math.random()}` });", 1],
    ['const letters = "abc";\nlet resetCode = "";\nfor (let i = 0; i < 6; i += 1) resetCode += letters[Math.floor(Math.random() * letters.length)];', 3],
  ],
};

const FINE = {
  "command-from-text": [
    `${SHELL}export const log = (branch) => execFile("git", ["log", branch]);`,
    `${SHELL}const FOLDER = "/srv";\nexport const list = () => execSync(\`ls \${FOLDER} \${__dirname}\`);`,
    `${SHELL}export const list = () => execSync("git log " + "--oneline");`,
    "export const number = (text) => /(\\d+)/.exec(`a ${text}`);",
    "export const make = (db, name) => db.exec(`my words ${name}`);",
    `${SHELL}export const words = (branch) => "execSync(\`git log \${branch}\`)";`,
    `${SHELL}export const log = (branch) => spawn("sh", ["-c", "git log $1", "sh", branch]);`,
    `${SHELL}export const log = (req) => execFile("git", ["log", req.query.branch]);`,
    `${SHELL}const TOOLS = { a: "ls" };\nexport const run = (req) => spawn(TOOLS[req.query.tool]);`,
    `${SHELL}export const run = (req) => execFile("git", ["log"], { cwd: req.app.locals.repo });`,
  ],
  "query-from-text": [
    "export const card = (req, db) => db.get(req.params.id);",
    "export const card = (req, cache) => cache.get(req.params.id);",
    "export const word = (req) => /^\\d+$/.exec(req.query.id);",
    "export const word = (req, pattern) => pattern.exec(req.query.id);",
    "export const find = (req, client) => client.query({ query: LIST, variables: req.body });",
    'export const card = (req, db) => db.query("SELECT * FROM cards WHERE id = ?", [req.params.id]);',
    'const QUERIES = { all: "SELECT * FROM cards" };\nexport const rows = (req, db) => db.query(QUERIES[req.params.name]);',
    "export const go = (req, router) => router.query(req.query.page);",
    "export const go = (req) => getRouter().query(req.query.page);",
    'export const card = (db, id) => db.prepare("SELECT * FROM cards WHERE id = ?").get(id);',
    "export const card = (sql, id) => sql`SELECT * FROM cards WHERE id = ${id}`;",
    'export const cards = (db, ids) => db.prepare(`SELECT * FROM cards WHERE id IN (${ids.map(() => "?").join(", ")})`).all(...ids);',
    'export function cards(db, due) {\n  const wanted = ["deck = ?"];\n  if (due) wanted.push("due < ?");\n  return db.prepare(`SELECT * FROM cards WHERE ${wanted.join(" AND ")}`);\n}',
    'export const cards = (db, newest) => db.prepare(`SELECT * FROM cards ORDER BY id ${newest ? "DESC" : "ASC"}`);',
    "export const add = (db, column) => db.exec(`ALTER TABLE cards ADD COLUMN ${column}`);",
    "export const page = (db, n) => db.prepare(`SELECT * FROM cards LIMIT ${Number(n)}`);",
  ],
  "input-as-code": [
    'export const sum = (text) => JSON.parse(text);',
    "export const sum = (page) => page.eval(readPage());",
    'const name = new URLSearchParams(location.search).get("name");\ndocument.querySelector("h1").textContent = name;',
    'const name = new URLSearchParams(location.search).get("name");\ndocument.querySelector("h1").innerHTML = `Hello ${escapeHtml(name)}`;',
    "export const draw = (card) => { card.element.innerHTML = `<b>${card.title}</b>`; };",
    "export const hello = (req, res) => res.end(JSON.stringify({ name: req.query.name }));",
    "export const hello = (req, res) => res.end(`<p>${Number(req.query.page)}</p>`);",
    'const WORDS = { en: "Hello" };\nexport const hello = (req, res) => res.end(`<p>${WORDS[req.query.language]}</p>`);',
  ],
  "path-from-input": [
    `${PATH}export const file = (req) => readFileSync(join("files", basename(req.params.name)));`,
    `${PATH}const ROOT = "files";\nexport function file(req) {\n  const path = resolve(ROOT, req.params.name);\n  if (!path.startsWith(ROOT)) return undefined;\n  return readFileSync(path);\n}`,
    `${PATH}const ROOT = "files";\nexport function file(req) {\n  const path = resolve(ROOT, req.params.name);\n  if (relative(ROOT, path).startsWith("..")) return undefined;\n  return readFileSync(path);\n}`,
    `${PATH}export const card = (req) => readFileSync(join("cards", \`\${Number(req.params.id)}.json\`));`,
    `${PATH}const PAGES = { home: "home.html" };\nexport const page = (req) => readFileSync(PAGES[req.params.page]);`,
    `${PATH}export const page = (req) => readFileSync(join("public", new URL(req.url, "http://localhost").pathname));`,
    "export const wait = (req) => new Promise((resolve) => resolve(req.body.name));",
    `${PATH}export const page = (req) => readFileSync(req.url === "/" ? "index.html" : "missing.html");`,
    `${PATH}export const read = (name) => readFileSync(join("files", name));`,
  ],
  "redirect-to-input": [
    'export const back = (req, res) => res.redirect("/cards");',
    "export const back = (req, res) => res.redirect(`/cards?from=${req.query.from}`);",
    "export const back = (req, res) => res.redirect(`/login?next=${encodeURIComponent(req.url)}`);",
    "export const back = (req, res) => res.redirect(`https://app.example.org/${req.query.page}`);",
    'const PAGES = { home: "/" };\nexport const back = (req, res) => res.redirect(PAGES[req.query.page]);',
    "window.location.href = `${location.pathname}?day=${new URLSearchParams(location.search).get(\"day\")}`;",
    'export const event = (req) => save({ "location": req.body.location });',
    "export const event = (req) => save({ location: req.body.location });",
    'export function search(req, url) {\n  url.searchParams.set("location", req.query.location);\n}',
    'export const form = (req, data) => data.append("location", req.body.location);',
    "export const keep = (req, map, location) => map.set(location, req.body.name);",
    "location.hash = location.hash.slice(1);",
  ],
  "weak-random": [
    "export const delay = () => Math.random() * 1000;",
    "export const color = Math.random() > 0.5;",
    "export const maxTokens = Math.floor(Math.random() * 1000);",
    "export const author = Math.random();",
    "export function pick(token, list) {\n  return list[Math.floor(Math.random() * list.length)];\n}",
    "export function shuffle(list) {\n  if (Math.random() > 0.5) list.token = 1;\n  return list;\n}",
  ],
};

const check = (head, base, path = "src/app.jsx") => codeCheck([{ path, head, base }]);

test("every rule finds its unsafe examples, at their line", async () => {
  for (const [rule, examples] of Object.entries(FOUND)) {
    for (const [source, line] of examples) {
      const found = (await check(source)).filter((one) => one.rule === `unsafe/${rule}`);
      assert.deepEqual(found.map((one) => [one.path, one.line]), [["src/app.jsx", line]], `${rule}:\n${source}`);
    }
  }
});

test("no rule finds anything in code that is fine", async () => {
  for (const [rule, examples] of Object.entries(FINE)) {
    for (const source of examples) assert.deepEqual(await check(source), [], `${rule}:\n${source}`);
  }
});

test("a mistake in a comment, in a text or in a file that is not JavaScript is left alone", async () => {
  assert.deepEqual(await check('// eval(text)\n/* eval(text) */\nexport const words = ["eval(text)", \'eval(text)\', `eval(text)`];\nexport const pattern = /eval(text)/;\n'), []);
  assert.deepEqual(await check("eval(text)", undefined, "notes.md"), []);
});

test("only what the change brings is reported: old code stays quiet when it moves, and a second copy of it does not", async () => {
  const old = "export const sum = (text) => eval(text);\n";
  assert.deepEqual(await check(`export const one = 1;\n\n${old}`, old), []);
  const twice = await check(`${old}${old}`, old);
  assert.deepEqual(twice.map((one) => one.line), [2]);
});

test("a finding names the right line whatever the line endings are", async () => {
  for (const end of ["\n", "\r\n", "\r"]) {
    const found = await check(`export const one = 1;${end}export const sum = (text) => eval(text);${end}`);
    assert.deepEqual(found.map((one) => one.line), [2], JSON.stringify(end));
  }
});

test("a large file is read in seconds, not minutes", async () => {
  const source = Array.from({ length: 20_000 }, (_, at) => `const value${at} = given${at} + 1;`).join("\n");
  const started = Date.now();
  assert.deepEqual(await check(source), []);
  assert.ok(Date.now() - started < 20_000, `${Date.now() - started} ms`);
});

test("an old line becomes a finding when the change lets input reach it", async () => {
  const page = (from) => `import { readFileSync } from "node:fs";\nexport function page(req) {\n  const name = ${from};\n  return readFileSync(name);\n}\n`;
  const found = await check(page("req.query.name"), page('"index.html"'));
  assert.deepEqual(found.map((one) => [one.rule, one.line]), [["unsafe/path-from-input", 4]]);
});
