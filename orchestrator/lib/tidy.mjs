import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { logAt, show, ticketPaths, ticketTextAt } from "../../sensors/lib/log.mjs";
import { branchItems, localBranches, ownerOf } from "./branches.mjs";
import { kept } from "./closing.mjs";
import { checkoutsOf } from "./development.mjs";
import { cacheItems, dockerSizes, dockerUsage, imageItems } from "./docker.mjs";
import { modelsOf, outputFile } from "./models.mjs";
import { endPreview, runningFile, runningPreview, unstampedBeforeReboot } from "./previews.mjs";
import { dropCheckout, git, lines, namesIn, quietGit, readJson, tail } from "./proc.mjs";
import { recordPaths, removeRecord, sessionsOf } from "./records.mjs";
import { aboutTicket, alive, openState } from "./state.mjs";
import { note, numbersOnly } from "./ticketlog.mjs";
import { loadLiveConfig, readReleases, ticketsAt } from "./versions.mjs";

const DAY = 86_400_000;
const STARTING_MS = 5 * 60_000;
const EVERY_TICKET = { has: () => true };
export const PREVIEW_HOME = "achentic-preview-";
const LOGS = /^(orchestrator|keeper|run-\d{4}-\d{2}-\d{2})\.log$/;

const real = (path) => (existsSync(path) ? realpathSync(path) : path);
const why = (error) => tail(String(error.message ?? error), 3).replaceAll("\n", " ");
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function measure(path) {
  const stat = lstatSync(path);
  const own = { bytes: stat.size, newest: stat.mtimeMs };
  if (!stat.isDirectory()) return own;
  return readdirSync(path).map((name) => measure(join(path, name))).reduce((total, one) => ({ bytes: total.bytes + one.bytes, newest: Math.max(total.newest, one.newest) }), own);
}

function sizeOf(path) {
  try {
    return measure(path).bytes;
  } catch {
    return 0;
  }
}

const totalSize = (paths) => paths.reduce((total, path) => total + sizeOf(path), 0);

export function sizeWords(bytes) {
  if (bytes < 1e6) return `${Math.ceil(bytes / 1e3)} KB`;
  return bytes < 1e9 ? `${(bytes / 1e6).toFixed(1)} MB` : `${(bytes / 1e9).toFixed(1)} GB`;
}

function fileItem(kind, path, name = path) {
  return { kind, name, bytes: sizeOf(path), remove: () => rmSync(path, { recursive: true, force: true }) };
}

function mergedTickets(config, state) {
  const logged = new Map(logAt(config.repo, config.base).map((entry) => [entry.id, entry]));
  const ids = [...new Set([...Object.keys(state.tickets), ...logged.keys()])].filter((id) => {
    const status = state.tickets[id]?.status;
    return status === "merged" || (logged.has(id) && (status === undefined || (status === "review" && state.getUnchecked() === undefined)));
  });
  return new Map(ids.map((id) => [id, { record: state.tickets[id], entry: logged.get(id) }]));
}

function mergedAt({ record, entry }) {
  const recorded = record?.status === "merged" ? record.updatedAt : undefined;
  return Date.parse(record?.mergedAt ?? recorded ?? entry?.date ?? record?.updatedAt);
}

function knownTickets(config, state) {
  const files = lines(quietGit(config.repo, "ls-files", "--", "tickets")).map((path) => path.split("/").at(-1).replace(/\.md$/, ""));
  return new Set([...Object.keys(state.tickets), ...logAt(config.repo, config.base).map((entry) => entry.id), ...files]);
}

function releaseState(config, state, fail) {
  const live = loadLiveConfig(state.dir);
  if (live.problem) fail("live.json", new Error(live.problem));
  try {
    const { releases: all, takenBack = [] } = readReleases(state.dir);
    const out = all.filter((one) => one.status === "live");
    const released = new Set(out.flatMap((one) => ticketsAt(config.repo, one.commit)).filter((id) => !takenBack.includes(id)));
    return { releases: Boolean(live.problem || live.deploy), released };
  } catch (error) {
    fail("the release list", error);
    return { releases: true, released: new Set() };
  }
}

