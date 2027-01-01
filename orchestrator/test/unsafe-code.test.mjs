import assert from "node:assert/strict";
import { test } from "node:test";
import { codeCheck } from "../lib/unsafe.mjs";
import { LONG_FILES } from "./long-files.mjs";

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

test("a file with a very long text or comment is read quickly", async () => {
  for (const [name, build] of Object.entries(LONG_FILES)) {
    for (const size of [50_000, 200_000]) {
      const source = build(size);
      const started = Date.now();
      const found = await check(source);
      assert.ok(Date.now() - started < 5000, `${name}, ${size}: ${Date.now() - started} ms`);
      assert.deepEqual(found.map((one) => one.rule), ["unsafe/weak-random"], name);
    }
  }
});

test("a value with elements in it is read past their closing tags", async () => {
  const pages = [
    "const next = flag ? <b>a</b> : req.query.next;",
    "const next = (flag && <br />) || <><i>a</i></> && req.query.next;",
    "const next = flag ? <ul><li>a<br/></li></ul> : req.query.next;",
  ];
  for (const line of pages) {
    const found = await check(`export function go(req, res, flag) {\n  ${line}\n  res.redirect(next);\n}`);
    assert.deepEqual(found.map((one) => one.rule), ["unsafe/redirect-to-input"], line);
  }
});

test("one large value used in very many places, and very many findings in one expression, are read quickly", async () => {
  const many = (count, line, between = "\n") => Array.from({ length: count }, () => line).join(between);
  const files = [
    `export function go(db, b) {\n  const sql = ${many(4000, '"select a" + b', " +\n")};\n${many(8000, "  db.query(sql);")}\n}`,
    `export function go(res) {\n  const page = \`${many(10_000, "<p>hello</p>", "")}\`;\n${many(10_000, "  res.send(page);")}\n}`,
    `export const all = ${many(12_000, "eval(a)", " + ")};`,
  ];
  for (const source of files) {
    const started = Date.now();
    await check(source);
    assert.ok(Date.now() - started < 1500, `${Date.now() - started} ms`);
  }
});

const expressArrow = (body) => `export const a = (req, res, pool, db) => ${body};`;
const generator = (take, give) => `export function generateToken() {\n  ${take}\n  return ${give};\n}`;
const ONE = "LETTERS[Math.floor(Math.random() * 26)]";

test("page text without a tag, a question in a query object and a token collected in a loop are found", async () => {
  const cases = [
    ["input-as-code", expressArrow('res.send("Hello " + req.query.name)')],
    ["input-as-code", expressArrow("res.send(`Hello ${req.query.name}`)")],
    ["input-as-code", expressArrow("res.send(req.query.name)")],
    ["input-as-code", expressArrow('res.status(404).send("No " + req.params.id)')],
    ["query-from-text", expressArrow('pool.query({ text: "SELECT * FROM cards WHERE id = " + req.query.id })')],
    ["query-from-text", expressArrow("db.query({ sql: `SELECT * FROM cards WHERE id = ${req.query.id}`, timeout: 5 })")],
    ["query-from-text", 'export function a(req, pool) {\n  const text = "SELECT * FROM cards WHERE id = " + req.query.id;\n  return pool.query({ text });\n}'],
    ["weak-random", generator(`let out = "";\n  for (let i = 0; i < 20; i += 1) out += ${ONE};`, "out")],
    ["weak-random", generator(`let out = "";\n  for (let i = 0; i < 20; i++) {\n    out = out + ${ONE};\n  }`, "out")],
    ["weak-random", generator(`const out = [];\n  for (let i = 0; i < 20; i += 1) out.push(${ONE});`, 'out.join("")')],
  ];
  for (const [rule, source] of cases) assert.deepEqual((await check(source)).map((one) => one.rule), [`unsafe/${rule}`], source);
});

test("plain text, data sent back, given values and a number that is not returned are left alone", async () => {
  const cases = [
    expressArrow('res.type("text/plain").send("Hello " + req.query.name)'),
    'export function a(req, res) {\n  res.setHeader("Content-Type", "text/plain");\n  res.send("Hello " + req.query.name);\n}',
    expressArrow('res.send("Total " + Number(req.query.n))'),
    expressArrow("res.send(req.body)"),
    expressArrow("res.send({ name: req.query.name })"),
    'export const a = (req, reply) => reply.send("Hello " + req.query.name);',
    expressArrow('pool.query({ text: "SELECT * FROM cards WHERE id = $1", values: [req.query.id] })'),
    "export async function refreshToken(api) {\n  let wait = 0;\n  wait = Math.random() * 100;\n  await sleep(wait);\n  return api.token();\n}",
    'export function makeNoise() {\n  let out = "";\n  out += Math.random();\n  return out;\n}',
  ];
  for (const source of cases) assert.deepEqual(await check(source), [], source);
});

