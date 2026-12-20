#!/usr/bin/env node
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.env.FAKE_GH;
const args = process.argv.slice(2);

function log(entry) {
  appendFileSync(join(dir, "calls"), `${JSON.stringify(entry)}\n`);
}

function option(name) {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
}

function prsFile() {
  return join(dir, "prs.json");
}

function loadPrs() {
  return existsSync(prsFile()) ? JSON.parse(readFileSync(prsFile(), "utf8")) : [];
}

function savePrs(list) {
  writeFileSync(prsFile(), JSON.stringify(list));
}

if (args[0] === "api") {
  const path = args.find((arg) => arg.startsWith("repos/"));
  const field = args[args.indexOf("-F") + 1];
  const body = args.includes("-F") ? readFileSync(field.slice("body=@".length), "utf8") : undefined;
  const method = args.includes("-X") ? args[args.indexOf("-X") + 1] : "GET";
  log({ method, path, body });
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
} else {
  log({ method: "gh", path: args.join(" ") });
  if (existsSync(join(dir, "down"))) {
    console.error("HTTP 401: Bad credentials");
    process.exit(1);
  }
  if (args[0] === "repo" && args[1] === "view") {
    console.log(JSON.stringify({ url: "https://github.test/me/app" }));
  } else if (args[0] === "pr" && args[1] === "list") {
    const head = option("--head");
    const state = option("--state") ?? "open";
    const list = loadPrs().filter((pull) => pull.headRefName === head && (state === "all" || pull.state === state.toUpperCase()));
    console.log(JSON.stringify(list));
  } else if (args[0] === "pr" && args[1] === "create") {
    const prs = loadPrs();
    const number = prs.length + 1;
    const pull = {
      number,
      state: "OPEN",
      isDraft: args.includes("--draft"),
      headRefName: option("--head"),
      baseRefName: option("--base"),
      title: option("--title"),
      body: option("--body"),
      url: `https://github.test/me/app/pull/${number}`,
    };
    prs.push(pull);
    savePrs(prs);
    console.log(pull.url);
  } else if (args[0] === "pr" && args[1] === "edit") {
    const number = Number(args[2]);
    savePrs(loadPrs().map((pull) => (pull.number === number ? { ...pull, title: option("--title") ?? pull.title, body: option("--body") ?? pull.body } : pull)));
  } else if (args[0] === "pr" && args[1] === "ready") {
    const number = Number(args[2]);
    savePrs(loadPrs().map((pull) => (pull.number === number ? { ...pull, isDraft: false } : pull)));
  }
}
