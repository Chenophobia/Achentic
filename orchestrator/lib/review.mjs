import { execFileSync } from "node:child_process";
import { jsonRows } from "./jsonl.mjs";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checklist, checklistItems, markdown, marker } from "./checklist.mjs";
import { carried } from "./closing.mjs";
import { gh as ghCli } from "./gh.mjs";
import { gitProgram, run, tail } from "./proc.mjs";
import { shareable } from "./shareable.mjs";
import { merging } from "./ship.mjs";
import { judgedRef } from "../../sensors/lib/log.mjs";
import { titleOf, workDir } from "../../sensors/lib/tickets.mjs";

const GH_TIMEOUT_MS = 60_000;

function git(repo, ...args) {
  try {
    return execFileSync(gitProgram(), args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

async function gh(config, ...args) {
  const outcome = await run(config.ghBin ?? "gh", ["api", ...args], { cwd: config.repo, timeoutMs: GH_TIMEOUT_MS });
  if (outcome.code === 0 && !outcome.timedOut) return outcome.stdout;
  throw new Error(`gh api ${args.find((arg) => arg.startsWith("repos/"))} ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}: ${tail(outcome.stderr || outcome.stdout, 3)}`);
}

function runsOf(state, id) {
  const file = join(state.dir, "runs.jsonl");
  if (!existsSync(file)) return [];
  return jsonRows(readFileSync(file, "utf8")).filter((entry) => entry.ticket === id);
}

function bodyFor(config, state, pull, id) {
  const judged = judgedRef(config.repo, pull.head.sha, id);
  const ref = judged === pull.head.sha ? pull.head.ref : git(config.repo, "rev-parse", judged);
  const at = (path) => git(config.repo, "show", `${judged}:${path}`);
  const saved = (name) => at(`${workDir(id)}/${name}`);
  const adrPath = `docs/adr/${id}.md`;
  const verdict = saved("4-test/verdict.md");
  const list = checklist(checklistItems(), { gates: saved("4-test/gates.txt"), check: saved("4-test/check.txt") || saved("4-test/browser.txt"), verdict, adr: at(adrPath), adrPath, decision: saved("2-design/arena/decision.md"), runs: runsOf(state, id) });
  return shareable(config, markdown({ id, title: titleOf(saved("1-plan/ticket.md"), ""), verdict, link: (path) => `${pull.base.repo.html_url}/blob/${ref}/${path}` }, list));
}

async function existing(config, number) {
  const lines = await gh(config, "--paginate", `repos/{owner}/{repo}/issues/${number}/comments?per_page=100`, "--jq", ".[] | [.id, .body] | @json");
  return lines.split("\n").filter(Boolean).map((line) => JSON.parse(line)).map(([id, body]) => ({ id, body }));
}

async function post(config, state, pull, comments, id) {
  const body = bodyFor(config, state, pull, id);
  const old = comments.find((comment) => comment.body.includes(marker(id)));
  if (old?.body.trim() === body.trim()) return "unchanged";
  state.saveOutput(`${id}-checklist.md`, body);
  const field = `body=@${join(state.dir, "logs", `${id}-checklist.md`)}`;
  if (old) await gh(config, "-X", "PATCH", `repos/{owner}/{repo}/issues/comments/${old.id}`, "-F", field, "--silent");
  else await gh(config, "-X", "POST", `repos/{owner}/{repo}/issues/${pull.number}/comments`, "-F", field, "--silent");
  return old ? "updated" : "posted";
}

async function pullFor(config, number) {
  const info = JSON.parse(await ghCli(config, ["pr", "view", String(number), "--json", "number,url,headRefName,headRefOid"]));
  const htmlUrl = JSON.parse(await ghCli(config, ["repo", "view", "--json", "url"])).url;
  return { number: info.number, head: { sha: info.headRefOid, ref: info.headRefName }, base: { repo: { html_url: htmlUrl } } };
}

async function postOwnPulls(config, state) {
  const ids = merging(state).filter((id) => state.tickets[id].pr !== undefined);
  if (ids.length === 0) return "no ticket has a pull request";
  const said = [];
  for (const id of ids) {
    try {
      const pull = await pullFor(config, state.tickets[id].pr.number);
      const comments = await existing(config, pull.number);
      const outcome = await post(config, state, pull, comments, id);
      said.push(`${id} pull request #${pull.number}: ${outcome}`);
    } catch (error) {
      said.push(`${id}: ${error.message}`);
    }
  }
  return said.join("; ");
}

async function postChecklists(config, state) {
  if (config.merge === "pr") return postOwnPulls(config, state);
  const [pull] = JSON.parse(await gh(config, `repos/{owner}/{repo}/pulls?state=open&head={owner}:${config.publish ?? config.base}`));
  if (pull === undefined) return `no open pull request for ${config.base}`;
  if (git(config.repo, "cat-file", "-t", pull.head.sha) !== "commit") return `pull request #${pull.number} is at a commit this machine does not have`;
  const ids = carried(config.repo, `origin/${pull.base.ref}`, pull.head.sha);
  if (ids.length === 0) return `pull request #${pull.number} carries no judged ticket`;
  const comments = await existing(config, pull.number);
  const done = {};
  for (const id of ids) {
    const outcome = await post(config, state, pull, comments, id);
    done[outcome] = (done[outcome] ?? 0) + 1;
  }
  return `pull request #${pull.number}: ${Object.entries(done).map(([word, count]) => `${count} ${word}`).join(", ")}`;
}

export async function review(config, state) {
  try {
    const said = await postChecklists(config, state);
    state.log(`review: ${said}`);
    return said;
  } catch (error) {
    state.log(`review failed: ${error.message}`);
    return "failed";
  }
}
