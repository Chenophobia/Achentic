import { appendFileSync, existsSync, lstatSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { logAt, ticketTextAt } from "../../sensors/lib/log.mjs";
import { kept } from "./closing.mjs";
import { modelsOf, outputFile } from "./models.mjs";
import { git, quietGit, run, tail } from "./proc.mjs";
import { alive } from "./state.mjs";

const DAY = 86_400_000;
const DOCKER_TIMEOUT_MS = 10 * 60_000;
export const PREVIEW_HOME = "achentic-preview-";

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
};
const lines = (text) => String(text ?? "").split("\n").filter(Boolean);
const real = (path) => (existsSync(path) ? realpathSync(path) : path);

function measure(path) {
  const stat = lstatSync(path);
  const own = { bytes: stat.size, newest: stat.mtimeMs };
  if (!stat.isDirectory()) return own;
  return readdirSync(path).map((name) => measure(join(path, name))).reduce((total, one) => ({ bytes: total.bytes + one.bytes, newest: Math.max(total.newest, one.newest) }), own);
}

export function sizeWords(bytes) {
  return bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`;
}

function mergedTickets(config, state) {
  const logged = new Map(logAt(config.repo, config.base).map((entry) => [entry.id, entry]));
  const ids = [...new Set([...Object.keys(state.tickets), ...logged.keys()])].filter((id) => {
    const status = state.tickets[id]?.status;
    return status === "merged" || (logged.has(id) && (status === undefined || status === "review"));
  });
  return new Map(ids.map((id) => [id, { record: state.tickets[id], entry: logged.get(id) }]));
}

function mergedAt({ record, entry }) {
  const recorded = record?.status === "merged" ? record.updatedAt : undefined;
  return Date.parse(record?.mergedAt ?? recorded ?? entry?.date ?? record?.updatedAt);
}

function owner(name) {
  return name.match(/^(?:agent|kept)\/(.+)$/)?.[1] ?? name.match(/^stale\/(.+)-\d+$/)?.[1];
}

function branches(config) {
  return lines(git(config.repo, "for-each-ref", "--format=%(refname:short)%09%(objectname)%09%(committerdate:unix)%09%(worktreepath)", "refs/heads"))
    .map((line) => line.split("\t"))
    .map(([name, sha, at, tree]) => ({ name, sha, at: Number(at) * 1000, tree }))
    .filter((branch) => branch.name !== config.base);
}

function stashes(config) {
  return lines(git(config.repo, "stash", "list", "--format=%gd%x09%H%x09%ct%x09%gs"))
    .map((line) => line.split("\t"))
    .map(([ref, sha, at, subject]) => ({ ref, sha, at: Number(at) * 1000, name: subject, ticket: subject.match(/^On [^:]+: orchestrator (\S+)$/)?.[1] }));
}

function checkoutItems(config, state, merged) {
  return [...merged.keys()].flatMap((id) => {
    const path = join(state.dir, "worktrees", id);
    if (!existsSync(path)) return [];
    return [{
      kind: "checkout",
      name: path,
      bytes: measure(path).bytes,
      tree: real(path),
      remove() {
        if (quietGit(config.repo, "worktree", "remove", "--force", path) === undefined) rmSync(path, { recursive: true, force: true });
        git(config.repo, "worktree", "prune");
      },
    }];
  });
}

function branchItems(config, merged, going) {
  return branches(config)
    .filter((branch) => merged.has(owner(branch.name)) && (!branch.tree || going.has(real(branch.tree))))
    .map(({ name, sha }) => ({ kind: "branch", name, sha, remove: () => git(config.repo, "branch", "-q", "-D", name) }));
}

function stashItems(config, merged) {
  return stashes(config)
    .filter((stash) => merged.has(stash.ticket))
    .map(({ sha, name }) => ({
      kind: "stash",
      name,
      sha,
      remove() {
        const now = stashes(config).find((stash) => stash.sha === sha);
        if (now === undefined) return false;
        git(config.repo, "stash", "drop", "-q", now.ref);
        return true;
      },
    }));
}

function remoteItems(config, merged) {
  const heads = quietGit(config.repo, "ls-remote", "--heads", "origin");
  return lines(heads).flatMap((line) => {
    const [sha, ref] = line.split("\t");
    const name = ref.replace("refs/heads/", "");
    if (!name.startsWith("agent/") || !merged.has(name.slice("agent/".length))) return [];
    return [{ kind: "branch on GitHub", name, sha, remove: () => git(config.repo, "push", "-q", "origin", "--delete", name) }];
  });
}

function outputItems(config, state, merged) {
  const logs = join(state.dir, "logs");
  const keep = (config.keepOutputsDays ?? 7) * DAY;
  const tickets = quietGit(config.repo, "ls-files", "--", "tickets") ?? "";
  const known = [...new Set([...Object.keys(state.tickets), ...merged.keys(), ...lines(tickets).map((path) => path.split("/").at(-1).replace(/\.md$/, ""))])];
  const old = new Set([...merged].filter(([, ticket]) => state.now().getTime() - mergedAt(ticket) > keep).map(([id]) => id));
  return readdirSync(logs).flatMap((file) => {
    const ticket = known.filter((id) => file.startsWith(`${id}-`)).sort((a, b) => b.length - a.length)[0];
    if (!old.has(ticket)) return [];
    const path = join(logs, file);
    return [{ kind: "saved output", name: file, ticket, bytes: measure(path).bytes, remove: () => rmSync(path, { recursive: true, force: true }) }];
  });
}

function previewItems(config, state) {
  const items = [];
  const root = config.previewRoot;
  for (const name of root ? readdirSync(root).filter((entry) => entry.startsWith(PREVIEW_HOME)) : []) {
    const path = join(root, name);
    try {
      const { bytes, newest } = measure(path);
      const pid = Number(existsSync(join(path, "owner")) ? readFileSync(join(path, "owner"), "utf8") : 0);
      if (pid > 0 ? alive(pid) : state.now().getTime() - newest < DAY) continue;
      items.push({ kind: "preview home", name: path, bytes, remove: () => rmSync(path, { recursive: true, force: true }) });
    } catch {}
  }
  const tree = join(state.dir, "preview-tree");
  const previewing = () => {
    const running = readJson(join(state.dir, "preview-running.json"));
    return Boolean(running) && alive(running.pid);
  };
  if (existsSync(tree) && !previewing()) {
    items.push({
      kind: "preview checkout",
      name: tree,
      bytes: measure(tree).bytes,
      remove() {
        if (previewing()) return false;
        if (quietGit(config.repo, "worktree", "remove", "--force", tree) === undefined) rmSync(tree, { recursive: true, force: true });
        git(config.repo, "worktree", "prune");
      },
    });
  }
  return items;
}

async function docker(config, ...args) {
  return run(config.dockerBin ?? "docker", args, { cwd: config.repo, timeoutMs: DOCKER_TIMEOUT_MS });
}

async function dockerItems(config) {
  if (!config.tidyDocker) return [];
  const df = await docker(config, "system", "df", "--format", "{{.Type}}\t{{.Size}}");
  const size = df.code === 0 ? df.stdout.match(/^Build Cache\t(.+)$/m)?.[1] : undefined;
  if (size === undefined || size === "0B") return [];
  return [{
    kind: "Docker build cache",
    name: `older than a day (${size} in all)`,
    async remove() {
      const outcome = await docker(config, "builder", "prune", "--force", "--filter", "until=24h");
      if (outcome.code !== 0) throw new Error(tail(outcome.stderr, 3));
      const freed = outcome.stdout.match(/^Total:\s*(.+)$/m)?.[1]?.trim();
      this.name = `older than a day, ${freed ?? "an unknown amount"} freed`;
      return freed !== "0B";
    },
  }];
}

function keepModels(state, ids) {
  const file = join(state.dir, "runs.jsonl");
  if (!existsSync(file) || ids.size === 0) return;
  const next = lines(readFileSync(file, "utf8")).map((line) => {
    let one;
    try {
      one = JSON.parse(line);
    } catch {
      return line;
    }
    if (!ids.has(one.ticket)) return line;
    const output = readJson(outputFile(state.dir, one));
    const models = one.models ?? modelsOf(output?.modelUsage);
    return JSON.stringify({ ...one, models: models.length > 0 ? models : undefined, session: one.session ?? output?.session_id });
  });
  writeFileSync(`${file}.tmp`, `${next.join("\n")}\n`);
  renameSync(`${file}.tmp`, file);
}

function remember(config, state, merged) {
  for (const [id, ticket] of merged) {
    const { record } = ticket;
    if (record?.status === "merged" && record.mergedAt !== undefined) continue;
    const at = mergedAt(ticket);
    state.setTicket(id, { ...record, status: "merged", ...kept(ticketTextAt(config.repo, config.base, id), Number.isNaN(at) ? state.now() : at) });
  }
}

export async function tidy(config, state, { dryRun = false } = {}) {
  const merged = mergedTickets(config, state);
  const checkouts = checkoutItems(config, state, merged);
  const items = [
    ...checkouts,
    ...branchItems(config, merged, new Set(checkouts.map((item) => item.tree))),
    ...stashItems(config, merged),
    ...remoteItems(config, merged),
    ...outputItems(config, state, merged),
    ...previewItems(config, state),
    ...(await dockerItems(config)),
  ];
  if (dryRun) return items;
  remember(config, state, merged);
  keepModels(state, new Set(items.flatMap((item) => (item.kind === "saved output" ? [item.ticket] : []))));
  const removed = [];
  for (const item of items) {
    try {
      if (item.sha) appendFileSync(join(state.dir, "restore.tsv"), `${state.now().toISOString()}\t${item.kind}\t${item.name}\t${item.sha}\n`);
      if ((await item.remove()) !== false) removed.push(item);
    } catch (error) {
      state.log(`tidy: could not remove ${item.kind} ${item.name}: ${tail(String(error.message ?? error), 3)}`);
    }
  }
  const last = readJson(join(state.dir, "tidy.json"));
  const at = state.now().toISOString();
  const what = removed.length > 0 ? { removedAt: at, removed: removed.map((item) => `${item.kind} ${item.name}`) } : { removedAt: last?.removedAt, removed: last?.removed };
  writeFileSync(join(state.dir, "tidy.json"), `${JSON.stringify({ at, ...what }, null, 2)}\n`);
  if (removed.length > 0) state.log(`tidy: removed ${removed.length}: ${what.removed.slice(0, 8).join(", ")}${removed.length > 8 ? ", …" : ""}`);
  return removed;
}

export function tidyReport(config, state) {
  const said = [];
  const last = readJson(join(state.dir, "tidy.json"));
  said.push(last ? `tidied: ${last.at}` : "tidied: never");
  if (last?.removed?.length) {
    const shown = last.removed.slice(0, 5).join(", ");
    said.push(`last removal ${last.removedAt}: ${last.removed.length} (${shown}${last.removed.length > 5 ? ", …" : ""})`);
  }
  const merged = mergedTickets(config, state);
  const age = (at) => `${Math.max(0, Math.floor((state.now().getTime() - at) / DAY))} days old`;
  for (const branch of branches(config)) if (!merged.has(owner(branch.name))) said.push(`held, not merged: branch ${branch.name}, ${age(branch.at)}`);
  for (const stash of stashes(config)) if (!merged.has(stash.ticket)) said.push(`held, not merged: stash "${stash.name}", ${age(stash.at)}`);
  return said;
}
