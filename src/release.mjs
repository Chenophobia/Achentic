import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { isReleaseKind, RELEASE_KINDS } from "../page/releases.mjs";
import { answers } from "./copies.mjs";
import { removeAll, writeJson } from "./files.mjs";
import { cloneOf, commitAt, dropTree, fetched, git, quiet } from "./git.mjs";
import { cleanEnv, run, sleep, tail } from "./run.mjs";
import { Refused } from "./hub.mjs";
import { launch, readyWithin, treeFor } from "./supervise.mjs";
import { shortWords } from "./tldr.mjs";

export const SELF = "achentic";
export const canRelease = ({ id, live }) => Boolean(id === SELF ? live : live?.deploy?.length);
export const SELF_PROJECT = { name: "Achentic", key: "ACH", repo: "Chenophobia/Achentic", base: "master" };
const TESTS = ["--test", "--test-timeout=150000", "test/*.test.mjs"];
const VALID_VERSION = /^\d+\.\d+\.\d+$/;
const LEVELS = { big: 0, new: 1, fix: 2 };
const WITHIN_MINUTES = 10;

export function nextVersion(last, level) {
  if (!last) return "1.0.0";
  const at = LEVELS[level];
  return last.split(".").map(Number).map((number, place) => (place < at ? number : place === at ? number + 1 : 0)).join(".");
}