test("very many pages sent and numbers collected in one function are read quickly", async () => {
  const many = (line) => Array.from({ length: 6000 }, () => line).join("\n");
  const started = Date.now();
  await check(`export function a(req, res) {\n${many('  res.send("Hello " + req.query.name);')}\n}`);
  await check(`export function generateToken() {\n  let out = "";\n${many("  out += Math.random();")}\n  return out;\n}`);
  assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`);
});

test("input is still followed along a chain that has a long function in it", async () => {
  const filler = Array.from({ length: 60 }, (_, at) => `    const part${at} = ${at};`).join("\n");
  const found = await check(`export function go(req, res) {\n  req.body.items.filter((x) => {\n${filler}\n    return true;\n  }).forEach((name) => res.redirect(name));\n}`);
  assert.deepEqual(found.map((one) => one.rule), ["unsafe/redirect-to-input"]);
});

test("a file in which very many lines pass values on is read quickly", async () => {
  const many = (line) => Array.from({ length: 3500 }, (_, at) => line(at)).join("\n");
  const passed = `export function move(req, res) {\n${many((at) => `  const v${at} = req.body.f${at}\n  let w${at}\n  w${at} = v${at}\n  res.redirect(w${at})`)}\n}`;
  const looped = `export function send(req, res) {\n  const out = []\n${many((at) => `  out.push(req.body.a${at})\n  for (const one of out) res.redirect(one)`)}\n}`;
  let started = Date.now();
  assert.equal((await check(passed)).length, 3500);
  assert.ok(Date.now() - started < 20_000, `${Date.now() - started} ms`);
  started = Date.now();
  await check(looped);
  assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`);
});

test("a variable built from itself is judged by what is added to it, and quickly", async () => {
  const built = (line, count) => `export function rows(db, flag, id) {\n  let sql = "SELECT * FROM cards WHERE 1 = 1";\n${`  ${line}\n`.repeat(count)}  return db.prepare(sql).all();\n}`;
  const started = Date.now();
  for (const line of ['sql = sql + " AND a = 1";', 'sql = flag ? sql : "SELECT 1";', 'sql = flag ? sql + " AND a = 1" : sql;']) {
    assert.deepEqual(await check(built(line, 60)), [], line);
  }
  assert.deepEqual((await check(built('sql = sql + " AND id = " + id;', 60))).map((one) => one.rule), ["unsafe/query-from-text"]);
  assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`);
});

test("findings are still made among thousands of attributes and at the end of a long chain, and quickly", async () => {
  const rows = Array.from({ length: 2000 }, (_, at) => `    <path d="M${at} 1" data-n='${at}' onClick={() => go(${at})} />`).join("\n");
  const drawing = `const name = new URLSearchParams(location.search).get("n");\nexport const Drawing = () => (\n  <svg viewBox="0 0 1 1">\n${rows}\n    <g dangerouslySetInnerHTML={{ __html: name }} />\n  </svg>\n);\n`;
  const chain = `export const go = (req, res) => res.end("<p>" + req.body.list${".map((item) => item)".repeat(2000)}.join() + "</p>");`;
  const started = Date.now();
  assert.deepEqual((await check(drawing)).map((one) => one.rule), ["unsafe/input-as-code"]);
  assert.deepEqual((await check(chain)).map((one) => one.rule), ["unsafe/input-as-code"]);
  assert.deepEqual(await check(`export const go = (names) => {\n${"  readFile(names[0], done);\n".repeat(4000)}};`), []);
  assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`);
});

test("input in a template over many lines is still followed", async () => {
  const entries = Array.from({ length: 12 }, (_, at) => `    <li class="entry">Line number ${at} of the card</li>`).join("\n");
  const page = `\`\n  <ul>\n${entries}\n    <li>\${name}</li>\n  </ul>\n\``;
  const from = 'const name = new URLSearchParams(location.search).get("name");\n';
  for (const source of [`${from}element.innerHTML = ${page};`, `${from}const page = ${page};\nelement.innerHTML = page;`]) {
    assert.deepEqual((await check(source)).map((one) => one.rule), ["unsafe/input-as-code"], source);
  }
});

