import { queue } from "./pipeline.mjs";
import { git, run, tail } from "./proc.mjs";
import { ticketNumber, titleOf, workDir } from "../../sensors/lib/tickets.mjs";

const GH_TIMEOUT_MS = 60_000;
const VERDICT_FILE = /^docs\/work\/([^/]+)\/4-test\/verdict\.md$/;
const START = "<!-- achentic:tickets -->";
const END = "<!-- /achentic:tickets -->";

function quiet(repo, ...args) {
  try {
    return git(repo, ...args);
  } catch {
    return undefined;
  }
}

async function gh(config, args) {
  const outcome = await run(config.ghBin ?? "gh", args, { cwd: config.repo, timeoutMs: GH_TIMEOUT_MS });
  if (outcome.code === 0 && !outcome.timedOut) return outcome.stdout;
  throw new Error(`gh ${args.join(" ")} ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}: ${tail(outcome.stderr || outcome.stdout, 3)}`);
}

function defaultBranchOf(config) {
  const out = quiet(config.repo, "ls-remote", "--symref", "origin", "HEAD");
  return out?.match(/^ref:\s*refs\/heads\/(\S+)/m)?.[1];
}

async function findPull(config, branch, state) {
  const list = JSON.parse(await gh(config, ["pr", "list", "--head", branch, "--state", state, "--json", "number,state,isDraft,title,body,url"]));
  return list[0];
}

function carriedTickets(config, defaultBranch, sha) {
  const ids = [...new Set(
    git(config.repo, "diff", "--name-only", "--diff-filter=A", `origin/${defaultBranch}...${sha}`, "--", "docs/work")
      .split("\n")
      .flatMap((path) => path.match(VERDICT_FILE)?.[1] ?? []),
  )].sort((a, b) => (ticketNumber(a) ?? 0) - (ticketNumber(b) ?? 0));
  return ids.map((id) => {
    const verdict = quiet(config.repo, "show", `${sha}:${workDir(id)}/4-test/verdict.md`) ?? "";
    return {
      id,
      title: titleOf(quiet(config.repo, "show", `${sha}:${workDir(id)}/1-plan/ticket.md`) ?? "", id),
      verdict: [...verdict.matchAll(/^VERDICT: (\S+)\s*$/gm)].at(-1)?.[1] ?? "no verdict",
    };
  });
}

function titleFor(tickets) {
  if (tickets.length === 1) return `${tickets[0].id}: ${tickets[0].title}`;
  return `${tickets[0].id} to ${tickets.at(-1).id}: ${tickets.length} tickets`;
}

function blockFor(tickets, waiting, htmlUrl, branch) {
  const lines = waiting.length > 0 ? [`Waiting for: ${waiting.join(", ")}`] : [];
  for (const ticket of tickets) {
    lines.push(`- ${ticket.id}: ${ticket.title} — ${ticket.verdict} ([verdict](${htmlUrl}/blob/${branch}/${workDir(ticket.id)}/4-test/verdict.md))`);
  }
  return [START, ...lines, END].join("\n");
}

function withBlock(body, block) {
  const start = body.indexOf(START);
  const end = body.indexOf(END);
  if (start === -1 || end === -1) return body ? `${body.trimEnd()}\n\n${block}` : block;
  return `${body.slice(0, start)}${block}${body.slice(end + END.length)}`;
}