function stagesOf(config, state, fail) {
  const idle = ([id]) => state.working[id] === undefined;
  const merged = new Map([...mergedTickets(config, state)].filter(idle));
  const cancelled = new Map(Object.entries(state.tickets).filter(([, record]) => record.cancelled).filter(idle));
  const { releases, released } = releaseState(config, state, fail);
  const emptied = new Set([...cancelled.keys(), ...[...merged.keys()].filter((id) => released.has(id))]);
  return { merged, cancelled, done: new Set([...merged.keys(), ...cancelled.keys()]), releases, emptied, known: knownTickets(config, state) };
}

function previewItem(state, { merged, cancelled }) {
  const running = runningPreview(state.dir);
  if (running === undefined || unstampedBeforeReboot(running)) return [];
  const record = cancelled.get(running.ticket);
  const finished = record ? Date.parse(record.cancelled) : merged.has(running.ticket) ? mergedAt(merged.get(running.ticket)) : undefined;
  if (!(Date.parse(running.startedAt) < finished)) return [];
  return [{ kind: "preview", name: `of ${running.ticket}`, remove: () => endPreview(state.dir) }];
}

function stashes(config) {
  return lines(git(config.repo, "stash", "list", "--format=%gd%x09%H%x09%ct%x09%gs"))
    .map((line) => line.split("\t"))
    .map(([ref, sha, at, subject]) => ({ ref, sha, at: Number(at) * 1000, name: subject, ticket: subject.match(/^On [^:]+: orchestrator (\S+)$/)?.[1] }));
}

function checkoutItems(config, state, done) {
  return [...done].flatMap((id) => {
    const path = join(state.dir, "worktrees", id);
    if (!existsSync(path)) return [];
    return [{
      kind: "checkout",
      name: path,
      bytes: sizeOf(path),
      tree: real(path),
      remove() {
        dropCheckout(config.repo, path);
      },
    }];
  });
}