const ticketLine = (one) => {
  const tldr = one.builtTldr ?? one.tldr;
  return `- ${one.title}${one.pull ? ` (#${one.pull})` : ""}${tldr && tldr !== one.title ? ` — ${tldr}` : ""}`;
};
const removedLine = (one) => ticketLine({ ...one, builtTldr: one.removed });

export const notesOf = (requests, also = []) => [...RELEASE_KINDS, ["also", "Also in it"]].flatMap(([kind, title]) => {
  const lines = requests.filter((one) => kind === "also" ? !isReleaseKind(one.kind) : one.kind === kind).map(ticketLine);
  if (kind === "removed") lines.push(...requests.filter((one) => one.removed && one.kind !== "removed").map(removedLine));
  if (kind === "also") lines.push(...also.map((title) => `- ${title}`));
  return lines.length > 0 ? [`## ${title}\n\n${lines.join("\n")}`] : [];
}).join("\n\n") || "Small changes.";

export async function versionTree(home, clone, commit) {
  const tree = treeFor(home, commit);
  if (existsSync(tree) && (await commitAt(tree, "HEAD")) === commit) return tree;
  mkdirSync(join(home, "versions"), { recursive: true });
  try {
    await git(clone, "worktree", "add", "-q", "--detach", tree, commit);
  } catch (error) {
    await dropTree(clone, tree);
    throw error;
  }
  return tree;
}

async function rehearse(home, clone, target) {
  mkdirSync(join(home, "versions"), { recursive: true });
  const folder = mkdtempSync(join(home, "versions", "smoke-"));
  const tree = join(folder, "code");
  const data = join(folder, "data");
  try {
    await git(clone, "worktree", "add", "-q", "--detach", tree, target.commit);
    const tests = await run(process.execPath, TESTS, { cwd: tree, env: cleanEnv({ ACHENTIC_AGENT: "1" }), timeoutMs: 15 * 60_000 });
    if (tests.code !== 0 || tests.timedOut) {
      const failures = tests.stdout.split("\n").filter((line) => line.startsWith("not ok"));
      throw new Error(tests.timedOut ? "The tests took too long." : `The tests failed: ${failures.join(", ") || tail(tests.stderr || tests.stdout, 12)}`);
    }
    writeJson(join(data, "requests", "ACH-1.json"), { id: "ACH-1", project: SELF, title: "Try a sample request", status: "queued", created: Date.now() });
    const child = launch(join(tree, "achentic.mjs"), "smoke", cleanEnv({ ACHENTIC_AGENT: "1", ACHENTIC_HUB_HOME: data, ACHENTIC_RUNNING: JSON.stringify(target) }), true);
    const result = await readyWithin(child, target.commit, 60_000);
    child.child.kill("SIGKILL");
    await child.alive;
    if (result !== true) throw new Error(`The trial start failed: ${result}.`);
  } catch (error) {
    throw new Error(`The version was not switched. ${error.message}`);
  } finally {
    await dropTree(clone, tree);
    removeAll(folder);
  }
}

export function createReleases({ home, hub, github, copies, alerts, self, drain, log = () => {}, everyMs = 2_000 }) {
  const { releases } = hub.store;
  const busy = new Map();
  const also = new Map();
  const next = new Map();
  const recordOf = (id) => (releases.value[id] ??= { list: [], held: [] });
  const liveOf = (id) => releases.value[id]?.list.findLast((one) => one.status === "live");

  async function correctNotes(before, one) {
    const project = hub.project(one.project);
    const records = recordOf(one.project).list.filter((record) => record.requests?.includes(one.id) && record.notes);
    if (!records.length) return;
    for (const record of records) {
      const previous = ticketLine(before);
      const legacy = ticketLine({ title: before.title, pull: before.pull });
      record.notes = record.notes.split("\n").map((line) => {
        if (before.removed && line === removedLine(before)) return removedLine(one);
        return [previous, legacy].includes(line) ? ticketLine(one) : line;
      }).join("\n");
    }
    releases.save();
    if (project.repo && !(self && one.project === SELF)) {
      for (const record of records) await github.settle(project, `v${record.version}`, { body: record.notes });
    }
  }

  async function command([file, ...args], more, project, minutes) {
    const running = join(home, "running");
    mkdirSync(running, { recursive: true });
    const cwd = mkdtempSync(join(running, "release-"));
    try {
      const outcome = await run(file, [...args, ...more], { cwd, env: cleanEnv({}, project.live.env ?? []), timeoutMs: minutes * 60_000, watch: `${cwd}.json` });
      if (outcome.code !== 0) throw new Error(outcome.timedOut ? `it did not end within ${minutes} minutes` : tail(outcome.stderr || outcome.stdout, 12) || `it ended with ${outcome.code}`);
      return outcome.stdout.trim();
    } finally {
      removeAll(cwd);
    }
  }

  const runs = async (project, watching = false) => (await command(project.live.commit, [], project, watching ? 1 / 6 : 1).catch(() => "")).split(/\s/).at(-1);
  const same = (one, other) => one && other && (one.startsWith(other) || other.startsWith(one));

  async function put(project, version, commit) {
    const minutes = project.live.liveWithinMinutes ?? WITHIN_MINUTES;
    const deadline = Date.now() + minutes * 60_000;
    await command(project.live.deploy, [version, commit], project, minutes);
    for (;;) {
      const now = await runs(project);
      if (same(now, commit) && (await answers(project.live.url, 10_000))) return;
      if (Date.now() > deadline) throw new Error(same(now, commit) ? `${project.live.url} does not answer` : `the live app still runs ${now.slice(0, 7) || "something it does not name"}`);
      await sleep(everyMs);
    }
  }

  function waiting(id) {
    const { held } = recordOf(id);
    const all = hub.store.all().filter((one) => one.project === id && one.status === "merged" && !one.job && !one.version);
    return { fresh: all.filter((one) => !held.includes(one.id)), held: all.filter((one) => held.includes(one.id)) };
  }

  async function markInstalled(clone) {
    const installed = recordOf(SELF).list[0];
    const { fresh } = waiting(SELF);
    if (!installed || !fresh.length) return;
    const history = await quiet(clone, "rev-list", installed.commit);
    if (!history) return;
    const commits = new Set(history.split("\n"));
    for (const one of fresh) {
      if (commits.has(one.commit) && !one.version) hub.store.save(Object.assign(one, { version: installed.version }));
    }
  }

  async function others(project, clone, commit) {
    const from = liveOf(project.id)?.commit ?? (await runs(project));
    const lines = from && (await quiet(clone, "log", "--first-parent", "--format=%H %s", `${from}..${commit}`));
    const known = new Set(hub.store.all().map((one) => one.commit));
    return (lines || "").split("\n").filter((line) => line && !known.has(line.split(" ")[0])).map((line) => line.slice(line.indexOf(" ") + 1));
  }

  async function look(project) {
    if (!project.live) return;
    const clone = await cloneOf(home, project);
    await fetched(clone);
    if (self && project.id === SELF) await markInstalled(clone);
    await Promise.all([
      lastVersion(clone, project.id),
      others(project, clone, `refs/remotes/origin/${project.base}`).then((titles) => also.set(project.id, titles)),
    ]);
  }

  async function lastVersion(clone, id) {
    const tag = (await git(clone, "tag", "--list", "v*", "--sort=-v:refname")).split("\n").map((name) => name.slice(1)).find((name) => VALID_VERSION.test(name));
    const last = self && id === SELF
      ? [tag, ...recordOf(id).list.map((one) => one.version)].filter((one) => VALID_VERSION.test(one ?? "")).sort((a, b) => b.localeCompare(a, "en", { numeric: true }))[0]
      : tag;
    next.set(id, Object.fromEntries(Object.keys(LEVELS).map((level) => [level, nextVersion(last, level)])));
    return last;
  }

  async function plan(id) {
    const project = hub.project(id);
    if (!canRelease(project)) throw new Refused(`${project.name} has no live app set up here`);
    const clone = await cloneOf(home, project);
    await fetched(clone);
    const own = self && id === SELF;
    const commit = own ? await commitAt(clone, `refs/remotes/origin/${project.base}`) : project.copy ? copies.commitOf(id) : await copies.newest(project);
    if (!commit) throw new Refused(own ? `Achentic's ${project.base} branch was not found. Nothing was released.` : "The test copy is not running, so nobody could look at it. Nothing was released.");
    if (own) await markInstalled(clone);
    const inside = async (one) => one.commit && (await quiet(clone, "merge-base", "--is-ancestor", one.commit, commit)) !== undefined;
    const { fresh, held } = waiting(id);
    const pick = async (list) => (await Promise.all(list.map(async (one) => ((await inside(one)) ? one : undefined)))).filter(Boolean);
    return { project, clone, commit, fresh: await pick(fresh), held: await pick(held) };
  }

  async function check(project, clone, commit, requests) {
    const quick = requests.filter((one) => one.lane === "fast" && !one.checkedIn);
    if (quick.length === 0) return;
    const from = liveOf(project.id)?.commit ?? (await git(clone, "rev-parse", `${quick.toSorted((a, b) => a.mergedAt - b.mergedAt)[0].commit}^`));
    busy.set(project.id, "The checker looks at the small changes");
    const outcome = await hub.askCheck({ project: project.id, title: "Look at the small changes before the release", text: quick.map((one) => `- ${one.id}: ${one.title} (${one.kind})\n  ${one.builtTldr ?? one.tldr ?? ""}${one.removed ? `\n  Already recorded as removed: ${one.removed}` : ""}\n  ${one.summary ?? ""}`).join("\n"), job: true, commit, from });
    if (!outcome.ok) {
      if (outcome.broken) throw new Error(`The check before the release could not be done: ${outcome.problem}`);
      const fix = hub.add({ project: project.id, by: "Achentic", kind: "fixed", title: "Repair what the check before the release found", text: `The checker looked at the small changes together before a release and found this problem:\n\n${outcome.problem}` });
      throw new Error(`The checker found a problem, so nothing was released. ${fix.id} repairs it:\n${outcome.problem}`);
    }
    for (const one of quick) {
      const removed = shortWords(outcome.removals?.[one.id], 1);
      hub.store.save(Object.assign(one, { checkedIn: commit, ...(removed && { removed }) }));
    }
  }

  async function once(id, name, work) {
    if (self?.switching()) throw new Refused("Achentic is restarting.");
    if (busy.has(id)) throw new Refused(`${name}: ${busy.get(id)}`);
    busy.set(id, "A release is being prepared");
    try {
      return await work();
    } finally {
      busy.delete(id);
    }
  }

  function switchTo(change) {
    if (busy.size > 1) throw new Refused("Wait for the other app's release to finish.");
    busy.set(SELF, "Achentic is getting ready to restart");
    return drain(() => self.change(change));
  }

  function takeBack(book, taken, from) {
    if (taken.status === "taken back") return;
    for (const id of taken.requests ?? []) {
      const one = hub.store.requests.get(id);
      if (one?.version === taken.version) {
        one.version = undefined;
        hub.store.step(one, { who: "You", what: `Took version ${taken.version} back`, from });
      }
      if (!book.held.includes(id)) book.held.push(id);
    }
    taken.status = "taken back";
    taken.backFrom = from;
  }

  function recover({ current, result }) {
    const book = recordOf(SELF);
    if (!book.list.length) {
      book.list.push({ ...current, at: Date.now(), status: "live", notes: "Installed version.", requests: [] });
      releases.save();
    }
    if (!result?.record && !result?.back) return;
    if (result.why) {
      if (result.record && !book.list.some((one) => one.version === result.record.version)) {
        book.list.push({ ...result.record, status: "failed", why: result.why, previousRestarted: true });
        releases.save();
      }
      return;
    }
    if (result.back) {
      takeBack(book, book.list.find((one) => one.version === result.back), result.from);
    } else {
      const record = result.record;
      if (book.list.some((one) => one.version === record.version)) return;
      for (const id of record.requests) {
        const one = hub.store.requests.get(id);
        if (one && one.version !== record.version) {
          one.version = record.version;
          hub.store.step(one, { who: "You", what: `Released in version ${record.version}`, from: result.from });
        }
      }
      book.held = book.held.filter((id) => !record.requests.includes(id));
      book.list.push({ ...record, from: result.from, status: "live" });
    }
    releases.save();
  }

  const release = (id, { level = "new", withHeld = false, expected, from } = {}) => once(id, hub.project(id).name, async () => {
    if (!Object.hasOwn(LEVELS, level)) throw new Refused("A release is new, fix or big");
    const { project, clone, commit, fresh, held } = await plan(id);
    if (held.length > 0 && !withHeld) throw new Refused(`These were taken back and are still in the code: ${held.map((one) => `${one.id} ${one.title}`).join("; ")}. Say yes to them, or let them be repaired first.`);
    const requests = [...fresh, ...held];
    const before = liveOf(id);
    if (same(before?.commit, commit)) throw new Refused("Everything that is merged is live already");
    const changed = () => new Refused("The next version changed. Close this question and open Release again.");
    if (expected !== undefined && expected !== nextVersion(await lastVersion(clone, id), level)) throw changed();
    const own = self && id === SELF;
    if (!own) await check(project, clone, commit, requests);
    const last = await lastVersion(clone, id);
    const version = nextVersion(last, level);
    if (expected !== undefined && expected !== version) throw changed();
    if (own) {
      const target = { version, commit };
      busy.set(id, "Tests and starts the new version on this computer");
      await rehearse(home, clone, target);
      await check(project, clone, commit, requests);
      if (expected !== undefined && expected !== nextVersion(await lastVersion(clone, id), level)) throw changed();
      await versionTree(home, clone, commit);
      const record = { ...target, at: Date.now(), from, notes: notesOf(requests, await others(project, clone, commit)), requests: requests.map((one) => one.id) };
      await switchTo({ target, record, from });
      return record;
    }
    const old = before ?? { version: last ?? "", commit: await runs(project) };
    if (project.live.backup) {
      busy.set(id, "Saving the live app's data");
      await command(project.live.backup, [version, commit], project, WITHIN_MINUTES).catch((error) => {
        throw new Error(`The backup failed, so nothing was released: ${error.message}`);
      });
    }
    const notes = notesOf(requests, await others(project, clone, commit));
    const record = { version, commit, at: Date.now(), from, status: "starting", notes, requests: requests.map((one) => one.id) };
    if (project.repo) await github.publish(project, { tag: `v${version}`, commit, name: `${project.name} ${version}`, notes });
    recordOf(id).list.push(record);
    releases.save();
    busy.set(id, `Version ${version} is being started`);
    try {
      await put(project, version, commit);
    } catch (error) {
      record.status = "failed";
      record.why = error.message;
      releases.save();
      await look(project).catch((problem) => log(problem.message));
      let back = "The version before it runs again.";
      try {
        await put(project, old.version, old.commit);
        record.previousRestarted = true;
      } catch (worse) {
        record.previousRestarted = false;
        back = `The version before it did not start either: ${worse.message}`;
      }
      releases.save();
      if (project.repo) await github.settle(project, `v${version}`, { name: `${project.name} ${version} (did not start)` }).catch((problem) => log(problem.message));
      await alerts.send(project, { title: `Did not start: ${project.name} ${version}`, text: `${back}\n${error.message}`, colour: "red" }).catch((problem) => log(problem.message));
      throw new Error(`Version ${version} did not start. ${back}\n${error.message}`);
    }
    record.status = "live";
    for (const one of requests) {
      one.version = version;
      hub.store.step(one, { who: "You", what: `Released in version ${version}`, from });
    }
    recordOf(id).held = recordOf(id).held.filter((name) => !record.requests.includes(name));
    releases.save();
    await look(project).catch((error) => log(error.message));
    if (project.repo) await github.settle(project, `v${version}`, { prerelease: false, make_latest: "true" }).catch((problem) => log(problem.message));
    await alerts.send(project, { title: `New version: ${project.name} ${version}`, text: notes, colour: "blue", facts: { Before: old?.version, Changes: requests.length }, links: { "Open the app": project.live.url, "Release notes": project.repo && `https://github.com/${project.repo}/releases/tag/v${version}` } }).catch((problem) => log(problem.message));
    return record;
  });

  const back = (id, { from, expected } = {}) => once(id, hub.project(id).name, async () => {
    const project = hub.project(id);
    const book = recordOf(id);
    const { list } = book;
    const now = liveOf(id);
    const before = list.slice(0, list.indexOf(now)).findLast((one) => one.status === "live");
    if (!canRelease(project) || !now || !before) throw new Refused("There is no version before this one that Achentic knows");
    if (expected !== undefined && before.version !== expected) throw new Refused("The previous version changed. Close this card and open it again.");
    if (self && id === SELF) {
      const target = { version: before.version, commit: before.commit };
      const clone = await cloneOf(home, project);
      await fetched(clone);
      busy.set(id, `Tests and starts version ${before.version} on this computer`);
      await rehearse(home, clone, target);
      await versionTree(home, clone, target.commit);
      await switchTo({ target, back: now.version, from });
      return before;
    }
    busy.set(id, `Going back to version ${before.version}`);
    await put(project, before.version, before.commit);
    takeBack(book, now, from);
    releases.save();
    await look(project).catch((error) => log(error.message));
    if (project.repo) await github.settle(project, `v${before.version}`, { make_latest: "true" }).catch((problem) => log(problem.message));
    await alerts.send(project, { title: `Live again: ${project.name} ${before.version}`, text: `Version ${now.version} was taken back.`, colour: "amber", links: { "Open the app": project.live.url } }).catch((problem) => log(problem.message));
    return before;
  });

  return { release, back, look, also, waiting, liveOf, recordOf, busy, next, recover, runs, correctNotes };
}
