import { basename } from "node:path";
import { notify } from "../../orchestrator/lib/notify.mjs";
import { git } from "../../orchestrator/lib/proc.mjs";
import { asking, ownersOf } from "../../orchestrator/lib/yes.mjs";
import { commitTicket, constraints, nextId, openMemory } from "../../sensors/lib/tickets.mjs";

const PER_RUN = 5;

async function openIssues(config) {
  const query = new URLSearchParams({ labels: config.label, state: "open", per_page: "50", sort: "created", direction: "asc" });
  const headers = { accept: "application/vnd.github+json", "user-agent": "achentic-intake" };
  if (config.token) headers.authorization = `Bearer ${config.token}`;
  const response = await fetch(`${config.api}/repos/${config.github}/issues?${query}`, { headers, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.json();
}

function ticketText(config, id, issue, asks) {
  const login = issue.user.login;
  const written = String(issue.body ?? "").trim() || "No description was given. Ask for one in the report instead of guessing.";
  const body = asks && !ownersOf(config.repo).includes(login.toLowerCase()) ? written.replace(/^/gm, "> ") : written;
  return `# ${issue.title}

Asked by: issue ${login}

## Brief
What's happening: ${login} opened a GitHub issue called "${issue.title}".
What's causing it: not worked out yet.
Suggested fix: not worked out yet.
Would you notice? Read the issue to judge.
If we do nothing: the issue stays open.
Advice: read it before you say yes.

## The issue as written
${body}

## Source
GitHub issue #${issue.number} by ${issue.user.login}: ${issue.html_url}

${constraints(id)}`;
}

function accepted(config, memory, issue, asks) {
  if (issue.pull_request !== undefined) return false;
  if (memory.data.seen[issue.number] !== undefined) return false;
  return asks || config.authors.includes(issue.user.login.toLowerCase());
}

function refused(config, memory, issue, asks) {
  if (asks || issue.pull_request !== undefined || memory.data.refused[issue.number]) return false;
  return !config.authors.includes(issue.user.login.toLowerCase());
}

export async function intake(config, state) {
  if (!state.lock()) return "locked";
  const memory = openMemory(state.dir, "intake-issues.json", { seen: {}, refused: {} });
  const name = basename(config.repo);
  try {
    const issues = await openIssues(config);
    const asks = asking(state.dir);
    for (const issue of issues.filter((item) => refused(config, memory, item, asks))) {
      memory.data.refused[issue.number] = issue.user.login;
      await notify(config, state, `${name}: issue #${issue.number} ignored`, `Opened by ${issue.user.login}, who is not on the allowed list.`);
    }
    const fresh = issues.filter((item) => accepted(config, memory, item, asks)).slice(0, PER_RUN);
    if (fresh.length === 0) return "ok";
    if (git(config.repo, "branch", "--show-current") !== config.base) return "deferred";
    for (const issue of fresh) {
      const id = nextId(config.repo);
      commitTicket(config.repo, id, ticketText(config, id, issue, asks), `${id}: ${issue.title} (from issue #${issue.number})`);
      memory.data.seen[issue.number] = id;
      await notify(config, state, `${id} ${issue.title}: queued`, `Project ${name}, from issue #${issue.number}`);
    }
    return "ticket";
  } catch (error) {
    state.log(`intake: ${error.message}`);
    return "down";
  } finally {
    memory.save();
    state.unlock();
  }
}
