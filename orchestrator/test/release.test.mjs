import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { overview, overviewNow } from "../../mission-control/lib/data.mjs";
import { composeEntry, withEntries } from "../../sensors/lib/log.mjs";
import { runOnce } from "../lib/alerts.mjs";
import { closeOut } from "../lib/closing.mjs";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "../orchestrator.mjs");
const FAKE_GH = join(here, "fake-gh.mjs");
const ADDRESS = "https://github.com/me/app";

let server;
let url;

before(async () => {
  server = createServer((_, res) => res.end("ok"));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}/`;
});

after(() => server.close());

const env = () => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("ACHENTIC_"))),
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  ACHENTIC_TIDY_DOCKER: "off",
});

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", env: env(), stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function put(repo, path, text) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

function read(file) {
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

function world({ github = true, live = {}, deploy = true, files = {} } = {}) {
  const base = tempDir("release-");
  const repo = join(base, "app");
  const origin = join(base, "origin.git");
  const home = join(base, "home");
  const dir = join(home, "app");
  const gh = join(base, "gh");
  const bin = join(base, "bin");
  for (const folder of [dir, gh, bin]) mkdirSync(folder, { recursive: true });
  git(base, "init", "-q", "-b", "main", repo);
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  put(repo, "scripts/gates.sh", "test ! -f broken\n");
  put(repo, "CHANGELOG.md", "# Changelog\n\n## Unreleased\n");
  for (const [path, text] of Object.entries(files)) put(repo, path, text);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  if (github) {
    git(base, "init", "-q", "--bare", "-b", "main", origin);
    git(repo, "config", `url.${origin}.insteadOf`, `${ADDRESS}.git`);
    git(repo, "remote", "add", "origin", `${ADDRESS}.git`);
    git(repo, "push", "-q", "origin", "main");
  }

  const calls = join(base, "calls");
  const running = join(base, "running");
  writeFileSync(running, "0000000\n");
  put(base, "deploy.sh", `echo "deploy $1 $2" >> "${calls}"\n[ -f "${base}/stuck-$1" ] || echo "$2" > "${running}"\n`);
  put(base, "backup.sh", `echo "backup $1 $2" >> "${calls}"\n[ ! -f "${base}/no-backup" ]\n`);
  const commands = deploy ? { commit: ["cat", running], url, deploy: ["sh", join(base, "deploy.sh")], backup: ["sh", join(base, "backup.sh")], liveWithinMinutes: 0.05 } : {};
  writeFileSync(join(dir, "live.json"), JSON.stringify({ name: "App", ...commands, ...live }));
  writeFileSync(join(dir, "repo"), repo);

  const push = () => github && git(repo, "push", "-q", "origin", "main");
  let number = 0;
  const head = () => git(repo, "rev-parse", "HEAD");
  const commit = (message) => {
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", message);
    push();
    return head();
  };
  const squash = (id, line, changes = { [`${id}.txt`]: `${id}\n` }) => {
    number += 1;
    for (const [path, text] of Object.entries(changes)) put(repo, path, text);
    const entry = composeEntry({ id, ticket: `# Thing ${id}\n\nShort name: ${id} name\nIn one sentence: You get ${id}.\n${line}\n`, date: "2026-12-26", pr: number });
    put(repo, "docs/ADR.md", withEntries(read(join(repo, "docs/ADR.md")), [entry]));
    put(repo, "CHANGELOG.md", read(join(repo, "CHANGELOG.md")).replace("## Unreleased\n", `## Unreleased\n- ${id}\n`));
    return commit(`${id}: thing (#${number})`);
  };
  const merged = (id) => {
    git(repo, "switch", "-q", "-c", `agent/${id}`);
    put(repo, `${id}.txt`, `${id}\n`);
    put(repo, `tickets/ready/${id}.md`, `# Thing ${id}\n\nIn one sentence: You get ${id}.\nChange: fixed\n`);
    put(repo, `docs/work/${id}/4-test/verdict.md`, "VERDICT: PASS\n");
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", `${id} work`);
    git(repo, "switch", "-q", "main");
    git(repo, "merge", "-q", "--no-ff", "-m", `Merge agent/${id}`, `agent/${id}`);
    closeOut({ repo, home }, id);
    push();
  };

  const command = (args, extra = {}) =>
    new Promise((resolve) => {
      const settings = { ...env(), ACHENTIC_HOME: home, ACHENTIC_GH_BIN: FAKE_GH, FAKE_GH: gh, ACHENTIC_LIVE_POLL_MS: "20", PATH: `${bin}:${process.env.PATH}`, ...extra };
      execFile(process.execPath, [CLI, ...args, "--repo", repo], { env: settings }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }));
    });
  const release = (...args) => command(["release", ...args]);
  const ok = async (...args) => {
    const done = await release(...args);
    assert.equal(done.code, 0, done.stderr);
    return done.stdout;
  };

  const tags = () => git(repo, "tag").split("\n").filter(Boolean);
  const released = () => JSON.parse(read(join(gh, "releases.json")) || "[]");
  const records = () => JSON.parse(read(join(dir, "releases.json")) || '{"releases":[]}');
  const tagged = (tag) => git(repo, "rev-parse", `${tag}^{commit}`);
  return { base, repo, origin, home, dir, gh, bin, calls, running, head, commit, squash, merged, command, release, ok, tags, released, records, tagged, now: () => read(running).trim() };
}

async function postedCards(w) {
  const lines = [];
  const seenFile = join(w.base, "seen.json");
  writeFileSync(seenFile, JSON.stringify({ initialized: true }));
  process.env.FAKE_GH = w.gh;
  await runOnce({ home: w.home, seenFile, extraRepos: [], blockGraceMs: 1000, ghBin: FAKE_GH, log: (line) => lines.push(line) });
  return lines.filter((line) => line.startsWith("would post: "));
}

test("versions count on from the highest tag: the middle number, --fix the last, --big the first", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  assert.deepEqual(w.tags(), ["v1.0.0"]);

  const nothing = await w.ok();
  assert.match(nothing, /nothing has been merged since 1\.0\.0; no version was made/);
  assert.deepEqual(w.tags(), ["v1.0.0"]);

  w.squash("AP-2", "Change: improved");
  await w.ok();
  w.squash("AP-3", "Change: fixed");
  await w.ok("--fix");
  w.squash("AP-4", "Change: new");
  await w.ok("--big");

  assert.deepEqual(w.tags(), ["v1.0.0", "v1.1.0", "v1.1.1", "v2.0.0"]);
  assert.equal(w.tagged("v2.0.0"), w.head());
  assert.equal(git(w.origin, "rev-parse", "v2.0.0"), w.head(), "the tag is on GitHub");
  assert.equal(w.now(), w.head());
});

test("a version counts on from tags the project already has, and a typo in a flag releases nothing", async () => {
  const w = world();
  git(w.repo, "tag", "v2.5.3");
  w.squash("AP-1", "Change: new");

  for (const args of [["--dryrun"], ["--fix", "--big"], ["--back", "--fix"], ["--only"]]) {
    assert.equal((await w.release(...args)).code, 1, args.join(" "));
  }
  assert.deepEqual(w.tags(), ["v2.5.3"]);

  await w.ok();
  assert.deepEqual(w.tags(), ["v2.5.3", "v2.6.0"]);
});

