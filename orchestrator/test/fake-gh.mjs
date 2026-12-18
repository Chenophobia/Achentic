#!/usr/bin/env node
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.env.FAKE_GH;
const args = process.argv.slice(2);
const path = args.find((arg) => arg.startsWith("repos/"));
const field = args[args.indexOf("-F") + 1];
const body = args.includes("-F") ? readFileSync(field.slice("body=@".length), "utf8") : undefined;
const method = args.includes("-X") ? args[args.indexOf("-X") + 1] : "GET";
appendFileSync(join(dir, "calls"), `${JSON.stringify({ method, path, body })}\n`);
if (existsSync(join(dir, "down"))) {
  console.error("HTTP 401: Bad credentials");
  process.exit(1);
}
const commentsFile = join(dir, "comments.json");
const comments = existsSync(commentsFile) ? JSON.parse(readFileSync(commentsFile, "utf8")) : [];
if (path.includes("/pulls?")) console.log(readFileSync(join(dir, "pulls.json"), "utf8"));
else if (method === "GET") for (const comment of comments) console.log(JSON.stringify([comment.id, comment.body]));
else if (method === "POST") writeFileSync(commentsFile, JSON.stringify([...comments, { id: comments.length + 1, body }]));
else writeFileSync(commentsFile, JSON.stringify(comments.map((comment) => (path.endsWith(`/${comment.id}`) ? { ...comment, body } : comment))));
