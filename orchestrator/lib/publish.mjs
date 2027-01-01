import { queue, recover } from "./pipeline.mjs";
import { carried, mergeKeepingLog } from "./closing.mjs";
import { TICKETS_END, TICKETS_START, defaultBranchOf, gh, levelBase } from "./gh.mjs";
import { git, gitRemote, quietGit as quiet, quietGitRemote, tail } from "./proc.mjs";
import { guardPush } from "./security.mjs";
import { judgedRef, logAt } from "../../sensors/lib/log.mjs";
import { titleOf, workDir } from "../../sensors/lib/tickets.mjs";

async function findPull(config, branch, state) {
  const list = JSON.parse(await gh(config, ["pr", "list", "--head", branch, "--state", state, "--json", "number,state,isDraft,title,body,url,headRefOid"]));
  return list[0];
}

function carriedTickets(config, defaultBranch, sha) {
  const entries = logAt(config.repo, sha);
  return carried(config.repo, `origin/${defaultBranch}`, sha).map((id) => {
    const judged = quiet(config.repo, "rev-parse", judgedRef(config.repo, sha, id)) ?? sha;
    const verdict = quiet(config.repo, "show", `${judged}:${workDir(id)}/4-test/verdict.md`) ?? "";
    return {
      id,
      judged,
      title: entries.find((entry) => entry.id === id)?.title ?? titleOf(quiet(config.repo, "show", `${judged}:${workDir(id)}/1-plan/ticket.md`) ?? "", id),
      verdict: [...verdict.matchAll(/^VERDICT: (\S+)\s*$/gm)].at(-1)?.[1] ?? "no verdict",
    };
  });
}

function titleFor(tickets) {
  if (tickets.length === 1) return `${tickets[0].id}: ${tickets[0].title}`;
  return `${tickets[0].id} to ${tickets.at(-1).id}: ${tickets.length} tickets`;
}

function blockFor(tickets, waiting, htmlUrl) {
  const lines = waiting.length > 0 ? [`Waiting for: ${waiting.join(", ")}`] : [];
  for (const ticket of tickets) {
    lines.push(`- ${ticket.id}: ${ticket.title} — ${ticket.verdict} ([verdict](${htmlUrl}/blob/${ticket.judged}/${workDir(ticket.id)}/4-test/verdict.md))`);
  }
  return [TICKETS_START, ...lines, TICKETS_END].join("\n");
}

function withBlock(body, block) {
  const start = body.indexOf(TICKETS_START);
  const end = body.indexOf(TICKETS_END);
  if (start === -1 || end === -1) return body ? `${body.trimEnd()}\n\n${block}` : block;
  return `${body.slice(0, start)}${block}${body.slice(end + TICKETS_END.length)}`;
}

async function doPublish(config, state) {
  const defaultBranch = await defaultBranchOf(config);
  if (defaultBranch === undefined) {
    state.log("publish: could not reach origin to find its default branch");
    return;
  }
  try {
    await gitRemote(config.repo, "fetch", "-q", "origin", defaultBranch);
  } catch (error) {
    state.log(`publish: could not fetch origin: ${tail(String(error.message ?? error), 3)}`);
    return;
  }
  const diff = quiet(config.repo, "diff", "--name-only", `origin/${defaultBranch}`, config.base);
  let sha;
  if (diff) {
    try {
      guardPush(config, config.base);
      await gitRemote(config.repo, "push", "origin", `${config.base}:${config.publish}`);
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
    const block = blockFor(tickets, waiting, htmlUrl);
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
    const body = withBlock(existing.body ?? "", blockFor(tickets, waiting, htmlUrl));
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
  const defaultBranch = await defaultBranchOf(config);
  if (defaultBranch === undefined) {
    state.log("publish: could not reach origin to sync");
    return;
  }
  try {
    await gitRemote(config.repo, "fetch", "-q", "origin");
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
    if (since !== undefined && pull.headRefOid !== since) return;
    if (since === undefined && quiet(config.repo, "diff", "--name-only", `origin/${defaultBranch}`, config.base) !== "") {
      state.log(`publish: ${config.base} holds work ${defaultBranch} does not have after ${config.publish} was merged; left ${config.base} alone`);
      return;
    }
    if (quiet(config.repo, "rev-parse", `origin/${config.publish}`) === since) {
      await quietGitRemote(config.repo, "push", "origin", "--delete", config.publish);
    }
    const { sha, conflicts } = levelBase(config, defaultBranch, since);
    if (sha !== undefined) {
      state.setPublished({ branch: config.publish, sha });
      state.log(`publish: ${config.base} caught up with ${defaultBranch} after ${config.publish} was merged`);
    } else {
      state.log(`publish: could not bring ${config.base} back in line with ${defaultBranch} after the merge; left ${config.base} as it was${conflicts?.length ? ` (${conflicts.join(", ")})` : ""}`);
    }
    return;
  }
  const ahead = quiet(config.repo, "rev-list", "--count", `${config.base}..origin/${defaultBranch}`);
  if (!ahead || ahead === "0") return;
  try {
    mergeKeepingLog(config.repo, ["-q", "--no-edit", `origin/${defaultBranch}`]);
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
  if (!state.lock()) return;
  try {
    await recover(config, state);
    if (git(config.repo, "status", "--porcelain") !== "" || git(config.repo, "branch", "--show-current") !== config.base) return;
    await doSync(config, state);
  } finally {
    state.unlock();
  }
}