test("--dry-run prints the number, the commit and the notes, and changes nothing", async () => {
  const w = world();
  git(w.repo, "tag", "v1.0.0");
  git(w.repo, "push", "-q", "origin", "v1.0.0");
  w.squash("AP-1", "Change: new");

  const out = await w.ok("--dry-run");

  assert.match(out, new RegExp(`^Version 1\\.1\\.0 from commit ${w.head().slice(0, 7)} \\(dry run`));
  assert.match(out, /- You get AP-1\. \(AP-1, #1\)/);
  assert.deepEqual(w.tags(), ["v1.0.0"]);
  assert.equal(git(w.origin, "tag"), "v1.0.0");
  assert.equal(w.released().length, 0);
  assert.equal(read(w.calls), "");
  assert.equal(existsSync(join(w.dir, "releases.json")), false);
});

test("the notes list every ticket once under New, Improved and Fixed, reading old Version lines, with the compare link", async () => {
  const w = world();
  git(w.repo, "tag", "v1.0.0");
  w.squash("AP-1", "Change: new");
  w.squash("AP-2", "Version: major");
  w.squash("AP-3", "");
  w.squash("AP-4", "Version: fix");
  w.squash("AP-5", "Change: fixed");

  await w.ok();

  const [release] = w.released();
  assert.equal(
    release.notes,
    [
      "## New\n\n- You get AP-1. (AP-1, #1)\n- You get AP-2. (AP-2, #2)",
      "## Improved\n\n- You get AP-3. (AP-3, #3)",
      "## Fixed\n\n- You get AP-4. (AP-4, #4)\n- You get AP-5. (AP-5, #5)",
      `**All changes:** ${ADDRESS}/compare/v1.0.0...v1.1.0`,
    ].join("\n\n"),
  );

  w.squash("AP-6", "Change: fixed");
  await w.ok();
  assert.equal(w.released()[1].notes, `## Fixed\n\n- You get AP-6. (AP-6, #6)\n\n**All changes:** ${ADDRESS}/compare/v1.1.0...v1.2.0`, "an empty group is left out");
  assert.match(read(join(w.repo, "docs/ADR.md")), /· Change: fixed ·/);
});

test("changes that came without a ticket stand in the version's notes, records and plain commits do not", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  put(w.repo, "speed.txt", "fast\n");
  w.commit("The page opens faster (#21)");
  put(w.repo, "tickets/ready/AP-9.md", "# Thing AP-9\n");
  w.commit("A ticket is filed (#22)");
  put(w.repo, "other.txt", "x\n");
  w.commit("no pull request");

  const said = await w.ok("--fix");

  assert.match(said, /\n## Also changed\n\n- The page opens faster \(#21\)\n\n\*\*All changes:/);
  assert.deepEqual(w.records().releases.at(-1).direct, ["The page opens faster"]);

  w.squash("AP-2", "Change: fixed");
  const notes = await w.ok("--dry-run");
  assert.match(notes, /AP-2/);
  assert.doesNotMatch(notes, /The page opens faster/, "a later version does not list it again");
});

test("on GitHub the release is a pre-release until it is live, then the latest, and one New version card follows", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");

  await w.ok();

  const create = read(join(w.gh, "release-args"));
  assert.match(create, /"--prerelease"/);
  const [release] = w.released();
  assert.deepEqual([release.tagName, release.title, release.prerelease, release.latest], ["v1.0.0", "App 1.0.0", false, true]);
  assert.equal(read(w.calls), `backup 1.0.0 ${w.head()}\ndeploy 1.0.0 ${w.head()}\n`, "the backup runs first, both get the version and the commit");
  assert.deepEqual(await postedCards(w), ["would post: New version: App 1.0.0"]);
});

test("a backup that fails stops the release before anything is made", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  writeFileSync(join(w.base, "no-backup"), "");

  const done = await w.release();

  assert.equal(done.code, 1);
  assert.match(done.stderr, /the backup exited 1, so nothing was released/);
  assert.deepEqual(w.tags(), []);
  assert.equal(w.released().length, 0);
  assert.doesNotMatch(read(w.calls), /deploy/);
});

test("a version that does not come up is taken back: the one before is put live, the release says why, no New version card", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  const first = w.head();
  w.squash("AP-2", "Change: new");
  writeFileSync(join(w.base, "stuck-1.1.0"), "");

  const done = await w.release();

  assert.equal(done.code, 1);
  assert.match(done.stderr, /App 1\.1\.0 did not go live: after 0\.05 minutes the app runs/);
  assert.match(done.stderr, /App 1\.0\.0 is live again\./);
  assert.equal(w.now(), first);
  assert.match(read(w.calls), new RegExp(`deploy 1\\.0\\.0 ${first}\n$`));
  const release = w.released()[1];
  assert.equal(release.prerelease, true);
  assert.equal(release.latest, false);
  assert.match(release.notes, /## Did not go live\n\nafter 0\.05 minutes/);
  assert.equal(w.records().live, "1.0.0");
  const cards = await postedCards(w);
  assert.ok(cards.includes("would post: Not up yet: App 1.1.0"), cards.join());
  assert.ok(!cards.includes("would post: New version: App 1.1.0"), cards.join());

  rmSync(join(w.base, "stuck-1.1.0"));
  const next = await w.ok();
  assert.match(next, /App 1\.2\.0 is live/);
  assert.match(next, /You get AP-2\./, "what did not go live still waited");
});

test("an address that does not answer counts as not live", async () => {
  const w = world({ live: { url: "http://127.0.0.1:1/" } });
  w.squash("AP-1", "Change: new");

  const done = await w.release();

  assert.equal(done.code, 1);
  assert.match(done.stderr, /did not answer within 0\.05 minutes/);
  assert.match(done.stderr, /There is no version before it to put back/);
});

test("release --back puts the version before the live one live, makes no version and leaves the data", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  const first = w.head();
  w.squash("AP-2", "Change: new");
  await w.ok();
  const before = read(w.calls);

  const out = await w.ok("--back");

  assert.match(out, /App 1\.0\.0 is live again, in place of 1\.1\.0/);
  assert.equal(w.now(), first);
  assert.equal(read(w.calls), `${before}deploy 1.0.0 ${first}\n`, "no backup, no restore");
  assert.deepEqual(w.tags(), ["v1.0.0", "v1.1.0"]);
  assert.deepEqual(w.released().map((one) => one.latest), [true, false]);
  assert.equal(w.records().live, "1.0.0");

  const more = await w.release("--back");
  assert.match(more.stderr, /there is no version before 1\.0\.0/);
});

test("--back never returns to a version that was gone back from, and repairs an app that runs something else", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  const first = w.head();
  w.squash("AP-2", "Change: new");
  await w.ok();
  await w.ok("--back");
  w.squash("AP-3", "Change: fixed");
  await w.ok("--fix", "--only", "AP-3");

  await w.ok("--back");
  assert.equal(w.now(), first, "1.0.0 and not the 1.1.0 the owner went back from");

  writeFileSync(w.running, `${w.head()}\n`);
  const out = await w.ok("--back");
  assert.match(out, /App 1\.0\.0 is live again/);
  assert.equal(w.now(), first);
});