const WAYS_TO_ALLOW = {
  "a set": (value) => `if (!PAGES.has(${value})) return res.redirect("/");`,
  "a list": (value) => `if (!["/a", "/b"].includes(${value})) return res.redirect("/");`,
  "an anchored pattern": (value) => `if (!/^\\/[a-z-]*$/.test(${value})) return res.redirect("/");`,
  "a named pattern": (value) => `if (!PAGE.test(${value})) return res.redirect("/");`,
  "a prefix of its own": (value) => `if (!${value}.startsWith(APP_ADDRESS)) return res.redirect("/");`,
  "one slash and not two": (value) => `if (!${value}.startsWith("/") || ${value}.startsWith("//")) return res.redirect("/");`,
  "one slash and not two, as a pattern": (value) => `if (!/^\\/(?!\\/)/.test(${value})) return res.redirect("/");`,
};
const SENDS = {
  redirect: (value) => `res.redirect(${value});`,
  "redirect with a status": (value) => `res.redirect(302, ${value});`,
  "a template": (value) => `res.redirect(\`\${${value}}?from=app\`);`,
  "the Location header": (value) => `res.writeHead(302, { Location: ${value} });`,
  "setHeader": (value) => `res.setHeader("location", ${value});`,
  "the browser's address": (value) => `window.location.href = ${value};`,
};
const route = (...lines) => `export function go(req, res) {\n  ${lines.join("\n  ")}\n}`;
const redirects = async (source) => (await check(source)).filter((one) => one.rule === "unsafe/redirect-to-input").length;

test("a redirect that the code has checked first is not reported, by name or straight from the request", async () => {
  for (const [way, allow] of Object.entries(WAYS_TO_ALLOW)) {
    for (const [send, line] of Object.entries(SENDS)) {
      for (const source of [route("const next = req.query.next;", allow("next"), line("next")), route(allow("req.query.next"), line("req.query.next"))]) {
        assert.equal(await redirects(source), 0, `${way}, ${send}:\n${source}`);
      }
    }
  }
});

test("a redirect is allowed by a choice between the checked address and a fixed one", async () => {
  const one = (value) => `${value}.startsWith("/") && !${value}.startsWith("//") ? ${value} : "/"`;
  for (const source of [
    route("const next = req.query.next;", `res.redirect(${one("next")});`),
    route("const next = req.query.next;", `const target = ${one("next")};`, "res.redirect(target);"),
    route(`res.redirect(${one("req.query.next")});`),
    `export const go = (req, res) => res.redirect(PAGES.has(req.query.next) ? req.query.next : "/");`,
    route("const { next } = req.query;", 'res.redirect(PAGES.includes(next) ? next : "/");'),
    route('const next = req.query.next ?? "/";', 'if (!PAGES.has(next)) return res.redirect("/");', "const target = next;", "res.redirect(target);"),
    route('if (!PAGES.has(req.query.next)) return res.redirect("/");', "req.session.save(() => {", "  res.redirect(req.query.next);", "});"),
    'app.post("/in", async (req: Request, res: Response): Promise<void> => {\n  if (!PAGES.has(req.body.next)) return;\n  if (req.body.next) {\n    save(function () {\n      res.redirect(req.body.next);\n    });\n  }\n});',
  ]) {
    assert.equal(await redirects(source), 0, source);
  }
});

test("a check that does not guard the address does not allow the redirect", async () => {
  const next = "const next = req.query.next;";
  for (const source of [
    route(next, "res.redirect(next);"),
    route(next, 'if (!next.startsWith("/")) return;', "res.redirect(next);"),
    route(next, 'if (next.startsWith("//")) return;', "res.redirect(next);"),
    route(next, 'if (next.includes("..")) return;', "res.redirect(next);"),
    route(next, "if (!PAGES.has(req.query.other)) return;", "res.redirect(next);"),
    route(next, "if (!/[a-z]/.test(next)) return;", "res.redirect(next);"),
    route(next, "res.redirect(next);", "PAGES.has(next);"),
    route(next, 'res.redirect(PAGES.has(next) ? "/" : req.query.other);'),
    `export function first(req) {\n  return PAGES.has(req.query.next);\n}\nexport function go(req, res) {\n  res.redirect(req.query.next);\n}`,
    'export function routes(app) {\n  app.get("/a", (req, res) => {\n    if (PAGES.has(req.query.next)) res.end();\n  });\n  app.get("/b", (req, res) => {\n    res.redirect(req.query.next);\n  });\n}',
  ]) {
    assert.equal(await redirects(source), 1, source);
  }
});

test("one slash and not two keeps a redirect inside the app but not a file inside its folder", async () => {
  const source = `${PATH}export function file(req) {\n  const name = req.query.name;\n  if (!name.startsWith("/") || name.startsWith("//")) return;\n  return readFileSync(name);\n}`;
  assert.deepEqual((await check(source)).map((one) => one.rule), ["unsafe/path-from-input"]);
});

