import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ACCEPTED, codeCheck } from "../lib/unsafe.mjs";

const SHELL = 'import { execFile, spawn } from "node:child_process";\n';
const FILES = 'import { readFileSync } from "node:fs";\nimport { basename, join, relative, resolve } from "node:path";\n';
const route = (...lines) => `export function go(req, res, db) {\n  ${lines.join("\n  ")}\n}`;
const STOP = 'return res.redirect("/")';
const CHECKS = [
  (name) => `if (!LIST.has(${name})) ${STOP};`,
  (name) => `if (!LIST.includes(${name})) ${STOP};`,
  (name) => `if (!/^[a-z-]+$/.test(${name})) ${STOP};`,
  (name) => `if (!${name}.match(/^[a-z-]+$/)) ${STOP};`,
  (name) => `if (!(${name} in TABLE)) ${STOP};`,
  (name) => `if (!Object.hasOwn(TABLE, ${name})) ${STOP};`,
  (name) => `if (!LIST.some((one) => one === ${name})) ${STOP};`,
  (name) => `if (${name} !== "a" && ${name} !== "b") ${STOP};`,
  (name) => `if (!isSafeName(${name})) ${STOP};`,
  (name) => `${name} = cleaned(${name});`,
];
const checkedFirst = (use) => CHECKS.map((checked) => route("let value = req.query.value;", checked("value"), use));

const EXAMPLES = {
  "command-from-text": [
    `${SHELL}export const log = (req) => execFile("git", ["log", req.query.branch]);`,
    `${SHELL}export const log = (req) => spawn("git", ["log", req.query.branch]);`,
  ],
  "query-from-text": [
    route('db.prepare(`SELECT * FROM cards ORDER BY ${req.query.sort.replace(/[^a-z_]/g, "")}`).all();'),
    route('db.prepare("SELECT * FROM cards WHERE id = ?").get(req.params.id);'),
    'const SORTS = { name: "name" };\n' + route("db.prepare(`SELECT * FROM cards ORDER BY ${SORTS[req.query.sort]}`).all();"),
    route("db.prepare(`SELECT * FROM cards LIMIT ${Number(req.query.limit)}`).all();"),
    ...checkedFirst("db.prepare(`SELECT * FROM cards ORDER BY ${value}`).all();"),
  ],
  "input-as-code": [
    'element.innerHTML = location.hash.replace(/</g, "&lt;");',
    'element.innerHTML = location.hash.replace(/[^a-z0-9-]/g, "");',
    "element.textContent = location.hash;",
    "element.innerHTML = `<b>${escapeHtml(location.hash)}</b>`;",
    "export const read = (req) => JSON.parse(req.body.text);",
    'export const greet = (req, res) => res.type("text/plain").send("Hello " + req.query.name);',
  ],
  "path-from-input": [
    `${FILES}export const file = (req) => readFileSync(join("files", req.params.name.replace(/[^a-z0-9-]/g, "")));`,
    `${FILES}export const file = (req) => readFileSync(join("files", basename(req.params.name)));`,
    `${FILES}export function file(req) {\n  const path = resolve(ROOT, req.params.name);\n  if (!path.startsWith(ROOT)) return;\n  return readFileSync(path);\n}`,
    `${FILES}export function file(req) {\n  const path = resolve(ROOT, req.params.name);\n  if (relative(ROOT, path).startsWith("..")) return;\n  return readFileSync(path);\n}`,
    ...checkedFirst('readFileSync(join("files", value));').map((source) => FILES + source),
  ],
  "redirect-to-input": [
    route('res.redirect(req.query.next.replace(/[^a-z0-9-]/g, ""));'),
    route('res.redirect("/cards");'),
    'export const GET = (request) => Response.redirect(new URL("/login", request.url));',
    'export function GET(request) {\n  const url = new URL(request.url);\n  return Response.redirect(`${url.origin}/cards`);\n}',
    route("const next = req.query.next;", `if (!next.startsWith("/") || next.startsWith("//")) ${STOP};`, "res.redirect(next);"),
    route("const url = new URL(req.query.next);", `if (url.origin !== APP) ${STOP};`, "res.redirect(url.href);"),
    ...checkedFirst("res.redirect(value);"),
  ],
  "weak-random": [
    'import { randomBytes, randomUUID } from "node:crypto";\nexport const token = randomUUID() + randomBytes(16).toString("hex");',
    "export const token = crypto.getRandomValues(new Uint8Array(16));",
  ],
};

test("the README lists the accepted forms in the words the builder gets", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  for (const [rule, forms] of Object.entries(ACCEPTED)) assert.ok(readme.includes(`| ${rule} | ${forms} |`), rule);
});

test("every form the builder is told about is accepted", async () => {
  assert.deepEqual(Object.keys(EXAMPLES).sort(), Object.keys(ACCEPTED).sort());
  for (const [rule, sources] of Object.entries(EXAMPLES)) {
    for (const source of sources) assert.deepEqual(await codeCheck([{ path: "src/app.jsx", head: source }]), [], `${rule}:\n${source}`);
  }
});