test("a release that fails after an app left its version names what really ran", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  const stray = w.squash("AP-2", "Change: new");
  writeFileSync(w.running, `${stray}\n`);
  w.squash("AP-3", "Change: new");
  writeFileSync(join(w.base, "stuck-1.1.0"), "");

  const done = await w.release();

  assert.match(done.stderr, new RegExp(`App ${stray.slice(0, 7)} is live again`));
  assert.match(read(w.calls), new RegExp(`deploy  ${stray}\n$`), "no version number is handed over for a commit that has none");
});

test("a release that GitHub refuses leaves no tag and no record", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  writeFileSync(join(w.gh, "release-fail"), "");

  const done = await w.release();

  assert.equal(done.code, 1);
  assert.deepEqual(w.tags(), []);
  assert.equal(git(w.origin, "tag"), "");
  assert.deepEqual(w.records().releases, []);
});

test("a project with no command to put a version live gets the version and the notes, and is told nothing was put live", async () => {
  const w = world({ deploy: false });
  w.squash("AP-1", "Change: new");

  const out = await w.ok();

  assert.match(out, /nothing was put live/);
  assert.deepEqual([w.released()[0].prerelease, w.released()[0].latest], [false, true]);
  assert.deepEqual(await postedCards(w), []);
});

test("a base that is not on GitHub, or a project that says so, is versioned in the clone only", async () => {
  for (const options of [{ github: false, deploy: false }, { deploy: false, live: { push: false } }]) {
    const w = world(options);
    w.squash("AP-1", "Change: new");

    await w.ok();

    assert.deepEqual(w.tags(), ["v1.0.0"]);
    assert.equal(read(join(w.dir, "releases/v1.0.0.md")), "## New\n\n- You get AP-1. (AP-1, #1)\n");
    assert.equal(existsSync(join(w.gh, "calls")), false, "gh is not called");
    if (options.github !== false) assert.equal(git(w.origin, "tag"), "", "nothing is pushed");
  }
});

test("--only releases what is live plus those tickets, from squash commits, and the next release lists only the rest", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  w.squash("AP-2", "Change: new");
  w.squash("AP-3", "Change: fixed");
  const main = w.head();

  const dry = await w.ok("--fix", "--only", "AP-3", "--dry-run");
  assert.match(dry, /^Version 1\.0\.1 from commit \w{7} plus AP-3/);

  await w.ok("--fix", "--only", "AP-3");

  assert.equal(w.head(), main, "the base branch is not touched");
  assert.equal(git(w.repo, "status", "--porcelain"), "");
  assert.equal(git(w.repo, "worktree", "list").split("\n").length, 1, "its checkout is gone");
  const files = git(w.repo, "ls-tree", "--name-only", "v1.0.1").split("\n");
  assert.ok(files.includes("AP-3.txt") && !files.includes("AP-2.txt"), files.join());
  assert.equal(git(w.repo, "show", "v1.0.1:CHANGELOG.md"), "# Changelog\n\n## Unreleased\n- AP-1\n- AP-3");
  assert.equal(w.now(), w.tagged("v1.0.1"));
  assert.match(w.released()[1].notes, /## Fixed\n\n- You get AP-3\./);
  assert.doesNotMatch(w.released()[1].notes, /AP-2/);

  await w.ok();
  assert.equal(w.released()[2].tagName, "v1.1.0");
  assert.match(w.released()[2].notes, /You get AP-2\./);
  assert.doesNotMatch(w.released()[2].notes, /AP-3/);
});

test("--only works with local merge commits and their decision log commit", async () => {
  const w = world({ github: false });
  w.merged("AP-1");
  await w.ok();
  w.merged("AP-2");
  w.merged("AP-3");

  await w.ok("--fix", "--only", "AP-3");

  const files = git(w.repo, "ls-tree", "-r", "--name-only", "v1.0.1").split("\n");
  assert.ok(files.includes("AP-3.txt") && !files.includes("AP-2.txt") && !files.some((file) => file.startsWith("docs/work/")), files.join());
  const out = await w.ok("--dry-run");
  assert.match(out, /AP-2/);
  assert.doesNotMatch(out, /AP-3/);
});

test("--only changes nothing when the ticket needs one that waits, when a check fails, or when it does not wait", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  w.squash("AP-2", "Change: new", { "shared.txt": "from two\n" });
  w.squash("AP-3", "Change: fixed", { "shared.txt": "from three\n" });
  w.squash("AP-4", "Change: fixed", { broken: "x\n" });
  const main = w.head();
  const before = read(w.calls);

  for (const [id, reason] of [["AP-3", /AP-3 cannot be released alone: it does not apply without the changes that wait \(shared\.txt\)/], ["AP-4", /AP-4 cannot be released alone: the gates \(sh scripts\/gates\.sh\) exited 1/], ["AP-1", /AP-1 does not wait for a release/]]) {
    const done = await w.release("--fix", "--only", id);
    assert.equal(done.code, 1);
    assert.match(done.stderr, reason);
  }

  assert.deepEqual(w.tags(), ["v1.0.0"]);
  assert.equal(w.head(), main);
  assert.equal(w.released().length, 1);
  assert.equal(read(w.calls), before);
  assert.equal(git(w.repo, "worktree", "list").split("\n").length, 1);
});

test("two releases of one project never run at once", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  mkdirSync(join(w.dir, "release/lock"), { recursive: true });
  writeFileSync(join(w.dir, "release/lock/pid"), String(process.pid));

  const done = await w.release();

  assert.equal(done.code, 1);
  assert.match(done.stderr, /another release of this project is running/);
  assert.deepEqual(w.tags(), []);
});

test("Achentic is not released while a run is active on the machine", async () => {
  const w = world({ deploy: false, files: { "setup/bin/update-running-copy.sh": "exit 0\n" } });
  w.squash("AP-1", "Change: new");
  const pgrep = join(w.bin, "pgrep");
  writeFileSync(pgrep, "#!/bin/sh\nexit 0\n");
  chmodSync(pgrep, 0o755);

  const active = await w.release();
  assert.equal(active.code, 1);
  assert.match(active.stderr, /a run is active on this machine/);
  assert.deepEqual(w.tags(), []);

  writeFileSync(pgrep, "#!/bin/sh\nexit 1\n");
  await w.ok();
  assert.deepEqual(w.tags(), ["v1.0.0"]);
});

test("a ticket's builder or reviewer cannot release a project outside the temporary folder", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  const elsewhere = join(w.base, "elsewhere");
  mkdirSync(elsewhere);

  const done = await w.command(["release"], { ACHENTIC_AGENT: "1", TMPDIR: elsewhere });

  assert.equal(done.code, 1);
  assert.match(done.stderr, /a ticket's builder or reviewer cannot release a real project/);
  assert.deepEqual(w.tags(), []);
});