const OTHER_SPELLINGS = [
  'const q = new URLSearchParams(window.location.search).get("q");\nelement.innerHTML = q;',
  "element.innerHTML = window.location.hash;",
  "element.innerHTML = document.location.hash;",
  "element.innerHTML = self.location.search;",
  "document.write(window.location.hash);",
  'const next = new URL(window.location.href).searchParams.get("next");\nwindow.location.href = next;',
  "class Page { go(res) { res.redirect(this.req.query.next); } }",
  'export async function load(event) {\n  const data = await event.request.formData();\n  element.innerHTML = data.get("a");\n}',
  'export const load = (event) => Response.redirect(event.url.searchParams.get("next"));',
  'export const GET = (request) => Response.redirect(request.nextUrl.searchParams.get("next"));',
  route("const { query } = req;", "res.redirect(query.next);"),
  route("const { body: sent } = req;", "eval(sent.code);"),
  "const { hash } = window.location;\nelement.innerHTML = hash;",
  "element.innerHTML = window?.location?.hash;",
  'const params = new URL(window.location).searchParams;\nelement.innerHTML = params.get("q");',
  'const url = new URL(location);\nwindow.location.href = url.searchParams.get("next");',
];

test("input is seen however the request or the browser's address is written", async () => {
  for (const source of OTHER_SPELLINGS) assert.equal((await check(source)).length, 1, source);
  for (const source of ['element.innerHTML = tab === window.location.hash ? "on" : "off";', "const { pathname } = window.location;\nelement.innerHTML = pathname;", "element.innerHTML = cache.location.name;"]) {
    assert.deepEqual(await check(source), [], source);
  }
});

const NEXT = "const next = req.query.next;";
const LEAVE = 'return res.redirect("/")';
const SORTS = 'const SORTS = ["name", "due"];\n';
const FIELDS = 'const FIELDS = ["name", "deck"];\n';
const update = (...lines) => FIELDS + route(...lines, 'db.prepare(`UPDATE cards SET ${set.join(", ")} WHERE id = ?`).run(req.params.id);');
const named = (...lines) => `${PATH}export function file(req) {\n  ${lines.join("\n  ")}\n  return readFileSync(join("files", name));\n}`;

test("correct code that checks its input first does not stop a ticket", async () => {
  for (const source of [
    route(NEXT, "const url = new URL(next, APP);", `if (url.origin !== APP) ${LEAVE};`, "res.redirect(next);"),
    route("const url = new URL(req.query.next, APP);", `if (url.origin !== APP) ${LEAVE};`, "res.redirect(url.href);"),
    route("const url = new URL(req.query.next);", "if (!HOSTS.has(url.hostname)) return;", "res.redirect(url.toString());"),
    route("const url = new URL(req.query.next);", 'if (!url.hostname.endsWith(".example.org")) return;', "res.redirect(url.toString());"),
    route("const sort = req.query.sort;", 'if (sort === "name" || sort === "due") return db.prepare(`SELECT * FROM cards ORDER BY ${sort}`).all();'),
    route(NEXT, 'if (next === "/a") res.redirect(302, next);'),
    route(NEXT, `if (next !== "/a" && next !== "/b") ${LEAVE};`, "res.redirect(next);"),
    route(NEXT, 'if (next !== "/a") {\n    res.status(400);\n    return res.end();\n  }', "res.redirect(next);"),
    route(NEXT, 'if (next === "/a" || next === "/b") return res.redirect(next);', 'res.redirect("/");'),
    route(NEXT, 'res.redirect(next === "/a" ? next : "/");'),
    route(NEXT, `if (!isLocalPath(next)) ${LEAVE};`, "res.redirect(next);"),
    route(NEXT, "res.redirect(isSafeRedirect(next) ? next : HOME);"),
    route("let next = req.query.next;", "next = localPath(next);", "res.redirect(next);"),
    route("const n = Number(req.query.n);", "db.prepare(`SELECT * FROM cards LIMIT ${Math.min(n, 10)}`).all();"),
    update("const set = FIELDS.filter((field) => field in req.body).map((field) => `${field} = ?`);"),
    update("const keys = Object.keys(req.body).filter((key) => FIELDS.includes(key));", "const set = keys.map((key) => `${key} = ?`);"),
    update("const set = [];", "for (const field of FIELDS) if (field in req.body) set.push(`${field} = ?`);"),
    SORTS + route("const sort = req.query.sort;", "if (!SORTS.includes(sort)) return;", "db.prepare(`SELECT * FROM cards ORDER BY ${sort}`).all();"),
    named("const name = req.query.name;", 'if (name !== "a.txt" && name !== "b.txt") return;'),
    named("const name = req.query.name;", "if (!isSafeName(name)) return;"),
    named("let name = req.query.name;", "name = safeName(name);"),
    `${PATH}export function page(req) {\n  if (!PAGES.has(req.query.page)) return;\n  return readFileSync(join("files", req.query.page));\n}`,
  ]) {
    assert.deepEqual(await check(source), [], source);
  }
});