function stashItems(config, done) {
  return stashes(config)
    .filter((stash) => done.has(stash.ticket))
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

function outputItems(config, state, { merged, releases, emptied, known }) {
  const logs = join(state.dir, "logs");
  const keep = (config.keepOutputsDays ?? 7) * DAY;
  const old = releases ? [] : [...merged].filter(([, ticket]) => state.now().getTime() - mergedAt(ticket) > keep).map(([id]) => id);
  const going = new Set([...emptied, ...old]);
  return readdirSync(logs).flatMap((file) => {
    const ticket = [...known, ...merged.keys()].filter((id) => file.startsWith(`${id}-`)).sort((a, b) => b.length - a.length)[0];
    if (!going.has(ticket)) return [];
    return [{ ...fileItem("saved output", join(logs, file), file), ticket }];
  });
}

function previewHomeItems(config, state) {
  const root = config.previewRoot;
  return (root ? readdirSync(root).filter((entry) => entry.startsWith(PREVIEW_HOME)) : []).flatMap((name) => {
    const path = join(root, name);
    try {
      const { newest } = measure(path);
      const pid = Number(existsSync(join(path, "owner")) ? readFileSync(join(path, "owner"), "utf8") : 0);
      if (pid > 0 ? alive(pid) : state.now().getTime() - newest < DAY) return [];
      return [fileItem("preview home", path)];
    } catch {
      return [];
    }
  });
}

const previewInUse = (state) => runningPreview(state.dir) !== undefined || state.now().getTime() - Date.parse(readJson(runningFile(state.dir))?.starting) < STARTING_MS;

function previewTreeItems(config, state) {
  const tree = join(state.dir, "preview-tree");
  if (!existsSync(tree) || previewInUse(state)) return [];
  return [{
    kind: "preview checkout",
    name: tree,
    bytes: sizeOf(tree),
    remove() {
      if (previewInUse(state)) return false;
      dropCheckout(config.repo, tree);
    },
  }];
}

function recordItems(config, state, emptied) {
  return recordPaths(config.claudeHome, sessionsOf(state.dir, emptied, state.tickets))
    .map((path) => ({ kind: "agent record", name: path, bytes: sizeOf(path), remove: () => removeRecord(config.claudeHome, path) }));
}

function leftoverItems(state, emptied) {
  const own = [...emptied]
    .flatMap((id) => [["answer", join(state.dir, "answers", `${id}.json`)], ["checklist", join(state.dir, "checklists", `${id}.json`)], ["pictures", join(state.dir, "sensor-evidence", id)]])
    .filter(([, path]) => existsSync(path));
  const log = join(state.dir, "preview.log");
  const previewed = emptied.has(readJson(runningFile(state.dir))?.ticket) && !runningPreview(state.dir) && existsSync(log);
  const logs = [...emptied].flatMap((id) => {
    const left = numbersOnly(state.dir, id);
    if (left === undefined) return [];
    return [{ kind: "ticket log", name: id, bytes: sizeOf(left.file) - Buffer.byteLength(left.text), remove: () => writeFileSync(left.file, left.text) }];
  });
  return [...own.map(([kind, path]) => fileItem(kind, path)), ...logs, ...(previewed ? [fileItem("preview log", log)] : [])];
}

function logLineItems(state, { emptied, known }) {
  if (emptied.size === 0) return [];
  const others = [...known].filter((id) => !emptied.has(id)).map((id) => new RegExp(`(?<![\\w-])${escaped(id)}(?![\\w-])`));
  const goes = (record) => {
    const [head] = record.split("\n", 1);
    const said = head.slice(head.indexOf(" ") + 1);
    return [...emptied].some((id) => aboutTicket(said, id)) && !others.some((other) => other.test(said));
  };
  return namesIn(state.dir).filter((name) => LOGS.test(name)).flatMap((name) => {
    const file = join(state.dir, name);
    const read = () => {
      const records = readFileSync(file, "utf8").split(/^(?=\d{4}-\d{2}-\d{2}T)/m);
      const stays = records.filter((record) => !goes(record));
      return { gone: records.length - stays.length, text: stays.join(""), bytes: Buffer.byteLength(records.join("")) - Buffer.byteLength(stays.join("")) };
    };
    const { gone, bytes } = read();
    if (gone === 0) return [];
    return [{
      kind: "log lines",
      name: `${gone} of released and cancelled tickets in ${name}`,
      bytes,
      remove() {
        if (name !== "orchestrator.log") return writeFileSync(file, read().text);
        writeFileSync(`${file}.tmp`, read().text);
        renameSync(`${file}.tmp`, file);
      },
    }];
  });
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
    if (record !== undefined && record.status !== "merged") note(state.dir, id, { type: "merge", by: "outside the run" });
    state.setTicket(id, { ...record, status: "merged", ...kept(ticketTextAt(config.repo, config.base, id), Number.isNaN(at) ? state.now() : at) });
  }
}

function textAt(repo, ref, id) {
  const text = ticketTextAt(repo, ref, id);
  if (text !== undefined) return text;
  const [filed] = ticketPaths(id);
  const removed = quietGit(repo, "log", "-1", "--full-history", "--diff-filter=D", "--format=%H", ref, "--", filed);
  return removed ? show(repo, `${removed}^`, filed) : undefined;
}

function keepDescriptions(config, state, done) {
  for (const id of done) {
    const file = join(state.dir, "descriptions", `${id}.md`);
    if (existsSync(file)) continue;
    const refs = [state.tickets[id]?.branch, config.base].filter(Boolean);
    const text = refs.map((ref) => textAt(config.repo, ref, id)).find((found) => found !== undefined);
    if (text === undefined) continue;
    mkdirSync(join(state.dir, "descriptions"), { recursive: true });
    writeFileSync(file, `${text}\n`);
  }
}

