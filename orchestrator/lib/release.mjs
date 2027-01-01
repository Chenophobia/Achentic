import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { checkLine, runLine, setupLine } from "./check.mjs";
import { carryChangelog, onlyRecords } from "./closing.mjs";
import { answers, developmentSettings, developmentStatus } from "./development.mjs";
import { gh } from "./gh.mjs";
import { changedFiles, contains, dropCheckout, git, gitRemote, isUnder, quietGit, quietGitRemote, realOf, repoTitle, run, tail } from "./proc.mjs";
import { guardPush } from "./security.mjs";
import { writeShared } from "./shareable.mjs";
import { openState } from "./state.mjs";
import { tidy } from "./tidy.mjs";
import {
  bumpSemver,
  directBetween,
  formatSemver,
  githubOrigin,
  goingBack,
  askLive,
  listed,
  loadLiveConfig,
  readReleases,
  repoWebUrl,
  runningCommit,
  sameCommit,
  ticketsAt,
  ticketsBetween,
  versionTags,
  waitingSince,
  writeReleases,
  described,
} from "./versions.mjs";
import { LOG, hasMoved, logAt, show, withEntries } from "../../sensors/lib/log.mjs";
import { deliver, notedEntries, notesAway, queueRecord } from "../../sensors/lib/notes.mjs";