test("the page's own address never leads away, whole or rebuilt, and what is read out of it still does", async () => {
  for (const source of [
    "const back = options.back ?? window.location.href;\nconst url = data.url ?? back;\nwindow.location.href = url;",
    "const here = window.location.href;\nwindow.location.replace(here);",
    'window.location.assign(window.location.href.split("#")[0]);',
    'const url = new URL(window.location.href);\nurl.searchParams.set("tab", "a");\nwindow.location.href = url.toString();',
    "const url = new URL(location.href);\nwindow.location.assign(url.href);",
    "const { back = window.location.href } = options ?? {};\nwindow.location.href = data.url ?? back;",
    "var given, back;\ngiven = options.back, back = given === void 0 ? window.location.href : given;\nwindow.location.href = back;",
    "var picked, back, url;\npicked = options.back, back = picked === void 0 ? window.location.href : picked;\nurl = data.url !== void 0 ? data.url : back;\nwindow.location.href = url;",
  ]) {
    assert.equal(await redirects(source), 0, source);
  }
  for (const source of [
    'const url = new URL(window.location.href);\nconst next = url.searchParams.get("next");\nwindow.location.href = next;',
    'const next = options.back ?? new URL(location.href).searchParams.get("next");\nwindow.location.href = next;',
    "const next = window.location.hash.slice(1);\nwindow.location.href = next;",
    route("const { next = window.location.href } = req.query;", "res.redirect(next);"),
    "var next;\nnext = window.location.href;\nif (jump) next = window.location.hash.slice(1);\nwindow.location.href = next;",
  ]) {
    assert.equal(await redirects(source), 1, source);
  }
});

test("what only looks like a check still leaves the finding", async () => {
  for (const source of [
    route(NEXT, 'if (next === "/login") log(); ', "res.redirect(next);"),
    route("let next = req.query.next;", 'if (next === "/login") next = "/";', "res.redirect(next);"),
    route(NEXT, 'if (next !== "/a") log(next);', "res.redirect(next);"),
    route(NEXT, 'if (next === "/login") track(next);', "res.redirect(next);"),
    route(NEXT, 'const label = next === "" ? "none" : next;', "res.redirect(next);"),
    route("let next = req.query.next;", "next = encodeURI(next);", "res.redirect(next);"),
    route("const columns = FIELDS.map((field) => `${field} = '${req.body[field]}'`);", 'db.prepare(`UPDATE cards SET ${columns.join(", ")}`).run();'),
    route(NEXT, `if (!isString(next)) ${LEAVE};`, "res.redirect(next);"),
    route("let next = req.query.next;", "next = decodeURIComponent(next);", "res.redirect(next);"),
    route("let next = req.query.next;", "next = next.trim();", "res.redirect(next);"),
    route(NEXT, "const url = new URL(next, APP);", "log(url.origin);", "res.redirect(next);"),
    route("const { by, sort } = req.query;", "if (!SORTS.includes(by)) return;", "db.prepare(`SELECT * FROM cards ORDER BY ${sort}`).all();"),
    route("const columns = Object.keys(req.body).map((key) => `${key} = ?`);", 'db.prepare(`UPDATE cards SET ${columns.join(", ")}`).run();'),
    route("const columns = Object.keys(req.body).filter((key) => req.body.show.includes(key));", "db.prepare(`SELECT ${columns} FROM cards`).all();"),
    named("const name = req.query.name;", "if (!exists(name)) return;"),
  ]) {
    assert.equal((await check(source)).length, 1, source);
  }
});

const handler = (...lines) => `export function GET(request) {\n  ${lines.join("\n  ")}\n}`;
const OWN = "const url = new URL(request.url);";

test("a redirect to a fixed page of the app itself is not reported, however the app's address is read", async () => {
  for (const source of [
    'export const GET = (request) => Response.redirect(new URL("/login", request.url));',
    'export const middleware = (req) => NextResponse.redirect(new URL("/home", req.url));',
    'export const GET = (request) => Response.redirect(new URL("login", request.url));',
    handler('const login = new URL("/login", request.url);', "return Response.redirect(login);"),
    'export const GET = (request) => new Response(null, { status: 302, headers: { location: new URL("/login", request.url).toString() } });',
    'export const go = (c) => c.redirect(new URL("/login", c.req.url).toString());',
    'window.location.href = new URL("/login", window.location.href).href;',
    "export const GET = (request) => Response.redirect(new URL(`/cards/${request.params.id}`, request.url));",
    handler("const path = `/cards/${request.params.id}`;", "return Response.redirect(new URL(path, request.url));"),
    handler(OWN, "return Response.redirect(`${url.origin}/cards`);"),
    handler(OWN, 'return Response.redirect(url.origin + "/cards");'),
    handler(OWN, "return Response.redirect(url.origin + url.pathname);"),
    handler("const { origin, search } = new URL(request.url);", "return Response.redirect(`${origin}/cards${search}`);"),
    'export function slash(c) {\n  const url = new URL(c.req.url);\n  url.pathname = url.pathname.substring(0, url.pathname.length - 1);\n  return c.redirect(url.toString(), 301);\n}',
    handler(OWN, 'url.protocol = "https:";', "return Response.redirect(url, 301);"),
    handler('const url = new URL("/login", request.url);', 'url.searchParams.set("next", request.nextUrl.pathname);', "return NextResponse.redirect(url);"),
    handler("const url = request.nextUrl.clone();", 'url.pathname = "/login";', "return NextResponse.redirect(url);"),
    route("const next = req.query.next;", 'if (!next.startsWith("/")) return;', 'res.redirect(window.location.origin + next);'),
    route("const next = req.query.next;", 'if (!next.startsWith("/") || next.startsWith("//")) return;', "res.redirect(new URL(next, APP_ADDRESS));"),
  ]) {
    assert.equal(await redirects(source), 0, source);
  }
});

