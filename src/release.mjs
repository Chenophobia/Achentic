import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { answers } from "./copies.mjs";
import { cloneOf, fetched, git, quiet } from "./git.mjs";
import { cleanEnv, run, sleep, tail } from "./run.mjs";
import { Refused } from "./hub.mjs";

const HEADINGS = [["new", "New"], ["improved", "Improved"], ["fixed", "Fixed"]];
const LEVELS = { big: 0, new: 1, fix: 2 };
const WITHIN_MINUTES = 10;

export function nextVersion(last, level) {
  if (!last) return "1.0.0";
  const at = LEVELS[level];
  return last.split(".").map(Number).map((number, place) => (place < at ? number : place === at ? number + 1 : 0)).join(".");
}

export const notesOf = (requests, also = []) => [...HEADINGS, ["also", "Also in it"]].flatMap(([kind, title]) => {
  const lines = requests.filter((one) => kind === "also" ? !HEADINGS.some(([name]) => name === one.kind) : one.kind === kind).map((one) => `- ${one.title}${one.pull ? ` (#${one.pull})` : ""}`);
  if (kind === "also") lines.push(...also.map((title) => `- ${title}`));
  return lines.length > 0 ? [`## ${title}\n\n${lines.join("\n")}`] : [];
}).join("\n\n") || "Small changes.";

export function createReleases({ home, hub, github, copies, alerts, log = () => {}, everyMs = 2_000 }) {
  const { releases } = hub.store;
  const busy = new Map();
  const also = new Map();
  const next = new Map();
  const recordOf = (id) => (releases.value[id] ??= { list: [], held: [] });
  const liveOf = (id) => recordOf(id).list.findLast((one) => one.status === "live");

  async function command([file, ...args], more, project, minutes) {
    const outcome = await run(file, [...args, ...more], { cwd: home, env: cleanEnv({}, project.live.env ?? []), timeoutMs: minutes * 60_000, watch: join(home, "running", `release-${project.id}.json`) });
    if (outcome.code !== 0) throw new Error(outcome.timedOut ? `it did not end within ${minutes} minutes` : tail(outcome.stderr || outcome.stdout, 12) || `it ended with ${outcome.code}`);
    return outcome.stdout.trim();
  }

  const runs = async (project) => (await command(project.live.commit, [], project, 1).catch(() => "")).split(/\s/).at(-1);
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
    await Promise.all([
      lastTag(clone, project.id),
      others(project, clone, `refs/remotes/origin/${project.base}`).then((titles) => also.set(project.id, titles)),
    ]);
  }

  async function lastTag(clone, id) {
    const tag = (await git(clone, "tag", "--list", "v*", "--sort=-v:refname")).split("\n").find((name) => /^v\d+\.\d+\.\d+$/.test(name))?.slice(1);
    next.set(id, Object.fromEntries(Object.keys(LEVELS).map((level) => [level, nextVersion(tag, level)])));
    return tag;
  }

  async function plan(id) {
    const project = hub.project(id);
    if (!project.live) throw new Refused(`${project.name} has no live app set up here`);
    const clone = await cloneOf(home, project);
    await fetched(clone);
    const commit = project.copy ? copies.commitOf(id) : await copies.newest(project);
    if (!commit) throw new Refused("The test copy is not running, so nobody could look at it. Nothing was released.");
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
    const outcome = await hub.askCheck({ project: project.id, title: "Look at the small changes before the release", text: quick.map((one) => `- ${one.id}: ${one.title}\n  ${one.summary ?? ""}`).join("\n"), job: true, commit, from });
    if (!outcome.ok) {
      if (outcome.broken) throw new Error(`The check before the release could not be done: ${outcome.problem}`);
      const fix = hub.add({ project: project.id, by: "Achentic", kind: "fixed", title: "Repair what the check before the release found", text: `The checker looked at the small changes together before a release and found this problem:\n\n${outcome.problem}` });
      throw new Error(`The checker found a problem, so nothing was released. ${fix.id} repairs it:\n${outcome.problem}`);
    }
    for (const one of quick) hub.store.save(Object.assign(one, { checkedIn: commit }));
  }

  async function once(id, name, work) {
    if (busy.has(id)) throw new Refused(`${name}: ${busy.get(id)}`);
    busy.set(id, "A release is being prepared");
    try {
      return await work();
    } finally {
      busy.delete(id);
    }
  }

  const release = (id, { level = "new", withHeld = false, expected, from } = {}) => once(id, hub.project(id).name, async () => {
    if (!Object.hasOwn(LEVELS, level)) throw new Refused("A release is new, fix or big");
    const { project, clone, commit, fresh, held } = await plan(id);
    if (held.length > 0 && !withHeld) throw new Refused(`These were taken back and are still in the code: ${held.map((one) => `${one.id} ${one.title}`).join("; ")}. Say yes to them, or let them be repaired first.`);
    const requests = [...fresh, ...held];
    const before = liveOf(id);
    if (same(before?.commit, commit)) throw new Refused("Everything that is merged is live already");
    const changed = () => new Refused("The next version changed. Close this question and open Release again.");
    if (expected !== undefined && expected !== nextVersion(await lastTag(clone, id), level)) throw changed();
    mkdirSync(join(home, "running"), { recursive: true });
    await check(project, clone, commit, requests);
    const last = await lastTag(clone, id);
    const version = nextVersion(last, level);
    if (expected !== undefined && expected !== version) throw changed();
    const old = before ?? { version: last ?? "", commit: await runs(project) };
    if (project.live.backup) {
      busy.set(id, "Saving the live app's data");
      await command(project.live.backup, [version, commit], project, WITHIN_MINUTES).catch((error) => {
        throw new Error(`The backup failed, so nothing was released: ${error.message}`);
      });
    }
    const notes = notesOf(requests, await others(project, clone, commit));
    const record = { version, commit, at: Date.now(), status: "starting", notes, requests: requests.map((one) => one.id) };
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
      } catch (worse) {
        back = `The version before it did not start either: ${worse.message}`;
      }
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

  const back = (id, { from } = {}) => once(id, hub.project(id).name, async () => {
    const project = hub.project(id);
    const { list, held } = recordOf(id);
    const now = liveOf(id);
    const before = list.slice(0, list.indexOf(now)).findLast((one) => one.status === "live");
    if (!project.live || !now || !before) throw new Refused("There is no version before this one that Achentic knows");
    mkdirSync(join(home, "running"), { recursive: true });
    busy.set(id, `Going back to version ${before.version}`);
    await put(project, before.version, before.commit);
    now.status = "taken back";
    for (const one of now.requests.map((name) => hub.store.requests.get(name)).filter(Boolean)) {
      one.version = undefined;
      hub.store.step(one, { who: "You", what: `Took version ${now.version} back`, from });
      held.push(one.id);
    }
    releases.save();
    await look(project).catch((error) => log(error.message));
    if (project.repo) await github.settle(project, `v${before.version}`, { make_latest: "true" }).catch((problem) => log(problem.message));
    await alerts.send(project, { title: `Live again: ${project.name} ${before.version}`, text: `Version ${now.version} was taken back.`, colour: "amber", links: { "Open the app": project.live.url } }).catch((problem) => log(problem.message));
    return before;
  });

  return { release, back, look, also, waiting, liveOf, recordOf, busy, next };
}