const CHANGELOG = "CHANGELOG.md";
const GROUPS = [["new", "New"], ["improved", "Improved"], ["fixed", "Fixed"]];
const LIVE_WITHIN_MINUTES = 10;
const LEVELS = { "--fix": "fix", "--big": "big" };
const PROGRESS = [
  /^(?:\S )?(?:Container|Network|Volume|Image) \S+ +(?:Creating|Created|Starting|Started|Stopping|Stopped|Removing|Removed|Recreate|Recreated|Running|Waiting|Healthy|Pulling|Pulled|Building|Built)(?: +[\d.]+s)?$/,
  /^(?:\S )?\S+ +(?:Pulling|Pulled|Building|Built)(?: +[\d.]+s)?$/,
  /^(?:Pulling|Stopping|Starting|Creating|Recreating|Removing|Building) \S+ +\.\.\.(?: done)?$/,
  /^[0-9a-f]+:? +(?:Pulling fs layer|Pull complete|Download complete|Downloading|Extracting|Verifying Checksum|Waiting|Already exists|Layer already exists|Preparing|Pushing|Pushed)\b/,
  /^(?:\[\+\] |(?:#\d+|=>) (?:\[|DONE\b|CACHED\b|sha256:|resolve |transferring |extracting |exporting |writing |naming ))/,
  /^(?:Status: (?:Downloaded|Image is up to date)|Digest: sha256:|Using default tag: |\S+: Pulling from )/,
  /^(?:remote: )?(?:(?:Enumerating|Counting|Compressing|Receiving|Resolving|Writing|Unpacking) (?:objects|deltas)\b|Updating files:|Total \d)/,
  /^(?:(?:From|To) \S+$|[*=t-] \[[^\]]+\]|\+? ?[0-9a-f]{7,}\.\.\.?[0-9a-f]{7,} )/,
  /^(?:HEAD is now at |Previous HEAD position was |Switched to (?:a new )?branch |Already (?:up to date|on )|Updating [0-9a-f]+\.\.|Fast-forward$)/,
  /^(?:(?:create|delete) mode \d{6} |mode change \d{6} => \d{6} |(?:rename|copy) .+ \(\d+%\)$)/,
  /^(?:\d+ files? changed(?:, \d+ (?:insertions?\(\+\)|deletions?\(-\)))*|.+\s\|\s+(?:\d+ [+-]+|0|Bin(?: \d+ -> \d+ bytes)?))$/,
  /^\* branch +\S+ +-> FETCH_HEAD$/,
  /^\[?[=># -]*\]? *\d+(?:\.\d+)?%$/,
];
const ADVICE = /^Note: (?:switching to|checking out) [\s\S]*?advice\.detachedHead to false$/gm;
const WRONG = /error|fatal|fail|cannot|could not|unable|denied|refus|unauthorized|forbidden|invalid|not found|no such|timed out|rejected/i;
export const RELEASE_USAGE = "release [--fix|--big] [--only <ticket-id>...] [--with-taken-back] [--dry-run] | release --back";

export function releaseArgs(args) {
  const asked = { level: "feature", only: [], dryRun: false, back: false, withTakenBack: false };
  const rest = [...args];
  while (rest.length > 0) {
    const flag = rest.shift();
    if (LEVELS[flag] && asked.level === "feature") asked.level = LEVELS[flag];
    else if (flag === "--dry-run") asked.dryRun = true;
    else if (flag === "--back") asked.back = true;
    else if (flag === "--with-taken-back") asked.withTakenBack = true;
    else if (flag === "--only") {
      while (rest.length > 0 && !rest[0].startsWith("--")) asked.only.push(...rest.shift().split(",").filter(Boolean));
      if (asked.only.length === 0) throw new Error(`--only needs a ticket id. usage: ${RELEASE_USAGE}`);
    } else throw new Error(`release does not take ${flag} here. usage: ${RELEASE_USAGE}`);
  }
  if (asked.back && args.length > 1) throw new Error(`--back stands alone. usage: ${RELEASE_USAGE}`);
  return asked;
}

const short = (commit) => commit.slice(0, 7);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function project(config) {
  const live = loadLiveConfig(config.home);
  if (live.problem) throw new Error(`${live.problem}; nothing was released`);
  const { repo, base } = config;
  let github;
  const hasOrigin = quietGit(repo, "config", "--get", "remote.origin.url") !== undefined;
  if (live.push !== false && githubOrigin(repo) && (await gitRemote(repo, "ls-remote", "--heads", "origin", base)) !== "") {
    await gitRemote(repo, "fetch", "-q", "--tags", "origin", base);
    github = repoWebUrl(githubOrigin(repo));
  } else if (hasOrigin) await quietGitRemote(repo, "fetch", "-q", "--tags", "origin");
  const tip = git(repo, "rev-parse", "--verify", `${github ? `origin/${base}` : base}^{commit}`);
  return { live, github, tip, name: live.name ?? repoTitle(repo, "app"), versions: versionTags(repo), records: readReleases(config.home) };
}

const putBack = (now) => ({ version: now.version?.version ?? "", commit: now.commit });
const named = (one) => one.version || short(one.commit);

function notesFor(changes, direct, compare) {
  const groups = [false, true].flatMap((again) => GROUPS.flatMap(([change, heading]) => {
    const lines = changes.filter((one) => one.change === change && one.takenBack === again).map((one) => `- ${one.sentence} (${[one.id, one.pr && `#${one.pr}`].filter(Boolean).join(", ")})`);
    return lines.length > 0 ? [`## ${heading}${again ? ", live again" : ""}\n\n${lines.join("\n")}`] : [];
  }));
  if (direct.length > 0) groups.push(`## Also changed\n\n${direct.map((one) => `- ${one.title} (#${one.number})`).join("\n")}`);
  if (groups.length === 0) groups.push("No ticket is in this version.");
  return [...groups, ...(compare ? [`**All changes:** ${compare}`] : [])].join("\n\n");
}

function said(output) {
  const lines = output.replace(ADVICE, "").split(/[\r\n]+/).map((line) => line.trim()).filter((line) => line && !PROGRESS.some((shape) => shape.test(line)));
  const wrong = lines.flatMap((line, at) => (WRONG.test(line) ? [at] : [])).slice(-3);
  return lines.filter((_, at) => at >= lines.length - 3 || wrong.includes(at));
}

async function putLive(config, live, version, commit) {
  const minutes = live.liveWithinMinutes ?? LIVE_WITHIN_MINUTES;
  const deadline = Date.now() + minutes * 60_000;
  const outcome = await run(live.deploy[0], [...live.deploy.slice(1), version, commit], { cwd: config.home, timeoutMs: minutes * 60_000 });
  if (outcome.timedOut) return `the command that puts it live did not end within ${minutes} minutes`;
  if (outcome.code !== 0) return [`the command that puts it live exited ${outcome.code}`, [...said(outcome.stdout), ...said(outcome.stderr)].join("; ")].filter(Boolean).join(": ");
  for (;;) {
    const running = await runningCommit(live, run);
    const released = sameCommit(commit, running);
    if (released && (await answers(live.url))) return undefined;
    if (Date.now() >= deadline) {
      return released ? `${live.url} did not answer within ${minutes} minutes` : `after ${minutes} minutes the app runs ${running ?? "a commit it does not name"}, not ${short(commit)}`;
    }
    await sleep(config.livePollMs);
  }
}

async function backUp(config, live, version, commit) {
  if (!live.backup) return;
  const outcome = await run(live.backup[0], [...live.backup.slice(1), version, commit], { cwd: config.home, timeoutMs: (live.liveWithinMinutes ?? LIVE_WITHIN_MINUTES) * 60_000 });
  if (outcome.code !== 0 || outcome.timedOut) {
    throw new Error(`the backup ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}, so nothing was released:\n${tail(outcome.stderr || outcome.stdout, 10)}`);
  }
}

function noteRelease(config, tag, notes) {
  if (hasMoved(config.repo)) queueRecord(config.home, `release-${tag}`, { files: { [`releases/${tag}.md`]: `${notes}\n` }, message: `${basename(config.home)}: notes of ${tag}` });
}

export function releaseList(home) {
  const { releases } = readReleases(home);
  if (releases.length === 0) return undefined;
  const line = (one) => `- [${one.version}](v${one.version}.md) · ${one.at.slice(0, 10)} · ${one.status} · ${one.changes.map((id) => `[${id}](../tickets/${id}.md)`).join(", ") || "no tickets"}`;
  return `# Releases\n\nNewest first.\n\n${releases.toReversed().map(line).join("\n")}\n`;
}

async function keepReleaseList(config) {
  if (!hasMoved(config.repo)) return;
  const list = releaseList(config.home);
  if (list !== undefined) queueRecord(config.home, "releases", { files: { "releases/releases.md": list }, message: `${basename(config.home)}: the list of releases` });
  await deliver(config.home, stateOf(config), (name, item) => item.entry === undefined && item.later === undefined);
}

const stateOf = (config) => ({ dir: config.home, log: config.log ?? (() => {}) });

function writeNotes(config, tag, notes) {
  noteRelease(config, tag, notes);
  if (hasMoved(config.repo)) return `the notes folder, releases/${tag}.md`;
  mkdirSync(join(config.home, "releases"), { recursive: true });
  const file = join(config.home, "releases", `${tag}.md`);
  writeFileSync(file, `${notes}\n`);
  return file;
}

async function publishVersion(config, app, { tag, version, commit, notes }) {
  if (app.github) guardPush(config, commit);
  git(config.repo, "tag", tag, commit);
  if (!app.github) return writeNotes(config, tag, notes);
  noteRelease(config, tag, notes);
  try {
    await gitRemote(config.repo, "push", "-q", "origin", `refs/tags/${tag}`);
    const shown = app.live.deploy ? "--prerelease" : "--latest";
    return (await gh(config, ["release", "create", tag, "--target", commit, "--title", `${app.name} ${version}`, "--notes", notes, shown])).trim();
  } catch (error) {
    await quietGitRemote(config.repo, "push", "-q", "origin", "--delete", `refs/tags/${tag}`);
    git(config.repo, "tag", "-d", tag);
    throw error;
  }
}

async function editRelease(config, app, tag, notes, ...args) {
  if (!app.github) return notes === undefined ? undefined : writeNotes(config, tag, notes);
  if (notes !== undefined) noteRelease(config, tag, notes);
  try {
    await gh(config, ["release", "edit", tag, ...(notes === undefined ? [] : ["--notes", notes]), ...args]);
  } catch (error) {
    config.log(`release: GitHub was not updated for ${tag}: ${error.message}`);
  }
}

function addedEntries(repo, commit) {
  const before = new Set(logAt(repo, `${commit}^1`).map((entry) => entry.id));
  return logAt(repo, commit).filter((entry) => !before.has(entry.id));
}

function commitsFor(repo, from, tip, ids) {
  const waiting = new Set(ticketsBetween(repo, from, tip));
  const absent = ids.filter((id) => !waiting.has(id));
  if (absent.length > 0) throw new Error(`${absent.join(", ")} does not wait for a release; nothing was released`);
  const found = new Set();
  const picks = git(repo, "rev-list", "--reverse", "--first-parent", `${from}..${tip}`).split("\n").filter(Boolean).filter((commit) => {
    const carries = ticketsBetween(repo, `${commit}^1`, commit);
    const subject = git(repo, "log", "-1", "--format=%s", commit);
    const wanted = ids.filter((id) => carries.includes(id) || subject.startsWith(`${id}: decision log entry`));
    if (wanted.length === 0) return false;
    const others = carries.filter((id) => waiting.has(id) && !ids.includes(id));
    if (others.length > 0) throw new Error(`${wanted.join(", ")} cannot go alone: its commit also carries ${others.join(", ")}; nothing was released`);
    for (const id of wanted) found.add(id);
    return true;
  });
  const lost = ids.filter((id) => !found.has(id));
  if (lost.length > 0) throw new Error(`no commit on the base branch carries ${lost.join(", ")} by itself; nothing was released`);
  return picks;
}

function keepRecords(config, commit, before) {
  const { repo } = config;
  if (show(repo, `${commit}^1`, LOG) !== show(repo, commit, LOG)) {
    writeShared(config, LOG, withEntries(before.log, addedEntries(repo, commit)));
    git(repo, "add", LOG);
  }
  const [was, now] = [show(repo, `${commit}^1`, CHANGELOG), show(repo, commit, CHANGELOG)];
  if (was === now || now === undefined) return;
  const joined = before.changelog === undefined || was === undefined ? `${now}\n` : carryChangelog(`${was}\n`, `${now}\n`, `${before.changelog}\n`);
  if (joined === undefined) throw new Error(`${CHANGELOG} cannot be brought over`);
  writeFileSync(join(repo, CHANGELOG), joined);
  git(repo, "add", CHANGELOG);
}

function pick(config, commit) {
  const { repo } = config;
  const before = { log: show(repo, "HEAD", LOG), changelog: show(repo, "HEAD", CHANGELOG) };
  const merge = git(repo, "rev-list", "--parents", "-n", "1", commit).split(" ").length > 2;
  if (quietGit(repo, "cherry-pick", "-n", ...(merge ? ["-m", "1"] : []), commit) === undefined) {
    const conflicts = changedFiles(repo, "--diff-filter=U");
    const product = conflicts.filter((path) => !onlyRecords([path]));
    if (conflicts.length === 0 || product.length > 0) throw new Error(`it does not apply without the changes that wait (${product.join(", ") || "git could not apply it"})`);
    for (const path of conflicts.filter((one) => one !== LOG && one !== CHANGELOG)) {
      if (show(repo, commit, path) === undefined) git(repo, "rm", "-q", "-f", "--", path);
      else git(repo, "checkout", commit, "--", path);
    }
  }
  keepRecords(config, commit, before);
  git(repo, "commit", "-q", "--allow-empty", "-m", git(repo, "log", "-1", "--format=%s", commit));
}

async function provedAlone(config, from, picks, ids) {
  const tree = join(config.home, "release", "tree");
  if (existsSync(tree)) dropCheckout(config.repo, tree);
  git(config.repo, "worktree", "add", "-q", "--detach", tree, from);
  const local = { ...config, repo: tree };
  try {
    for (const commit of picks) pick(local, commit);
    const commit = git(tree, "rev-parse", "HEAD");
    for (const [label, line] of [["setting up its checkout", setupLine(local)], ["the gates", config.gates], ["the check", checkLine(local)]]) {
      if (!line) continue;
      config.log(`release: running ${label} (${line})`);
      const outcome = await runLine(local, line);
      if (outcome.code !== 0 || outcome.timedOut) {
        throw new Error(`${label} (${line}) ${outcome.timedOut ? "timed out" : `exited ${outcome.code}`}:\n${tail(outcome.stdout + outcome.stderr, 15)}`);
      }
    }
    return commit;
  } catch (error) {
    throw new Error(`${ids.join(", ")} cannot be released alone: ${error.message}\nNothing was released.`);
  } finally {
    dropCheckout(config.repo, tree);
  }
}

function refuseAgent(config) {
  if (process.env.ACHENTIC_AGENT && !isUnder(realOf(tmpdir()), realOf(config.repo))) {
    throw new Error("a ticket's builder or reviewer cannot release a real project; the owner asks a session of their own for a release");
  }
}

async function refuseDuringRun() {
  const { code, killedBy, timedOut, stderr } = await run("pgrep", ["-f", "orchestrator.mjs run"], { timeoutMs: 10_000 });
  const ended = timedOut || killedBy;
  if (code === 1 && !ended) return;
  if (code === 0 && !ended) throw new Error("a run is active on this machine; release Achentic once it ends");
  let why = [`pgrep exited ${code}`, stderr.trim()].filter(Boolean).join(": ");
  if (killedBy) why = `pgrep was ended by ${killedBy}`;
  if (timedOut) why = "pgrep timed out";
  throw new Error(`the check for an active run could not be made (${why}), so nothing was released`);
}

async function locked(config, work) {
  refuseAgent(config);
  const lock = openState(join(config.home, "release"));
  if (!lock.lock()) throw new Error("another release of this project is running; try again once it ends");
  try {
    if (existsSync(join(config.repo, "setup/bin/update-running-copy.sh"))) await refuseDuringRun();
    return await work();
  } finally {
    lock.unlock();
  }
}

function developed(config) {
  if (developmentSettings(config.home) === undefined) return undefined;
  const { up, commit, note } = developmentStatus(config.home);
  if (!up || !commit) throw new Error(`the development copy is not up${note ? ` (${note})` : ""}; nothing was released`);
  return commit;
}

async function worded(config, changes) {
  if (!hasMoved(config.repo)) return changes;
  const noted = await notedEntries(config.home);
  return changes.map((one) => (noted.has(one.id) ? { ...one, ...described(noted.get(one.id)) } : one));
}

async function planned(config, asked) {
  const app = await project(config);
  const now = await askLive(config.repo, config.home);
  const highest = app.versions[0];
  const version = formatSemver(highest ? bumpSemver(highest.semver, asked.level) : { major: 1, minor: 0, patch: 0 });
  const tag = `v${version}`;
  const held = developed(config);
  const taken = held ?? app.tip;
  const unpushed = app.github && !held ? ticketsBetween(config.repo, app.tip, config.base) : [];
  const late = held ? [...ticketsBetween(config.repo, held, app.tip), ...directBetween(config.repo, held, app.tip).map((one) => `#${one.number}`)] : [];
  const waits = [
    ...(unpushed.length > 0 ? [`merged in the clone but not on GitHub yet, so not in this version: ${unpushed.join(", ")}`] : []),
    ...(late.length > 0 ? [`merged but not running on the development copy yet, so not in this version: ${late.join(", ")}`] : []),
  ];
  const plan = { app, now, version, tag, waits, held, only: asked.only.length > 0 };
  const { base, start, changes: waiting } = waitingSince(config.repo, app.records, now.commit, taken);
  plan.start = start;
  plan.since = base?.version;
  plan.allTakenBack = waiting.filter((one) => one.takenBack).map((one) => one.id);
  plan.takenBack = waiting.filter((one) => one.takenBack && !asked.only.includes(one.id));
  let from = base?.tag;
  if (plan.only) {
    if (!start) throw new Error("there is no version yet to add to; release everything first");
    const unseen = asked.only.filter((id) => late.includes(id));
    if (unseen.length > 0) throw new Error(`${unseen.join(", ")} is not running on the development copy yet; nothing was released`);
    plan.picks = commitsFor(config.repo, start, taken, asked.only);
    plan.changes = waiting.filter((one) => asked.only.includes(one.id));
    from = app.versions.find((one) => one.commit === start)?.tag ?? start;
  } else {
    plan.commit = taken;
    plan.changes = waiting;
    const behind = held !== undefined && base !== undefined && contains(config.repo, taken, base.commit);
    plan.nothing = behind || (base !== undefined && waiting.length === 0 && onlyRecords(changedFiles(config.repo, base.commit, taken)));
  }
  plan.changes = await worded(config, plan.changes);
  plan.direct = plan.only ? [] : directBetween(config.repo, base?.commit, taken);
  plan.notes = notesFor(plan.changes, plan.direct, app.github && from ? `${app.github}/compare/${from}...${tag}` : undefined);
  return plan;
}

function nothingNew(plan) {
  const last = plan.since;
  const why = plan.held ? `the development copy has nothing newer than ${last}` : `nothing has been merged since ${last}`;
  return [`${why}; no version was made`, ...plan.waits];
}

async function dryRun(config, asked) {
  const plan = await planned(config, asked);
  if (plan.nothing) return nothingNew(plan);
  const from = plan.only ? `commit ${short(plan.start)} plus ${asked.only.join(", ")}` : `commit ${short(plan.commit)}`;
  const takenBack = plan.takenBack.length > 0 && !asked.withTakenBack ? [`taken back: ${listed(plan.takenBack)}. A full release needs --with-taken-back to bring them live again`] : [];
  return [`Version ${plan.version} from ${from} (dry run: nothing was changed)`, ...plan.waits, ...takenBack, "", plan.notes];
}

function remember(records, ids) {
  records.takenBack = [...new Set([...(records.takenBack ?? []), ...ids])];
}

function carried(config, records, commit) {
  const held = new Set(ticketsAt(config.repo, commit));
  records.takenBack = (records.takenBack ?? []).filter((id) => !held.has(id));
}

function settle(records, { version, commit }) {
  delete records.unknown;
  delete records.tried;
  delete records.astray;
  if (version) records.live = version;
  else records.astray = commit;
}

async function restore(config, app, previous, failure, tried) {
  const back = await putLive(config, app.live, previous.version, previous.commit);
  if (back) {
    app.records.unknown = `${failure}; putting ${named(previous)} back failed too: ${back}`;
    const running = await runningCommit(app.live, run);
    app.records.tried = running && !sameCommit(tried, running) ? undefined : tried;
    return `Putting ${named(previous)} back failed too: ${back}. Look at the app now.`;
  }
  settle(app.records, previous);
  return `${app.name} ${named(previous)} is live again.`;
}

async function cleanUp(config) {
  try {
    const state = openState(config.home);
    if (!state.lock()) return ["A run is going on, so it does the clean-up."];
    try {
      await tidy(config, state, { keepState: true });
    } finally {
      state.unlock();
    }
  } catch (error) {
    config.log(`release: the clean-up failed, it is tried again at the next merge: ${error.message}`);
  }
  return [];
}

async function goLive(config, plan, record, previous) {
  const { app, version, tag, notes } = plan;
  const { live, records, name } = app;
  const problem = await putLive(config, live, version, record.commit);
  if (problem === undefined) {
    record.status = "live";
    settle(records, { version });
    carried(config, records, record.commit);
    writeReleases(config.home, records);
    await editRelease(config, app, tag, undefined, "--prerelease=false", "--latest");
    return [`${name} ${version} is live at ${live.url}`, ...(await cleanUp(config)), ...plan.waits, "", notes];
  }
  Object.assign(record, { status: "failed", reason: problem });
  const left = previous ? await restore(config, app, previous, `${name} ${version} did not go live: ${problem}`, record.commit) : "There is no version before it to put back.";
  writeReleases(config.home, records);
  await editRelease(config, app, tag, `${notes}\n\n## Did not go live\n\n${problem}`);
  throw new Error(`${name} ${version} did not go live: ${problem}\n${left}`);
}

async function make(config, asked) {
  const plan = await planned(config, asked);
  if (plan.nothing) return nothingNew(plan);
  const { app, now, version, tag, notes, changes } = plan;
  if (!plan.only && !asked.withTakenBack && plan.takenBack.length > 0) {
    throw new Error(`this release would bring back what was taken back: ${listed(plan.takenBack)}. Nothing was changed.\nTo agree to that, release again with --with-taken-back; or release only named tickets with --only <ticket-id>.`);
  }
  const commit = plan.only ? await provedAlone(config, plan.start, plan.picks, asked.only) : plan.commit;
  if (app.live.deploy) await backUp(config, app.live, version, commit);
  const record = {
    version,
    commit,
    before: (now.version ?? now.settled)?.version,
    changes: changes.map((one) => one.id),
    direct: plan.direct.map((one) => one.title),
    name: app.name,
    url: app.live.url,
    status: "deploying",
    at: new Date().toISOString(),
  };
  app.records.releases.push(record);
  remember(app.records, plan.allTakenBack);
  writeReleases(config.home, app.records);
  const published = await publishVersion(config, app, { tag, version, commit, notes }).catch((error) => {
    app.records.releases.pop();
    writeReleases(config.home, app.records);
    throw error;
  });
  if (app.github) record.notesUrl = published;
  if (!app.live.deploy) {
    record.status = "released";
    settle(app.records, { version });
    carried(config, app.records, commit);
  }
  writeReleases(config.home, app.records);
  config.log(`release: ${app.name} ${version} made from ${short(commit)}`);
  if (app.live.deploy) return goLive(config, plan, record, now.commit && putBack(now));
  const where = app.github ? published : `the notes are in ${published}`;
  return [`${app.name} ${version} is released: ${where}`, "nothing was put live: this project has no command that puts a version live", ...plan.waits, "", notes];
}

async function goBack(config) {
  const app = await project(config);
  const { live, records, name } = app;
  if (!live.deploy) throw new Error("this project has no command that puts a version live; nothing was changed");
  const now = await askLive(config.repo, config.home);
  const { from, target } = goingBack(records, now);
  if (!from) throw new Error("there is no version yet; nothing was changed");
  if (!target) throw new Error(`there is no version before ${from.version}; nothing was changed`);
  const current = putBack(now);
  const gone = now.said ? [now.said] : [now.commit, records.tried].filter(Boolean);
  const problem = await putLive(config, live, target.version, target.commit);
  const failure = `${name} ${target.version} did not come up: ${problem}`;
  const left = problem === undefined ? undefined : await restore(config, app, current, failure, target.commit);
  const stays = (problem === undefined ? undefined : await runningCommit(live, run)) ?? target.commit;
  remember(records, gone.flatMap((commit) => ticketsBetween(config.repo, stays, commit)));
  if (problem === undefined) settle(records, target);
  writeReleases(config.home, records);
  if (problem !== undefined) throw new Error(`${failure}\n${left}`);
  await editRelease(config, app, target.tag, undefined, "--latest");
  const out = now.said ?? now.commit;
  const replaced = sameCommit(target.commit, out) ? "" : `, in place of ${app.versions.find((one) => sameCommit(one.commit, out))?.version ?? short(out)}`;
  return [`${name} ${target.version} is live again${replaced}. No version was made and the data is as it was.`];
}

export function release(config, asked) {
  if (asked.dryRun) return dryRun(config, asked);
  return locked(config, async () => {
    if (!asked.back) {
      const away = await notesAway(config, stateOf(config));
      if (away) throw new Error(`the notes folder is not ready (${away}); nothing was released`);
    }
    try {
      return await (asked.back ? goBack(config) : make(config, asked));
    } finally {
      await keepReleaseList(config);
    }
  });
}