test("an address that input can send elsewhere is still reported", async () => {
  for (const source of [
    'export const GET = (request) => Response.redirect(new URL(new URL(request.url).searchParams.get("next"), request.url));',
    handler('const next = request.nextUrl.searchParams.get("next");', "return Response.redirect(new URL(next, request.url));"),
    'const next = new URLSearchParams(location.search).get("next");\nwindow.location.href = new URL(next, window.location.href).href;',
    'export const go = (req, res) => res.redirect(new URL("/login", req.query.host));',
    handler(OWN, 'url.host = url.searchParams.get("host");', "return Response.redirect(url);"),
    handler(OWN, 'url.hostname = url.searchParams.get("host");', "return Response.redirect(url.toString());"),
    handler('const url = new URL("/", request.url);', 'url.href = request.nextUrl.searchParams.get("next");', "return Response.redirect(url);"),
    handler('const url = new URL("/", SITE);', 'url.host = request.nextUrl.searchParams.get("host");', "return Response.redirect(url);"),
    handler("const url = request.nextUrl.clone();", 'url.href = url.searchParams.get("next");', "return NextResponse.redirect(url);"),
    handler(OWN, 'return Response.redirect(`/${url.searchParams.get("next")}`);'),
    handler('return Response.redirect(new URL(`//${request.nextUrl.searchParams.get("h")}`, request.url));'),
    handler(OWN, 'return Response.redirect(`${url.origin}${url.searchParams.get("next")}`);'),
    'const next = new URLSearchParams(location.search).get("next");\nwindow.location.href = window.location.origin + next;',
    route('res.redirect(new URL(req.query.next, "https://app.example.org").toString());'),
    route("res.redirect(req.url);"),
  ]) {
    assert.equal(await redirects(source), 1, source);
  }
});

test("other correct code does not stop a ticket", async () => {
  const pages = (line) => route(NEXT, `if (${line}) return res.redirect("/");`, "res.redirect(next);");
  for (const source of [
    route("const id = req.query.id;", "if (!id.match(/^[a-z0-9-]+$/)) return;", "res.redirect(id);"),
    pages("!(next in PAGES)"),
    pages("!PAGES.some((page) => page === next)"),
    pages("!Object.hasOwn(PAGES, next)"),
    route("const values = req.body.rows.map((row, i) => `($${i * 2 + 1}, $${i * 2 + 2})`);", 'db.query(`INSERT INTO cards (a, b) VALUES ${values.join(", ")}`, req.body.rows.flat());'),
    route('["cards", "decks"].forEach((table) => db.exec(`DELETE FROM ${table}`));'),
    'const TABLES = ["cards", "decks"];\n' + route("TABLES.forEach((table) => {", "  db.exec(`DELETE FROM ${table} WHERE old = 1`);", "});"),
    'const sorts = { name: "name", due: "due_at" };\n' + route("db.prepare(`SELECT * FROM cards ORDER BY ${sorts[req.query.sort]}`).all();"),
    `${SHELL}export const list = () => execSync(\`ls \${process.cwd()}/files\`);`,
  ]) {
    assert.deepEqual(await check(source), [], source);
  }
});

test("what only looks like a fixed value still leaves the finding", async () => {
  for (const source of [
    route("req.body.tables.forEach((table) => db.exec(`DELETE FROM ${table}`));"),
    'const sorts = { name: "name" };\n' + route("sorts[req.query.key] = req.query.value;", "db.prepare(`SELECT * FROM cards ORDER BY ${sorts.name}`).all();"),
    route("const sorts = { name: req.query.sort };", "db.prepare(`SELECT * FROM cards ORDER BY ${sorts.name}`).all();"),
    route("const values = req.body.rows.map((row, i) => `('${row.name}', ${i * 2})`);", 'db.query(`INSERT INTO cards VALUES ${values.join(", ")}`);'),
    route("const id = req.query.id;", "if (!id.match(/[a-z]/)) return;", "res.redirect(id);"),
    route(NEXT, "for (const next in PAGES) log(next);", "res.redirect(next);"),
    route(NEXT, "if (!PAGES.some((page) => page !== next)) return;", "res.redirect(next);"),
    `${SHELL}export const list = (req) => execSync(\`ls \${process.cwd()}/\${req.query.folder}\`);`,
  ]) {
    assert.equal((await check(source)).length, 1, source);
  }
});