async function doPublish(config, state) {
  const defaultBranch = defaultBranchOf(config);
  if (defaultBranch === undefined) {
    state.log("publish: could not reach origin to find its default branch");
    return;
  }
  try {
    git(config.repo, "fetch", "-q", "origin", defaultBranch);
  } catch (error) {
    state.log(`publish: could not fetch origin: ${tail(String(error.message ?? error), 3)}`);
    return;
  }
  const diff = quiet(config.repo, "diff", "--name-only", `origin/${defaultBranch}`, config.base);
  let sha;
  if (diff) {
    try {
      git(config.repo, "push", "origin", `${config.base}:${config.publish}`);
    } catch (error) {
      state.log(`publish: push to ${config.publish} was refused: ${tail(String(error.message ?? error), 3)}`);
      return;
    }
    sha = git(config.repo, "rev-parse", config.base);
    state.setPublished({ branch: config.publish, sha });
  }
  let htmlUrl;
  let existing;
  try {
    htmlUrl = JSON.parse(await gh(config, ["repo", "view", "--json", "url"])).url;
    existing = await findPull(config, config.publish, "open");
  } catch (error) {
    state.log(`publish: gh failed: ${tail(String(error.message ?? error), 3)}`);
    return;
  }
  const waiting = queue(config, state);
  const draft = waiting.length > 0;
  if (existing === undefined) {
    if (sha === undefined) return;
    const tickets = carriedTickets(config, defaultBranch, sha);
    if (tickets.length === 0) return;
    const title = titleFor(tickets);
    const block = blockFor(tickets, waiting, htmlUrl, config.publish);
    const url = await gh(config, ["pr", "create", "--head", config.publish, "--base", defaultBranch, "--title", title, "--body", block, ...(draft ? ["--draft"] : [])]);
    const number = url.trim().match(/(\d+)\s*$/)?.[1];
    state.log(`publish: pull request #${number} opened (${draft ? "draft" : "ready"}), tickets ${tickets.map((ticket) => ticket.id).join(", ")}`);
    return;
  }
  let changed = false;
  let ids = "";
  if (sha !== undefined) {
    const tickets = carriedTickets(config, defaultBranch, sha);
    ids = tickets.map((ticket) => ticket.id).join(", ");
    const title = titleFor(tickets);
    const body = withBlock(existing.body ?? "", blockFor(tickets, waiting, htmlUrl, config.publish));
    changed = body !== existing.body || title !== existing.title;
    if (changed) await gh(config, ["pr", "edit", String(existing.number), "--title", title, "--body", body]);
  }
  let readied = false;
  if (existing.isDraft && !draft) {
    await gh(config, ["pr", "ready", String(existing.number)]);
    readied = true;
  }
  if (!changed && !readied) return;
  const did = [changed ? "updated" : undefined, readied ? "marked ready" : undefined].filter(Boolean).join(", ");
  state.log(`publish: pull request #${existing.number} ${did}${ids ? `, tickets ${ids}` : ""} (${draft ? "draft" : "ready"})`);
}

async function doSync(config, state) {
  const defaultBranch = defaultBranchOf(config);
  if (defaultBranch === undefined) {
    state.log("publish: could not reach origin to sync");
    return;
  }
  try {
    git(config.repo, "fetch", "-q", "origin");
  } catch (error) {
    state.log(`publish: could not fetch origin: ${tail(String(error.message ?? error), 3)}`);
    return;
  }
  let pull;
  try {
    pull = await findPull(config, config.publish, "all");
  } catch (error) {
    state.log(`publish: gh failed: ${tail(String(error.message ?? error), 3)}`);
    return;
  }
  if (pull === undefined) return;
  if (pull.state === "MERGED") {
    const since = state.getPublished()?.sha;
    if (since === undefined && quiet(config.repo, "diff", "--name-only", `origin/${defaultBranch}`, config.base) !== "") {
      state.log(`publish: ${config.base} holds work ${defaultBranch} does not have after ${config.publish} was merged; left ${config.base} alone`);
      return;
    }
    if (quiet(config.repo, "rev-parse", `origin/${config.publish}`) === since) {
      quiet(config.repo, "push", "origin", "--delete", config.publish);
    }
    try {
      if (since === undefined) git(config.repo, "reset", "--hard", `origin/${defaultBranch}`);
      else git(config.repo, "rebase", "--rebase-merges", "--onto", `origin/${defaultBranch}`, since, config.base);
      state.setPublished({ branch: config.publish, sha: git(config.repo, "rev-parse", config.base) });
      state.log(`publish: ${config.base} caught up with ${defaultBranch} after ${config.publish} was merged`);
    } catch {
      quiet(config.repo, "rebase", "--abort");
      state.log(`publish: could not bring ${config.base} back in line with ${defaultBranch} after the merge; left ${config.base} as it was`);
    }
    return;
  }
  const ahead = quiet(config.repo, "rev-list", "--count", `${config.base}..origin/${defaultBranch}`);
  if (!ahead || ahead === "0") return;
  try {
    git(config.repo, "merge", "-q", "--no-edit", `origin/${defaultBranch}`);
    state.log(`publish: merged ${defaultBranch} into ${config.base}`);
  } catch {
    quiet(config.repo, "merge", "--abort");
    state.log(`publish: bringing ${defaultBranch} into ${config.base} would conflict; left ${config.base} as it was`);
  }
}

export async function publish(config, state) {
  if (config.publish === undefined) return;
  if (!state.lock()) return;
  try {
    await doPublish(config, state);
  } finally {
    state.unlock();
  }
}

export async function syncBase(config, state) {
  if (config.publish === undefined) return;
  if (git(config.repo, "status", "--porcelain") !== "" || git(config.repo, "branch", "--show-current") !== config.base) return;
  if (!state.lock()) return;
  try {
    await doSync(config, state);
  } finally {
    state.unlock();
  }
}