test("status and mission control show the live version and what waits, or what is merged so far", async () => {
  const w = world({ github: false, deploy: false });
  w.squash("AP-1", "Change: new");
  const card = () => overview(w.home, join(w.base, "claude"))[0].release;

  assert.deepEqual(card(), { version: undefined, deploys: false, unknown: undefined, waiting: [{ id: "AP-1", name: "AP-1 name", takenBack: false }] });
  assert.match((await w.command(["status"])).stdout, /version: none yet\nwaiting for the next release: AP-1 name \(AP-1\)\n/);

  await w.ok();
  w.squash("AP-2", "Change: new");

  assert.deepEqual(card(), { version: "1.0.0", deploys: false, unknown: undefined, waiting: [{ id: "AP-2", name: "AP-2 name", takenBack: false }] });
  assert.match((await w.command(["status"])).stdout, /version: 1\.0\.0 released\nwaiting for the next release: AP-2 name \(AP-2\)\n/);
});

async function goneBack() {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  w.squash("AP-2", "Change: new");
  await w.ok();
  await w.ok("--back");
  return w;
}

const shownCard = async (w) => (await overviewNow(w.home, join(w.base, "claude")))[0].release;
const statusOf = async (w) => (await w.command(["status"])).stdout;
const waitingOf = (release) => release.waiting.map((one) => `${one.id}${one.takenBack ? " taken back" : ""}`);

test("after going back, status, the Overview and a dry run show the change as taken back, apart from what waits", async () => {
  const w = await goneBack();
  w.squash("AP-3", "Change: fixed");

  assert.match(await statusOf(w), /version: 1\.0\.0 is live\nwaiting for the next release: AP-3 name \(AP-3\)\ntaken back: AP-2 name \(AP-2\)\n/);
  assert.deepEqual(waitingOf(await shownCard(w)), ["AP-2 taken back", "AP-3"]);
  const dry = await w.ok("--dry-run");
  assert.match(dry, /taken back: AP-2 name \(AP-2\)\. A full release needs --with-taken-back/);
  assert.match(dry, /## Fixed\n\n- You get AP-3\..*\n\n## New, live again\n\n- You get AP-2\./);
});

test("a release that would bring a taken-back ticket live again is refused and changes nothing", async () => {
  const w = await goneBack();
  const state = () => [w.tags(), w.released(), w.records(), read(w.calls), w.now()];
  const before = state();

  for (const args of [[], ["--fix"]]) {
    const done = await w.release(...args);
    assert.equal(done.code, 1);
    assert.match(done.stderr, /AP-2 name \(AP-2\)/);
    assert.match(done.stderr, /--with-taken-back/);
    assert.match(done.stderr, /--only <ticket-id>/);
  }
  assert.deepEqual(state(), before);
});

test("agreed, the release goes ahead, its notes mark the change live again and it no longer counts as taken back", async () => {
  const w = await goneBack();
  w.squash("AP-3", "Change: fixed");

  const out = await w.ok("--with-taken-back");

  assert.match(out, /App 1\.2\.0 is live/);
  assert.equal(w.released()[2].notes, `## Fixed\n\n- You get AP-3. (AP-3, #3)\n\n## New, live again\n\n- You get AP-2. (AP-2, #2)\n\n**All changes:** ${ADDRESS}/compare/v1.0.0...v1.2.0`);
  assert.deepEqual(waitingOf(await shownCard(w)), []);
  assert.doesNotMatch(await statusOf(w), /taken back/);
});

test("--only releases a ticket alone while another is taken back, and naming the taken-back one agrees to it", async () => {
  const w = await goneBack();
  w.squash("AP-3", "Change: fixed");

  await w.ok("--fix", "--only", "AP-3");

  const files = git(w.repo, "ls-tree", "--name-only", "v1.1.1").split("\n").filter((file) => file.startsWith("AP-"));
  assert.deepEqual(files, ["AP-1.txt", "AP-3.txt"]);
  assert.doesNotMatch(w.released()[2].notes, /AP-2/);
  assert.deepEqual(waitingOf(await shownCard(w)), ["AP-2 taken back"]);

  await w.ok("--fix", "--only", "AP-2");
  assert.match(w.released()[3].notes, /## New, live again\n\n- You get AP-2\./);
  assert.deepEqual(waitingOf(await shownCard(w)), []);
});

test("taken back holds after several steps back, and going forward again leaves nothing marked", async () => {
  const w = world();
  for (const id of ["AP-1", "AP-2", "AP-3"]) {
    w.squash(id, "Change: new");
    await w.ok();
  }
  await w.ok("--back");
  await w.ok("--back");
  assert.deepEqual(waitingOf(await shownCard(w)), ["AP-2 taken back", "AP-3 taken back"]);

  await w.ok("--with-taken-back");
  assert.deepEqual(waitingOf(await shownCard(w)), []);
  await w.ok("--back");
  assert.deepEqual(waitingOf(await shownCard(w)), ["AP-2 taken back", "AP-3 taken back"]);
  assert.match(await statusOf(w), /version: 1\.0\.0 is live\nwaiting for the next release: nothing\ntaken back: /);
});

function losesTrack(w) {
  put(w.base, "deploy.sh", `[ -f "${w.base}/broken" ] && { echo "error: the machine is gone" >&2; rm -f "${w.running}"; exit 1; }\necho "$2" > "${w.running}"\n`);
}

function breakable() {
  const w = world();
  losesTrack(w);
  return w;
}

async function bothFail(w, ...args) {
  writeFileSync(join(w.base, "broken"), "");
  const done = await w.release(...args);
  assert.equal(done.code, 1);
  assert.match(done.stderr, /Putting .* back failed too/);
}

test("when a version and the way back both fail, no version is named live until the app names its commit again", async () => {
  const w = breakable();
  w.squash("AP-1", "Change: new");
  await w.ok();
  const first = w.head();
  w.squash("AP-2", "Change: new");

  await bothFail(w);

  const unknown = await statusOf(w);
  assert.match(unknown, /version: not known what is live: App 1\.1\.0 did not go live: .*the machine is gone/);
  assert.doesNotMatch(unknown, /version: 1\./);
  const shown = await shownCard(w);
  assert.equal(shown.version, undefined);
  assert.match(shown.unknown, /the machine is gone/);

  writeFileSync(w.running, `${first}\n`);
  assert.match(await statusOf(w), /version: 1\.0\.0 is live\n/);
  assert.equal((await shownCard(w)).version, "1.0.0");
});

for (const [args, version] of [[[], "1.2.0"], [["--back"], "1.0.0"]]) {
  test(`a later ${["release", ...args].join(" ")} that succeeds ends the not-known state`, async () => {
    const w = breakable();
    w.squash("AP-1", "Change: new");
    await w.ok();
    w.squash("AP-2", "Change: new");
    await bothFail(w);
    rmSync(join(w.base, "broken"));
    writeFileSync(w.running, "0000000\n");

    await w.ok(...args);

    assert.equal(w.records().unknown, undefined);
    assert.equal((await shownCard(w)).version, version);
  });
}

test("a --back whose way back fails too leaves it not known what is live", async () => {
  const w = breakable();
  w.squash("AP-1", "Change: new");
  await w.ok();
  w.squash("AP-2", "Change: new");
  await w.ok();

  await bothFail(w, "--back");

  assert.match((await shownCard(w)).unknown, /1\.0\.0 did not come up/);
});

test("a project with no command that puts a version live shows its version as released, never as is live", async () => {
  const w = world({ deploy: false });
  w.squash("AP-1", "Change: new");
  await w.ok();

  const shown = await statusOf(w);
  assert.match(shown, /version: 1\.0\.0 released\n/);
  assert.doesNotMatch(shown, /is live/);
  assert.equal((await shownCard(w)).deploys, false);
});

test("the reason a version did not go live holds the error and none of the tools' progress output", async () => {
  for (const github of [true, false]) {
    const w = world({ github });
    put(w.base, "deploy.sh", `printf 'From github.com:me/app\\n * [new tag] v1.0.0 -> v1.0.0\\nReceiving objects:  40%%\\rReceiving objects: 100%%, done.\\nb2: Pulling fs layer\\n' >&2\necho "Error response from daemon: manifest unknown" >&2\necho "Pulling app ... done"\nexit 1\n`);
    w.squash("AP-1", "Change: new");

    const done = await w.release();

    const reason = "the command that puts it live exited 1: Error response from daemon: manifest unknown";
    const notes = github ? w.released()[0].notes : read(join(w.dir, "releases/v1.0.0.md"));
    assert.equal(w.records().releases[0].reason, reason);
    assert.match(notes, new RegExp(`## Did not go live\n\n${reason}(\n|$)`));
    assert.match(done.stderr, new RegExp(`did not go live: ${reason}\n`));
    assert.doesNotMatch(done.stderr + notes, /Receiving|Pulling|new tag/);
  }
});

test("Achentic is not released when the check for an active run cannot be made", async () => {
  const w = world({ deploy: false, files: { "setup/bin/update-running-copy.sh": "exit 0\n" } });
  w.squash("AP-1", "Change: new");
  const pgrep = join(w.bin, "pgrep");
  writeFileSync(pgrep, "#!/bin/sh\necho 'cannot get process list' >&2\nexit 3\n");
  chmodSync(pgrep, 0o755);

  const done = await w.release();

  assert.equal(done.code, 1);
  assert.match(done.stderr, /the check for an active run could not be made \(pgrep exited 3: cannot get process list\), so nothing was released/);
  assert.deepEqual(w.tags(), []);
});

function developmentCopy(w, commit, { up = true } = {}) {
  writeFileSync(join(w.dir, "development.json"), JSON.stringify({ command: "true", port: 1, data: join(w.base, "data"), url: "https://dev.example" }));
  writeFileSync(join(w.dir, "development-state.json"), JSON.stringify({ keeper: process.pid, up, commit }));
}

test("with a development copy a release takes the commit it runs, and newer tickets are named and wait", async () => {
  const w = world();
  const first = w.squash("AP-1", "Change: new");
  const second = w.squash("AP-2", "Change: new");
  w.squash("AP-3", "Change: new");
  developmentCopy(w, second);

  const out = await w.ok();

  assert.equal(w.tagged("v1.0.0"), second);
  assert.equal(w.now(), second);
  assert.match(out, /not running on the development copy yet, so not in this version: AP-3/);
  assert.doesNotMatch(out, /You get AP-3/);

  for (const behind of [second, first]) {
    developmentCopy(w, behind);
    assert.match(await w.ok(), /the development copy has nothing newer than 1\.0\.0; no version was made/);
  }
  assert.deepEqual(w.tags(), ["v1.0.0"]);

  developmentCopy(w, w.head());
  assert.match(await w.ok(), /You get AP-3/);
  assert.equal(w.tagged("v1.1.0"), w.head());
});

test("a development copy that is down releases nothing, and --only takes no ticket the copy does not run", async () => {
  const w = world();
  const first = w.squash("AP-1", "Change: new");
  developmentCopy(w, first, { up: false });

  const down = await w.release();
  assert.equal(down.code, 1);
  assert.match(down.stderr, /the development copy is not up.*nothing was released/);
  assert.deepEqual(w.tags(), []);

  developmentCopy(w, first);
  await w.ok();
  w.squash("AP-2", "Change: fixed");
  const unseen = await w.release("--only", "AP-2");
  assert.equal(unseen.code, 1);
  assert.match(unseen.stderr, /AP-2 is not running on the development copy yet; nothing was released/);
  assert.deepEqual(w.tags(), ["v1.0.0"]);
});

test("the Merged card links to the development copy and says the change can be tried there", async () => {
  const bodies = [];
  const discord = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      bodies.push(body);
      res.end("ok");
    });
  });
  await new Promise((resolve) => discord.listen(0, "127.0.0.1", resolve));
  const w = world({ github: false });
  const seenFile = join(w.base, "seen.json");
  writeFileSync(seenFile, JSON.stringify({ initialized: true }));
  const pass = () => runOnce({ home: w.home, seenFile, extraRepos: [], blockGraceMs: 1000, discordUrl: `http://127.0.0.1:${discord.address().port}/`, log: () => {} });
  await pass();

  developmentCopy(w, w.head());
  w.merged("AP-1");
  await pass();
  rmSync(join(w.dir, "development.json"));
  w.merged("AP-2");
  await pass();
  discord.close();

  assert.equal(bodies.length, 2);
  assert.match(bodies[0], /You can try it on the \[development copy\]\(https:\/\/dev\.example\)\./);
  assert.doesNotMatch(bodies[1], /development copy/);
});