const RUN = 'import { execSync } from "node:child_process";\n';
const FILE = 'import { readFileSync } from "node:fs";\nimport { join } from "node:path";\n';

test("other ordinary spellings of the same mistakes are found", async () => {
  for (const [rule, source] of [
    ["redirect-to-input", "export function back({ query }, res) {\n  res.redirect(query.next);\n}"],
    ["redirect-to-input", "export const back = ({ query: sent }: Request, res: Response) => res.redirect(sent.next);"],
    ["command-from-text", `${RUN}export const run = ({ body }, res) => execSync(body.command);`],
    ["path-from-input", `${FILE}export const file = ({ params }, res) => res.end(readFileSync(join("files", params.name)));`],
    ["redirect-to-input", 'export async function GET(request) {\n  redirect(request.nextUrl.searchParams.get("next"));\n}'],
    ["redirect-to-input", 'export const action = async ({ request }) => {\n  const form = await request.formData();\n  throw redirect(303, form.get("next"));\n};'],
    ["command-from-text", 'export const run = (req) => require("child_process").exec(req.query.cmd);'],
    ["path-from-input", 'export const file = (req) => require("node:fs").readFileSync(req.query.file);'],
    ["query-from-text", "export const rows = (req, dataSource) => dataSource.query(req.body.sql);"],
    ["query-from-text", "export const rows = (req, queryRunner) => queryRunner.query(req.body.sql);"],
    ["input-as-code", "export const go = (req) => setTimeout(req.query.code, 10);"],
    ["input-as-code", "frame.srcdoc = location.hash;"],
    ["redirect-to-input", 'location = new URLSearchParams(window.location.search).get("next");'],
  ]) {
    assert.deepEqual((await check(source)).map((one) => one.rule), [`unsafe/${rule}`], source);
  }
});

test("their look-alikes are left alone", async () => {
  for (const source of [
    'export const back = ({ query }, res) => res.redirect("/cards");',
    "export const draw = ({ body }, card) => card.show(eval);",
    "export const name = ({ body }, res) => res.json(body.name);",
    'export function GET() {\n  redirect("/login");\n}',
    "export const GET = (request, { params }) => redirect(`/cards/${params.id}`);",
    'export const load = () => {\n  throw redirect({ to: "/login", search: { next: location.href } });\n};',
    "export function redirect(url) {\n  return url;\n}",
    "export const later = (req) => setTimeout(() => log(req.query.name), 10);",
    "export const later = (tick) => setInterval(tick, 10);",
    'export const run = () => require("child_process").execSync("ls");',
    'const { location } = req.body;\nlet seen = location;',
    "let location = req.body.location;\nlocation = location.trim();",
    "export const Page = (props) => <Route\n  location={props.location} />;",
  ]) {
    assert.deepEqual(await check(source), [], source);
  }
});

const VM = 'import vm from "node:vm";\n';

