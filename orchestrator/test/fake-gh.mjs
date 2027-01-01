#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.env.FAKE_GH;
const args = process.argv.slice(2);
const repo = process.cwd();

function headSha(branch) {
  for (const ref of [branch, `origin/${branch}`]) {
    try {
      return execFileSync("git", ["rev-parse", ref], { cwd: repo, encoding: "utf8" }).trim();
    } catch {}
  }
  return undefined;
}

function resolvedHeadRefOid(pull) {
  if (pull.state === "MERGED" || pull.state === "CLOSED") return pull.headRefOid;
  if (pull.fromRemote) return execFileSync("git", ["ls-remote", "origin", `refs/heads/${pull.headRefName}`], { cwd: repo, encoding: "utf8" }).split("\t")[0];
  return headSha(pull.headRefName) ?? pull.headRefOid;
}

function checksFor(pull) {
  const file = join(dir, "checks.json");
  if (!existsSync(file)) return pull.statusCheckRollup ?? [];
  const { checks, fixedBy, fixed, once } = JSON.parse(readFileSync(file, "utf8"));
  if (once !== undefined && !existsSync(join(repo, once))) return [{ name: "tests", status: "IN_PROGRESS", conclusion: "" }];
  try {
    execFileSync("git", ["cat-file", "-e", `${resolvedHeadRefOid(pull)}:${fixedBy}`], { cwd: repo, stdio: "ignore" });
    return fixed;
  } catch {
    return checks;
  }
}

function startAgain() {
  const next = join(dir, "checks-next.json");
  if (existsSync(next)) renameSync(next, join(dir, "checks.json"));
}