test("with a development copy, a taken-back change is refused and not reported as nothing newer", async () => {
  const w = await goneBack();
  developmentCopy(w, w.head());

  const refused = await w.release();

  assert.equal(refused.code, 1, refused.stdout);
  assert.match(refused.stderr, /would bring back what was taken back: AP-2 name \(AP-2\)/);
  assert.match(await w.ok("--with-taken-back"), /## New, live again\n\n- You get AP-2\./);
  assert.equal(w.tagged("v1.2.0"), w.head());
});

async function driftedAndFailed() {
  const w = await goneBack();
  const init = git(w.repo, "rev-list", "--max-parents=0", "HEAD");
  w.squash("AP-3", "Change: fixed");
  writeFileSync(w.running, `${init}\n`);
  writeFileSync(join(w.base, "stuck-1.2.0"), "");
  const done = await w.release("--only", "AP-3");
  assert.equal(done.code, 1);
  assert.match(done.stderr, new RegExp(`App ${init.slice(0, 7)} is live again`));
  return w;
}

async function refusedFor(w, ids) {
  const listed = ids.map((id) => `${id} name \\(${id}\\)`).join(", ");
  assert.match(await statusOf(w), new RegExp(`taken back: ${listed}\n`));
  assert.match(await w.ok("--dry-run"), new RegExp(`taken back: ${listed}\\. A full release needs --with-taken-back`));
  const done = await w.release();
  assert.equal(done.code, 1, done.stdout);
  assert.match(done.stderr, new RegExp(`bring back what was taken back: ${listed}\\.`));
}

test("after a failed deploy put back a commit with no version, a taken-back change is still refused and listed", async () => {
  const w = await driftedAndFailed();

  await refusedFor(w, ["AP-1", "AP-2"]);
});

test("after a failed deploy put back a commit with no version, --back never puts the taken-back version live", async () => {
  const w = await driftedAndFailed();
  writeFileSync(join(w.base, "stuck-1.0.0"), "");
  assert.equal((await w.release("--back")).code, 1);
  rmSync(join(w.base, "stuck-1.0.0"));

  assert.match(await w.ok("--back"), /App 1\.0\.0 is live again/);

  assert.equal(w.now(), w.tagged("v1.0.0"));
});

function runsThoughItFails(w, version) {
  put(w.base, "deploy.sh", `if [ -f "${w.base}/broken" ]; then [ "$1" = ${version} ] && echo "$2" > "${w.running}"; echo "error: the machine is gone" >&2; exit 1; fi\n[ -f "${w.base}/stuck-$1" ] || echo "$2" > "${w.running}"\n`);
}

test("a failed version that still ran counts as taken back once --back has taken it out", async () => {
  for (const firstBackFails of [false, true]) {
    const w = world();
    w.squash("AP-1", "Change: new");
    await w.ok();
    w.squash("AP-2", "Change: new");
    runsThoughItFails(w, "1.1.0");
    await bothFail(w);
    assert.match(await statusOf(w), /version: 1\.1\.0 is live\nwaiting for the next release: nothing\n/);
    rmSync(join(w.base, "broken"));
    if (firstBackFails) {
      put(w.base, "deploy.sh", `[ "$1" = 1.0.0 ] && echo "$2" > "${w.running}"\nexit 1\n`);
      assert.equal((await w.release("--back")).code, 1);
      runsThoughItFails(w, "1.1.0");
    } else assert.match(await w.ok("--back"), /App 1\.0\.0 is live again/);

    assert.equal(w.now(), w.tagged("v1.0.0"));
    await refusedFor(w, ["AP-2"]);
    assert.match(await w.ok("--with-taken-back"), /## New, live again\n\n- You get AP-2\./);
    assert.doesNotMatch(await statusOf(w), /taken back/);
  }
});

test("an app put back by hand shows the version it runs, in status and on the Overview as release sees it", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  const first = w.head();
  w.squash("AP-2", "Change: new");
  await w.ok();

  writeFileSync(w.running, `${first}\n`);

  assert.match(await statusOf(w), /version: 1\.0\.0 is live\nwaiting for the next release: nothing\ntaken back: AP-2 name \(AP-2\)\n/);
  assert.equal((await shownCard(w)).version, "1.0.0");
});

test("a release of a project that no longer puts anything live ends the not-known state", async () => {
  const w = breakable();
  w.squash("AP-1", "Change: new");
  await w.ok();
  w.squash("AP-2", "Change: new");
  await bothFail(w);
  writeFileSync(join(w.dir, "live.json"), JSON.stringify({ name: "App" }));

  await w.ok();

  assert.match(await statusOf(w), /version: 1\.2\.0 released\n/);
});

test("when a failed version is what still runs, a later failed release does not bring a taken-back change back unnoticed", async () => {
  const w = await goneBack();
  w.squash("AP-3", "Change: fixed");
  runsThoughItFails(w, "1.2.0");
  await bothFail(w, "--only", "AP-3");
  rmSync(join(w.base, "broken"));
  w.squash("AP-4", "Change: fixed");
  writeFileSync(join(w.base, "stuck-1.3.0"), "");
  assert.equal((await w.release("--only", "AP-4")).code, 1);

  await refusedFor(w, ["AP-2"]);

  const out = await w.ok("--with-taken-back");
  assert.match(out, /## Fixed\n\n- You get AP-3\..*\n- You get AP-4\./);
  assert.match(out, /## New, live again\n\n- You get AP-2\./);
});

test("the reason keeps the error and drops the progress lines of Docker and git, whatever the services are called", async () => {
  const progress = [" Container shop-error-page-1  Starting", " Container shop-error-page-1  Started", " ✔ Container shop-web-1  Stopped  0.3s", " Network shop_default  Created", " web Pulling ", "[+] Running 2/2", "a1b2c3: Download complete", "Status: Downloaded newer image for shop:1", "HEAD is now at 1a2b3c4 failing test"];
  for (const error of ["unauthorized: authentication required", "Error response from daemon: manifest unknown"]) {
    const w = world();
    const lines = [...progress.slice(0, 3), error, ...progress.slice(3)].map((line) => `echo '${line}' >&2`).join("\n");
    put(w.base, "deploy.sh", `${lines}\nexit 1\n`);
    w.squash("AP-1", "Change: new");

    await w.release();

    assert.equal(w.records().releases[0].reason, `the command that puts it live exited 1: ${error}`);
  }
});

test("the reason never loses the line that says what went wrong, whatever marks it carries", async () => {
  const progress = ["From github.com:me/app", " * [new tag]         v1.0.0     -> v1.0.0", "4abcf2066143 Pull complete", "#5 DONE 0.4s", "remote: Counting objects: 100% (5/5), done."];
  const errors = [
    " ! [rejected]        nightly    -> nightly  (would clobber existing tag)",
    "the disk is 100% full",
    "Error: could not reach the registry, giving up...",
    "remote: Repository not found.",
    " Container shop-db-1  Error",
    "#8 ERROR: process did not complete successfully: exit code: 1",
  ];
  for (const error of errors) {
    const w = world();
    put(w.base, "deploy.sh", `${[...progress, error].map((line) => `echo '${line}' >&2`).join("\n")}\nexit 1\n`);
    w.squash("AP-1", "Change: new");

    await w.release();

    assert.equal(w.records().releases[0].reason, `the command that puts it live exited 1: ${error.trim()}`);
  }
});

test("an app that accepts and never answers holds the Overview only briefly and stays not known", async () => {
  const w = breakable();
  w.squash("AP-1", "Change: new");
  await w.ok();
  const first = w.head();
  w.squash("AP-2", "Change: new");
  await bothFail(w);
  const slow = createServer((_, res) => setTimeout(() => res.end("ok"), 6000));
  await new Promise((resolve) => slow.listen(0, "127.0.0.1", resolve));
  const file = join(w.dir, "live.json");
  writeFileSync(file, JSON.stringify({ ...JSON.parse(read(file)), url: `http://127.0.0.1:${slow.address().port}/` }));
  writeFileSync(w.running, `${first}\n`);

  const shown = await shownCard(w);
  slow.closeAllConnections();
  slow.close();

  assert.equal(shown.version, undefined);
});

const idsIn = (line) => [...(line ?? "").matchAll(/\((AP-\d)\)/g)].map((match) => match[1]);

function answersAt(w, address) {
  const file = join(w.dir, "live.json");
  writeFileSync(file, JSON.stringify({ ...JSON.parse(read(file)), url: address }));
}

async function takenBackEverywhere(w) {
  const status = idsIn((await statusOf(w)).match(/^taken back: .*$/m)?.[0]);
  const card = (await shownCard(w)).waiting.filter((one) => one.takenBack).map((one) => one.id);
  const dry = await w.ok("--dry-run");
  assert.deepEqual({ card, dry: idsIn(dry.match(/^taken back: [^.]*/m)?.[0]) }, { card: status, dry: status });
  for (const id of status) assert.match(dry.slice(dry.indexOf("live again")), new RegExp(`You get ${id}\\.`));
  return status;
}

async function refusesExactly(w, ids) {
  const plain = await w.release();
  assert.equal(plain.code, ids.length > 0 ? 1 : 0, plain.stdout + plain.stderr);
  if (ids.length > 0) assert.deepEqual(idsIn(plain.stderr.match(/bring back what was taken back: [^.]*/)?.[0]), ids);
}

async function agreedAndBothFail(w, sabotage) {
  await w.ok("--back");
  sabotage(w);
  await bothFail(w, "--with-taken-back");
  rmSync(join(w.base, "broken"));
}

const goingBack = async (w) => void (await w.ok("--back"));
const runsTheNewOne = (w) => runsThoughItFails(w, "1.3.0");

const STATES = [
  ["nothing was taken back", async () => {}, [], ["AP-3"]],
  ["a change was taken back", goingBack, ["AP-3"], ["AP-2", "AP-3"]],
  [
    "an agreed release failed and the old version came back",
    async (w) => {
      await w.ok("--back");
      writeFileSync(join(w.base, "stuck-1.3.0"), "");
      assert.equal((await w.release("--with-taken-back")).code, 1);
      rmSync(join(w.base, "stuck-1.3.0"));
    },
    ["AP-3"],
    ["AP-2", "AP-3"],
  ],
  [
    "both deploys failed and the address is silent",
    async (w) => {
      await agreedAndBothFail(w, runsTheNewOne);
      answersAt(w, "http://127.0.0.1:1/");
    },
    ["AP-3"],
    ["AP-3", "AP-4"],
  ],
  ["both deploys failed and the address answers", (w) => agreedAndBothFail(w, runsTheNewOne), ["AP-3"], ["AP-3", "AP-4"]],
  ["both deploys failed and no commit is named", (w) => agreedAndBothFail(w, losesTrack), ["AP-3"], ["AP-3", "AP-4"]],
];

async function reached(arrange) {
  const w = world();
  for (const id of ["AP-1", "AP-2", "AP-3"]) {
    w.squash(id, "Change: new");
    await w.ok();
  }
  w.squash("AP-4", "Change: new");
  await arrange(w);
  return w;
}

for (const [name, arrange, before, afterBack] of STATES) {
  test(`taken back is counted the same everywhere: ${name}`, async () => {
    const w = await reached(arrange);
    assert.deepEqual(await takenBackEverywhere(w), before);
    await refusesExactly(w, before);

    const second = await reached(arrange);
    answersAt(second, url);
    await second.ok("--back");
    assert.deepEqual(await takenBackEverywhere(second), afterBack);
    await refusesExactly(second, afterBack);
  });
}

test("--only does not carry along a taken-back change that a failed release left running", async () => {
  const w = await reached((made) => agreedAndBothFail(made, runsTheNewOne));

  await w.ok("--only", "AP-4");

  const files = git(w.repo, "ls-tree", "--name-only", "v1.4.0").split("\n").filter((file) => file.startsWith("AP-"));
  assert.deepEqual(files, ["AP-1.txt", "AP-2.txt", "AP-4.txt"]);
  assert.deepEqual(await takenBackEverywhere(w), ["AP-3"]);
});

test("a change taken out by hand stays taken back when the agreed release fails and keeps running", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  const first = w.head();
  w.squash("AP-2", "Change: new");
  await w.ok();
  writeFileSync(w.running, `${first}\n`);
  w.squash("AP-3", "Change: new");
  runsThoughItFails(w, "1.2.0");
  await bothFail(w, "--with-taken-back");
  rmSync(join(w.base, "broken"));

  assert.deepEqual(await takenBackEverywhere(w), ["AP-2"]);
  await refusesExactly(w, ["AP-2"]);
});

function refusesToAct(w) {
  put(w.base, "deploy.sh", `[ -f "${w.base}/broken" ] && { echo "error: this checkout has changes" >&2; exit 3; }\necho "$2" > "${w.running}"\n`);
}

async function twoLive() {
  const w = world();
  refusesToAct(w);
  w.squash("AP-1", "Change: new");
  await w.ok();
  w.squash("AP-2", "Change: new");
  await w.ok();
  return w;
}

test("a release that failed both ways without ever running marks nothing it carried as taken back", async () => {
  const w = await twoLive();
  w.squash("AP-3", "Change: new");
  await bothFail(w);
  rmSync(join(w.base, "broken"));

  await w.ok("--back");

  assert.match(await statusOf(w), /version: 1\.0\.0 is live\nwaiting for the next release: AP-3 name \(AP-3\)\ntaken back: AP-2 name \(AP-2\)\n/);
  assert.deepEqual(await takenBackEverywhere(w), ["AP-2"]);
});

test("a --back that failed both ways without moving the app marks nothing as taken back", async () => {
  const w = await twoLive();
  w.squash("AP-3", "Change: new");

  await bothFail(w, "--back");
  rmSync(join(w.base, "broken"));

  assert.match(await statusOf(w), /version: 1\.1\.0 is live\nwaiting for the next release: AP-3 name \(AP-3\)\n/);
  assert.deepEqual(await takenBackEverywhere(w), []);
  await refusesExactly(w, []);
});

test("a failed version that ran and then stopped naming its commit is still taken back by --back", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  w.squash("AP-2", "Change: new");
  runsThoughItFails(w, "1.1.0");
  await bothFail(w);
  rmSync(join(w.base, "broken"));
  rmSync(w.running);

  await w.ok("--back");

  assert.deepEqual(await takenBackEverywhere(w), ["AP-2"]);
});

test("an app with a live command and no version yet is shown with no version and everything merged", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  writeFileSync(w.running, `${w.head()}\n`);

  assert.match(await statusOf(w), /version: none yet\nwaiting for the next release: AP-1 name \(AP-1\)\n/);
  assert.equal((await shownCard(w)).version, undefined);
});