function clearTickets(state, emptied) {
  const cleared = state.now().toISOString();
  for (const id of emptied) {
    const entry = state.tickets[id];
    if (entry === undefined || entry.cleared !== undefined) continue;
    const { finding, verdict, session, kept: commit, reason, ...stays } = entry;
    state.setTicket(id, { ...stays, ...(entry.cancelled ? { reason } : {}), cleared });
  }
}

function usage(config, state, sizes) {
  const found = [];
  const add = (name, look) => {
    try {
      const bytes = look();
      if (bytes > 0) found.push({ name, bytes });
    } catch {}
  };
  add("saved outputs", () => sizeOf(join(state.dir, "logs")));
  add("sensor pictures", () => sizeOf(join(state.dir, "sensor-evidence")));
  add("agent records", () => totalSize(recordPaths(config.claudeHome, sessionsOf(state.dir, EVERY_TICKET, state.tickets))));
  for (const id of namesIn(join(state.dir, "worktrees"))) add(`working copy ${id}`, () => sizeOf(join(state.dir, "worktrees", id)));
  add("preview checkout", () => sizeOf(join(state.dir, "preview-tree")));
  add("development copies", () => sizeOf(checkoutsOf(state.dir)));
  add("release checkout", () => sizeOf(join(state.dir, "release", "tree")));
  for (const { name, bytes } of dockerUsage(sizes)) add(name, () => bytes);
  return found.sort((a, b) => b.bytes - a.bytes);
}

function writeRecord(config, state, removed, rest) {
  const file = join(state.dir, "tidy.json");
  const last = readJson(file);
  const at = state.now().toISOString();
  const freed = removed.reduce((total, item) => total + (item.bytes ?? 0), 0);
  const names = removed.map((item) => `${item.kind} ${item.name}`);
  const what = removed.length > 0 ? { removedAt: at, removed: names, freed } : { removedAt: last?.removedAt, removed: last?.removed, freed: last?.freed };
  writeFileSync(file, `${JSON.stringify({ at, ...what, ...rest }, null, 2)}\n`);
  if (removed.length === 0 && rest.failed.length === 0) return;
  const sized = removed.map((item) => `${item.kind} ${item.name}${item.bytes ? ` (${sizeWords(item.bytes)})` : ""}`);
  const failed = rest.failed.length > 0 ? `; failed: ${rest.failed.join("; ")}` : "";
  appendFileSync(join(state.dir, "cleanup.log"), `${at} freed ${sizeWords(freed)}, removed ${removed.length}: ${sized.join(", ")}${failed}\n`);
  if (removed.length > 0) state.log(`tidy: removed ${removed.length}: ${names.slice(0, 8).join(", ")}${removed.length > 8 ? ", …" : ""}`);
}