function log(entry) {
  appendFileSync(join(dir, "calls"), `${JSON.stringify({ at: Date.now(), ...entry })}\n`);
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

function releasesFile() {
  return join(dir, "releases.json");
}

function loadReleases() {
  return existsSync(releasesFile()) ? JSON.parse(readFileSync(releasesFile(), "utf8")) : [];
}

function saveReleases(list) {
  writeFileSync(releasesFile(), JSON.stringify(list));
}

function contentsOverrides() {
  const file = join(dir, "contents.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
}

if (args[0] === "api") {
  const path = args.find((arg) => arg.startsWith("repos/"));
  const field = args[args.indexOf("-F") + 1];
  const body = args.includes("-F") ? readFileSync(field.slice("body=@".length), "utf8") : undefined;
  const method = args.includes("-X") ? args[args.indexOf("-X") + 1] : "GET";
  const jq = args.includes("--jq") ? args[args.indexOf("--jq") + 1] : undefined;
  log({ method, path, body, args });
  if (existsSync(join(dir, "down"))) {
    console.error("HTTP 401: Bad credentials");
    process.exit(1);
  }
  const commentsFile = join(dir, "comments.json");
  const comments = existsSync(commentsFile) ? JSON.parse(readFileSync(commentsFile, "utf8")) : [];
  if (path.includes("/contents/")) {
    const [filePath, ref] = path.split("/contents/")[1].split("?ref=");
    const overrides = contentsOverrides();
    const key = `${ref}:${filePath}`;
    if (key in overrides) {
      if (overrides[key] === null) {
        console.error("HTTP 404: Not Found");
        process.exit(1);
      }
      console.log(overrides[key]);
    } else {
      try {
        console.log(execFileSync("git", ["show", `${ref}:${filePath}`], { cwd: repo, encoding: "utf8" }));
      } catch {
        console.error("HTTP 404: Not Found");
        process.exit(1);
      }
    }
  } else if (path.includes("/pulls?")) console.log(readFileSync(join(dir, "pulls.json"), "utf8"));
  else if (method === "GET") for (const comment of comments) console.log(JSON.stringify([comment.id, comment.body]));
  else if (method === "POST") writeFileSync(commentsFile, JSON.stringify([...comments, { id: comments.length + 1, body }]));
  else writeFileSync(commentsFile, JSON.stringify(comments.map((comment) => (path.endsWith(`/${comment.id}`) ? { ...comment, body } : comment))));
} else {
  log({ method: "gh", path: args.join(" ") });
  if (existsSync(join(dir, "down"))) {
    console.error("HTTP 401: Bad credentials");
    process.exit(1);
  }
  const fails = join(dir, "fails.json");
  const failure = existsSync(fails) ? JSON.parse(readFileSync(fails, "utf8"))[`${args[0]} ${args[1]}`] : undefined;
  if (failure !== undefined) {
    console.error(failure);
    process.exit(1);
  }
  if (args[0] === "repo" && args[1] === "view") {
    console.log(JSON.stringify({ url: "https://github.test/me/app", defaultBranchRef: { name: "main" } }));
  } else if (args[0] === "pr" && args[1] === "list") {
    const head = option("--head");
    const base = option("--base");
    const state = option("--state") ?? "open";
    const list = loadPrs().filter((pull) =>
      (head === undefined || pull.headRefName === head) &&
      (base === undefined || pull.baseRefName === base) &&
      (state === "all" || pull.state === state.toUpperCase()));
    console.log(JSON.stringify(list.map((pull) => ({ mergedAt: null, mergeCommit: null, ...pull, headRefOid: resolvedHeadRefOid(pull) }))));
  } else if (args[0] === "pr" && args[1] === "create") {
    const prs = loadPrs();
    const number = prs.length + 1;
    const pull = {
      number,
      state: "OPEN",
      isDraft: args.includes("--draft"),
      fromRemote: args.includes("--draft"),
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
    savePrs(loadPrs().map((pull) => (pull.number === number ? { ...pull, isDraft: args.includes("--undo") } : pull)));
  } else if (args[0] === "pr" && args[1] === "view") {
    const number = Number(args[2]);
    const pull = loadPrs().find((entry) => entry.number === number);
    if (pull === undefined) {
      console.error(`HTTP 404: could not find pull request #${number}`);
      process.exit(1);
    }
    console.log(JSON.stringify({
      number: pull.number,
      state: pull.state,
      url: pull.url,
      headRefName: pull.headRefName,
      headRefOid: resolvedHeadRefOid(pull),
      baseRefName: pull.baseRefName,
      mergeable: pull.mergeable ?? (existsSync(join(dir, "dirty")) ? "CONFLICTING" : "MERGEABLE"),
      mergeStateStatus: pull.mergeStateStatus ?? (existsSync(join(dir, "dirty")) ? "DIRTY" : "CLEAN"),
      statusCheckRollup: checksFor(pull),
      isDraft: pull.isDraft,
      mergedBy: pull.mergedBy,
      mergedAt: pull.mergedAt,
    }));
  } else if (args[0] === "pr" && args[1] === "merge") {
    const number = Number(args[2]);
    const asked = option("--match-head-commit");
    const pull = loadPrs().find((entry) => entry.number === number);
    if (asked !== undefined && (pull.isDraft || asked !== resolvedHeadRefOid(pull))) {
      console.error("GraphQL: Head branch was modified, or the pull request is a draft");
      process.exit(1);
    }
    const merged = asked === undefined ? {} : { state: "MERGED", headRefOid: asked, mergedWith: asked, mergedAt: new Date().toISOString() };
    savePrs(loadPrs().map((entry) => (entry.number === number ? { ...entry, autoMergeRequested: args.includes("--auto"), ...merged } : entry)));
  } else if (args[0] === "pr" && args[1] === "reopen") {
    const number = Number(args[2]);
    savePrs(loadPrs().map((pull) => (pull.number === number ? { ...pull, state: "OPEN" } : pull)));
    startAgain();
  } else if (args[0] === "run" && args[1] === "list") {
    const file = join(dir, "run-list.json");
    console.log(existsSync(file) ? readFileSync(file, "utf8") : "[]");
  } else if (args[0] === "run" && args[1] === "rerun") {
    startAgain();
  } else if (args[0] === "pr" && args[1] === "close") {
    const number = Number(args[2]);
    savePrs(loadPrs().map((pull) => (pull.number === number ? { ...pull, state: "CLOSED" } : pull)));
  } else if (args[0] === "release" && args[1] === "create") {
    if (existsSync(join(dir, "release-fail"))) {
      console.error("HTTP 422: release already exists");
      process.exit(1);
    }
    const tag = args[2];
    appendFileSync(join(dir, "release-args"), `${JSON.stringify(args)}\n`);
    saveReleases([...loadReleases(), { tagName: tag, targetCommitish: option("--target"), title: option("--title"), notes: option("--notes"), prerelease: args.includes("--prerelease"), latest: args.includes("--latest") }]);
    console.log(`https://github.test/me/app/releases/tag/${tag}`);
  } else if (args[0] === "release" && args[1] === "edit") {
    const latest = args.includes("--latest");
    saveReleases(loadReleases().map((release) => {
      if (release.tagName !== args[2]) return latest ? { ...release, latest: false } : release;
      return { ...release, notes: option("--notes") ?? release.notes, prerelease: args.includes("--prerelease=false") ? false : release.prerelease, latest: latest || release.latest };
    }));
  } else if (args[0] === "run" && args[1] === "view") {
    const runId = args[2];
    const file = join(dir, "runs", `${runId}.log`);
    console.log(existsSync(file) ? readFileSync(file, "utf8") : "");
  }
}