test("the advice of a real git checkout and the tag line of docker pull stay out of a reason", async () => {
  const w = world();
  const copy = join(w.base, "copy");
  git(w.base, "clone", "-q", w.repo, copy);
  put(w.base, "deploy.sh", `echo "Using default tag: latest"\necho "the service did not start" >&2\ngit -C "${copy}" -c advice.detachedHead=true checkout "$(git -C "${copy}" rev-parse HEAD)"\nexit 1\n`);
  w.squash("AP-1", "Change: new");

  await w.release();

  assert.equal(w.records().releases[0].reason, "the command that puts it live exited 1: the service did not start");
});

test("an unreadable live.json names no version, and says why", async () => {
  const w = world();
  w.squash("AP-1", "Change: new");
  await w.ok();
  writeFileSync(join(w.dir, "live.json"), "{ broken");

  assert.match(await statusOf(w), /version: not known what is live: app has an unreadable live\.json\n/);
  assert.equal((await shownCard(w)).version, undefined);
});

test("a dry run that already agrees to the taken-back changes does not ask for the option again", async () => {
  const w = await goneBack();

  const out = await w.ok("--with-taken-back", "--dry-run");

  assert.match(out, /## New, live again\n\n- You get AP-2\./);
  assert.doesNotMatch(out, /needs --with-taken-back/);
});

test("--back names no version as replaced by itself", async () => {
  const w = breakable();
  w.squash("AP-1", "Change: new");
  await w.ok();
  w.squash("AP-2", "Change: new");
  await bothFail(w);
  rmSync(join(w.base, "broken"));

  const out = await w.ok("--back");

  assert.match(out, /App 1\.0\.0 is live again\./);
  assert.doesNotMatch(out, /in place of 1\.0\.0/);
});

test("a check for an active run that is killed refuses a release of Achentic", async () => {
  const w = world({ deploy: false, files: { "setup/bin/update-running-copy.sh": "exit 0\n" } });
  w.squash("AP-1", "Change: new");
  const pgrep = join(w.bin, "pgrep");
  for (const signal of ["KILL", "SEGV", "TERM"]) {
    writeFileSync(pgrep, `#!/bin/sh\nkill -${signal} $$\n`);
    chmodSync(pgrep, 0o755);

    const done = await w.release();

    assert.equal(done.code, 1, signal);
    assert.match(done.stderr, new RegExp(`could not be made \\(pgrep was ended by SIG${signal}\\), so nothing was released`));
  }
  assert.deepEqual(w.tags(), []);
});

async function reasonOf(script) {
  const w = world();
  put(w.base, "deploy.sh", script);
  w.squash("AP-1", "Change: new");
  await w.release();
  return w.records().releases[0].reason.replace("the command that puts it live exited 1: ", "");
}

test("the reason always ends with the last lines that are not progress, and adds earlier error lines in order", async () => {
  const said = (...lines) => `${lines.map((line) => `echo '${line}' >&2`).join("\n")}\nexit 1\n`;

  assert.equal(await reasonOf(said("Compiled with 0 errors", "the health check gave 502 for ten minutes")), "Compiled with 0 errors; the health check gave 502 for ten minutes");
  assert.equal(await reasonOf(said("error: the port is taken", "one", "two", "three", "four")), "error: the port is taken; two; three; four");
  assert.equal(await reasonOf("echo 'the health check gave 502'\necho 'error: rolled back' >&2\nexit 1\n"), "the health check gave 502; error: rolled back");
  assert.equal(await reasonOf(said("status | 502")), "status | 502");
});

test("what a real git pull prints is progress", async () => {
  const w = world();
  const source = join(w.base, "source");
  const copy = join(w.base, "copy");
  git(w.base, "init", "-q", "-b", "main", source);
  const saved = (message) => {
    git(source, "add", "-A");
    git(source, "-c", "user.name=s", "-c", "user.email=s@localhost", "commit", "-q", "-m", message);
  };
  for (const name of ["kept", "gone", "moved"]) put(source, name, `${name}\n`.repeat(20));
  saved("first");
  git(w.base, "clone", "-q", source, copy);
  put(source, "kept", "changed\n");
  put(source, "added", "added\n");
  put(source, "tool.sh", "exit 0\n");
  chmodSync(join(source, "tool.sh"), 0o755);
  writeFileSync(join(source, "picture.bin"), Buffer.from([0, 1, 2, 0]));
  rmSync(join(source, "gone"));
  git(source, "mv", "moved", "renamed");
  saved("second");
  put(w.base, "deploy.sh", `git -C "${copy}" pull --no-rebase\necho "the service did not start" >&2\nexit 1\n`);
  w.squash("AP-1", "Change: new");

  await w.release();

  assert.equal(w.records().releases[0].reason, "the command that puts it live exited 1: the service did not start");
});

function imagesOn(w) {
  const list = join(w.base, "images.json");
  const docker = join(w.base, "docker.mjs");
  writeFileSync(docker, `#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
const images = JSON.parse(readFileSync(${JSON.stringify(list)}, "utf8"));
const args = process.argv.slice(2);
const said = args.slice(0, 2).join(" ");
if (said === "image ls") console.log(images.filter((one) => one.revision).map((one) => one.tag).join(" ").replaceAll(" ", String.fromCharCode(10)));
if (said === "image inspect") for (const one of images.filter((image) => args.includes(image.tag))) console.log([one.tag, one.revision, 5, JSON.stringify([one.tag])].join(String.fromCharCode(9)));
if (said === "image rm") writeFileSync(${JSON.stringify(list)}, JSON.stringify(images.filter((one) => !args.includes(one.tag))));
`);
  chmodSync(docker, 0o755);
  const all = () => JSON.parse(read(list) || "[]");
  const add = (tag, revision) => writeFileSync(list, JSON.stringify([...all(), { tag, revision }]));
  return { add, tags: () => all().map((one) => one.tag), settings: { ACHENTIC_TIDY_DOCKER: "on", ACHENTIC_DOCKER_BIN: docker, CLAUDE_CONFIG_DIR: join(w.base, "claude") } };
}

test("a live version leaves only its image and the one before, other programs' images stay, and go back still works", async () => {
  const w = world();
  const images = imagesOn(w);
  images.add("postgres:16");
  images.add("other:1", "abcdef0123456");
  const go = async (...args) => {
    const done = await w.command(["release", ...args], images.settings);
    assert.equal(done.code, 0, done.stderr);
    return done.stdout;
  };
  for (const [at, id] of ["AP-1", "AP-2", "AP-3"].entries()) {
    images.add(`app:${at}`, w.squash(id, "Change: new"));
    await go();
  }
  assert.deepEqual(images.tags(), ["postgres:16", "other:1", "app:1", "app:2"]);
  assert.match(await go("--back"), /App 1\.1\.0 is live again/);
  assert.equal(w.now(), w.tagged("v1.1.0"));
});

test("the clean-up after a release leaves what was sent back meanwhile alone", async () => {
  const w = world();
  const state = join(w.dir, "state.json");
  const docker = join(w.base, "docker.mjs");
  writeFileSync(docker, `#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
const now = JSON.parse(readFileSync(${JSON.stringify(state)}, "utf8"));
now.tickets["AP-9"] = { status: "resume" };
if (process.argv[2] === "system") writeFileSync(${JSON.stringify(state)}, JSON.stringify(now));
`);
  chmodSync(docker, 0o755);
  put(w.dir, "state.json", JSON.stringify({ tickets: { "AP-9": { status: "blocked" } }, days: {} }));
  w.squash("AP-1", "Change: new");
  const done = await w.command(["release"], { ACHENTIC_TIDY_DOCKER: "on", ACHENTIC_DOCKER_BIN: docker, CLAUDE_CONFIG_DIR: join(w.base, "claude") });
  assert.equal(done.code, 0, done.stderr);
  assert.equal(JSON.parse(read(state)).tickets["AP-9"].status, "resume");
});

test("release deletes what a ticket saved once its version is live, and nothing when the release fails", async () => {
  const w = world();
  const saved = join(w.dir, "logs", "AP-1-builder-1.json");
  put(w.dir, "logs/AP-1-builder-1.json", "{}");
  put(w.dir, "state.json", JSON.stringify({ tickets: { "AP-1": { status: "merged", verdict: "PASS", finding: "what the judge said" } }, days: {} }));
  w.squash("AP-1", "Change: new");
  writeFileSync(join(w.base, "stuck-1.0.0"), "");
  assert.equal((await w.release()).code, 1);
  assert.ok(existsSync(saved));
  rmSync(join(w.base, "stuck-1.0.0"));
  await w.ok();
  assert.equal(existsSync(saved), false);
  assert.equal(JSON.parse(read(join(w.dir, "state.json"))).tickets["AP-1"].finding, undefined);
});