async function clean(config, state, { dryRun = false, keepState = false } = {}) {
  const failed = [];
  const fail = (what, error) => {
    failed.push(`${what}: ${why(error)}`);
    if (!dryRun) state.log(`tidy: could not remove ${what}: ${why(error)}`);
  };
  const find = async (what, look, none = []) => {
    try {
      return await look();
    } catch (error) {
      fail(what, error);
      return none;
    }
  };
  const removed = [];
  const remove = async (items) => {
    for (const item of items) {
      try {
        if (item.sha) appendFileSync(join(state.dir, "restore.tsv"), `${state.now().toISOString()}\t${item.kind}\t${item.name}\t${item.sha}\n`);
        if ((await item.remove()) !== false) removed.push(item);
      } catch (error) {
        fail(`${item.kind} ${item.name}`, error);
      }
    }
  };

  const stages = stagesOf(config, state, fail);
  const preview = await find("the preview", () => previewItem(state, stages));
  if (!dryRun) await remove(preview);
  const checkouts = await find("working copies", () => checkoutItems(config, state, stages.done));
  const trees = new Set(checkouts.map((item) => item.tree));
  const branches = await find("branches", () => branchItems(config, state, { ...stages, freed: (tree) => trees.has(real(tree)) }, fail), { items: [], held: [], unmerged: [] });
  const items = [
    ...checkouts,
    ...branches.items,
    ...(await find("stashes", () => stashItems(config, stages.done))),
    ...(await find("saved outputs", () => outputItems(config, state, stages))),
    ...(await find("preview homes", () => previewHomeItems(config, state))),
    ...(await find("the preview checkout", () => previewTreeItems(config, state))),
    ...(await find("agent records", () => recordItems(config, state, stages.emptied))),
    ...(await find("answers", () => leftoverItems(state, stages.emptied))),
    ...(await find("log lines", () => logLineItems(state, stages))),
  ];
  const sizes = config.tidyDocker ? await find("Docker", () => dockerSizes(config), null) : null;
  if (sizes) items.push(...cacheItems(config, sizes), ...(await find("Docker images", () => imageItems(config, state))));
  if (dryRun) return [...preview, ...items];

  keepDescriptions(config, state, stages.done);
  if (!keepState) remember(config, state, stages.merged);
  keepModels(state, new Set(items.flatMap((item) => (item.kind === "saved output" ? [item.ticket] : []))));
  await remove(items);
  clearTickets(keepState ? openState(state.dir) : state, stages.emptied);
  writeRecord(config, state, removed, { failed, held: branches.held, unmerged: branches.unmerged, usage: usage(config, state, sizes ?? new Map()) });
  return removed;
}

let last = Promise.resolve();

export function tidy(config, state, options) {
  const mine = last.then(() => clean(config, state, options));
  last = mine.catch(() => {});
  return mine;
}

function ticketBytes(config, state, id) {
  const logs = join(state.dir, "logs");
  return totalSize([
    ...namesIn(logs).filter((file) => file.startsWith(`${id}-`)).map((file) => join(logs, file)),
    ...recordPaths(config.claudeHome, sessionsOf(state.dir, new Set([id]), state.tickets)),
    join(state.dir, "worktrees", id),
    join(state.dir, "sensor-evidence", id),
    join(state.dir, "checklists", `${id}.json`),
    join(state.dir, "ticket-logs", `${id}.jsonl`),
  ]);
}

export function tidyReport(config, state) {
  const said = [];
  const done = readJson(join(state.dir, "tidy.json"));
  said.push(done ? `tidied: ${done.at}` : "tidied: never");
  if (done?.removed?.length) {
    const shown = done.removed.slice(0, 5).join(", ");
    said.push(`last removal ${done.removedAt}: ${done.removed.length} (${shown}${done.removed.length > 5 ? ", …" : ""})`, `freed ${sizeWords(done.freed ?? 0)}`);
  }
  if (done?.failed?.length) said.push(`warning: clean-up failed, it is tried again at the next merge: ${done.failed.join("; ")}`);
  const merged = mergedTickets(config, state);
  const held = new Set(done?.held);
  for (const one of held) said.push(`held, has commits the merge did not take: ${one}`);
  const age = (at) => `${Math.max(0, Math.floor((state.now().getTime() - at) / DAY))} days old`;
  for (const branch of localBranches(config)) if (!merged.has(ownerOf(branch.name)) && !held.has(`branch ${branch.name}`)) said.push(`held, not merged: branch ${branch.name}, ${age(branch.at)}`);
  for (const one of done?.unmerged ?? []) said.push(`held, not merged: ${one}`);
  for (const stash of stashes(config)) if (!merged.has(stash.ticket)) said.push(`held, not merged: stash "${stash.name}", ${age(stash.at)}`);
  for (const [id, entry] of Object.entries(state.tickets)) {
    if (entry.status === "blocked") said.push(`stuck: ${id}, ${sizeWords(ticketBytes(config, state, id))} on disk, only you can delete it: orchestrator.mjs cancel ${id} --repo ${config.repo}`);
  }
  if (done?.usage?.length) said.push("takes the most:", ...done.usage.slice(0, 5).map(({ name, bytes }) => `  ${name}: ${sizeWords(bytes)}`));
  return said;
}