test("input stays input through ordinary text methods, collected bodies and other ordinary calls", async () => {
  for (const [rule, source] of [
    ["path-from-input", `${FILE}export function file(req) {\n  const name = req.url.match(/^\\/files\\/(.+)$/)?.[1];\n  return readFileSync("files/" + name);\n}`],
    ["path-from-input", `${FILE}const ROUTE = /^\\/files\\/([^?]+)/;\nexport function file(req) {\n  const found = ROUTE.exec(req.url);\n  return readFileSync("files/" + found[1]);\n}`],
    ["path-from-input", `${FILE}export function file(req) {\n  const url = new URL(req.url, "http://localhost");\n  const name = decodeURIComponent(url.pathname.match(/^\\/files\\/(.+)$/)?.[1] ?? "");\n  return readFileSync(join("files", name));\n}`],
    ["input-as-code", 'export const hello = (req, res) => res.end("<p>" + req.query.name.replace("+", " ") + "</p>");'],
    ["input-as-code", 'element.innerHTML = location.hash.replace("#", "");'],
    ["input-as-code", "export const list = (req, res) => res.send(`<ul>${req.query.tags.split(\",\").map((tag) => `<li>${tag}</li>`).join(\"\")}</ul>`);"],
    ["redirect-to-input", 'export const back = (req, res) => res.redirect(req.query.next.replace("http:", "https:"));'],
    ["command-from-text", `${RUN}export const ping = (req) => execSync("ping ".concat(req.query.host));`],
    ["query-from-text", 'export const card = (req, db) => db.query("SELECT * FROM cards WHERE id = ".concat(req.params.id));'],
    ["query-from-text", 'export const named = (req, knex) => knex("users").whereRaw("name = " + req.query.name);'],
    ["query-from-text", "export const find = (req, cards) => cards.find({ $where: `this.name == '${req.query.name}'` });"],
    ["path-from-input", 'export const file = (req, res) => res.download("files/" + req.params.name);'],
    ["path-from-input", `${FILE}export const file = (req) => readFileSync(join("uploads", req.file.originalname));`],
    ["redirect-to-input", "export const back = (req, res) => res.location(req.query.next).sendStatus(302);"],
    ["redirect-to-input", 'export const back = (req, res) => res.redirect(req.get("Referer"));'],
    ["input-as-code", `${VM}export const run = (req) => vm.runInNewContext(req.body.code);`],
    ["input-as-code", 'export const hello = (req) => $("#name").html(location.hash);'],
    ["weak-random", 'export const login = (req, res) => res.cookie("session", Math.random().toString(36));'],
    ["weak-random", 'localStorage.setItem("token", String(Math.random()));'],
    ["path-from-input", `${FILE}export function save(req, res) {\n  let body = "";\n  req.on("data", (chunk) => {\n    body += chunk;\n  });\n  req.on("end", () => res.end(readFileSync(join("files", JSON.parse(body).name))));\n}`],
    ["input-as-code", "export function echo(req, res) {\n  const chunks = [];\n  req.on(\"data\", (chunk) => chunks.push(chunk));\n  req.on(\"end\", () => res.end(`<p>${Buffer.concat(chunks).toString()}</p>`));\n}"],
    ["redirect-to-input", "export default function Page({ searchParams }) {\n  redirect(searchParams.next);\n}"],
    ["path-from-input", `${FILE}export function file(req) {\n  const wanted = {};\n  wanted.name = req.query.name;\n  return readFileSync(wanted.name);\n}`],
    ["path-from-input", `${FILE}export const files = (req) => req.body.files.forEach((file) => readFileSync(file));`],
    ["path-from-input", `${FILE}export const files = (req) => req.query.names.split(",").map((name) => readFileSync(join("files", name)));`],
    ["path-from-input", `${FILE}export const file = (req) => req.json().then((body) => readFileSync(body.path));`],
  ]) {
    assert.deepEqual((await check(source)).map((one) => one.rule), [`unsafe/${rule}`], source);
  }
});

test("a method that cuts input down to something harmless is believed", async () => {
  for (const source of [
    `${FILE}export function file(req) {\n  const id = req.url.match(/^\\/cards\\/(\\d+)$/)?.[1];\n  return readFileSync(join("cards", id));\n}`,
    `${FILE}const CARD = /^\\/cards\\/([a-z0-9-]+)$/;\nexport function file(req) {\n  const [, id] = CARD.exec(req.url) ?? [];\n  return readFileSync(join("cards", id));\n}`,
    `${FILE}export const file = (req) => readFileSync(join("files", req.params.name.replace(/[^a-z0-9-]/gi, "")));`,
    'element.innerHTML = location.hash.replace(/\\D/g, "");',
    'export const hello = (req, res) => res.end(`<p>${req.query.name.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`);',
    'export const hello = (req, res) => res.end(`<p>${req.query.ids.split(",").map(Number).join(", ")}</p>`);',
    'export const hello = (req, res) => res.end(`<p>${req.body.items.reduce((sum, item) => sum + item.price, 0)}</p>`);',
    'export const hello = (req, res) => res.end(`<p>${req.body.fields.filter((field) => SHOWN.includes(field)).join()}</p>`);',
    'export const hello = (req, res) => res.end(`<p>${req.query.name.indexOf("a")} ${req.query.name.startsWith("b")}</p>`);',
    'export const back = (req, res) => res.redirect("/search?q=".concat(req.query.q));',
    'window.location.replace(window.location.href.replace("http:", "https:"));',
    'export const card = (req, db) => db.query("SELECT * FROM cards WHERE id = ?".concat(" LIMIT 1"), [req.params.id]);',
    'export const named = (knex) => knex("users").whereRaw("name = ?", ["a"]);',
    'res.cookie("theme", Math.random() > 0.5 ? "dark" : "light");',
    'export const login = (request, options) => request.get(options.url);',
  ]) {
    assert.deepEqual(await check(source), [], source);
  }
});

test("thousands of random numbers on one line are read quickly", async () => {
  const started = Date.now();
  await check(`const list = [${"Math.random(),".repeat(15_000)}];`);
  assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`);
});

test("an old line becomes a finding when the change lets input reach it", async () => {
  const page = (from) => `import { readFileSync } from "node:fs";\nexport function page(req) {\n  const name = ${from};\n  return readFileSync(name);\n}\n`;
  const found = await check(page("req.query.name"), page('"index.html"'));
  assert.deepEqual(found.map((one) => [one.rule, one.line]), [["unsafe/path-from-input", 4]]);
});
