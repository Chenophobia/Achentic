import { appendFileSync, existsSync, mkdirSync, realpathSync } from "node:fs";
import { connect, createServer } from "node:net";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { cloneOf, commitAt, dropTree, fetched, folderOf, git } from "./git.mjs";
import { readJson, removeAll, writeJson } from "./files.mjs";
import { cleanEnv, shell, sleep, tail } from "./run.mjs";

const START_MINUTES = 10;

export async function answers(url, waitMs = 5_000, headers) {
  try {
    return (await fetch(url, { headers, signal: AbortSignal.timeout(waitMs) })).status < 500;
  } catch {
    return false;
  }
}

function real(path) {
  let at = resolve(path);
  const missing = [];
  while (!existsSync(at)) {
    missing.unshift(basename(at));
    at = dirname(at);
  }
  return join(realpathSync.native(at), ...missing);
}

const holds = (folder, path) => {
  const way = relative(real(folder), real(path));
  return way === "" || (!way.startsWith("..") && !isAbsolute(way));
};

export function unsafeData({ data, production = [] }) {
  if (![data, ...production].every((path) => typeof path === "string" && isAbsolute(path))) return "the data folders must be full paths";
  const clash = production.find((folder) => holds(folder, data) || holds(data, folder));
  return clash && `the test data ${data} and the live data ${clash} overlap`;
}

export function createCopies({ home, log = () => {}, tell = () => {} }) {
  const copies = new Map();
  let ending = false;

  const stateFile = join(home, "copies.json");
  const states = readJson(stateFile, {});
  const remember = (id, patch) => {
    states[id] = { ...states[id], ...patch };
    writeJson(stateFile, states);
  };

  function forward(copy, port) {
    const server = createServer((client) => {
      if (!copy.now) return client.destroy();
      const upstream = connect(copy.now.port, "127.0.0.1");
      client.on("error", () => upstream.destroy());
      upstream.on("error", () => client.destroy());
      client.on("close", () => upstream.destroy());
      client.pipe(upstream).pipe(client);
    });
    server.on("error", (error) => log(`the test copy's port ${port}: ${error.message}`));
    server.listen(port, "127.0.0.1");
    return server;
  }

  async function launch(project, copy, commit) {
    const { copy: settings } = project;
    const problem = unsafeData(settings);
    if (problem) throw new Error(problem);
    const clone = await cloneOf(home, project);
    const slot = copy.now?.slot === 1 ? 2 : 1;
    const port = settings.port + slot;
    const tree = join(folderOf(home, project), "copies", String(slot));
    const scratch = `${tree}-scratch`;
    await dropTree(clone, tree);
    mkdirSync(scratch, { recursive: true });
    mkdirSync(settings.data, { recursive: true });
    await git(clone, "worktree", "add", "-q", "--detach", "--force", tree, commit);
    const stop = new AbortController();
    const app = { slot, port, commit, stop };
    app.done = shell(settings.command, {
      cwd: tree,
      env: cleanEnv({ HOST: "127.0.0.1", PORT: String(port), DEVELOPMENT_DATA: settings.data, TMPDIR: scratch }),
      signal: stop.signal,
      watch: join(home, "running", `copy-${project.id}-${slot}.json`),
      memoryGb: settings.memoryGb ?? 6,
      onLine: (line) => appendFileSync(join(home, "logs", `copy-${project.id}.log`), `${line}\n`),
    }).then((outcome) => {
      app.ended = tail(`${outcome.stdout}\n${outcome.stderr}`, 8) || `it ended with ${outcome.code}`;
      if (copy.now === app && !ending && !stop.signal.aborted) {
        copy.now = undefined;
        remember(project.id, { up: false, note: "It ended by itself and is started again" });
        setTimeout(() => show(project, commit, { again: true }), 5_000).unref();
      }
    });
    app.clear = async () => {
      stop.abort();
      await app.done;
      await dropTree(clone, tree);
      removeAll(scratch);
    };
    const deadline = Date.now() + (settings.startWithinMinutes ?? START_MINUTES) * 60_000;
    while (!ending && app.ended === undefined && Date.now() < deadline) {
      if (await answers(`http://127.0.0.1:${port}/`)) return app;
      await sleep(250);
    }
    await app.clear();
    throw new Error(app.ended ? `it ended before it answered:\n${app.ended}` : "it did not answer in time");
  }

  function show(project, commit, { again = false } = {}) {
    if (!project.copy || ending) return Promise.resolve();
    if (!copies.has(project.id)) copies.set(project.id, { turn: Promise.resolve() });
    const copy = copies.get(project.id);
    copy.wanted = commit;
    copy.server ??= forward(copy, project.copy.port);
    copy.turn = copy.turn.then(async () => {
      if (ending || copy.wanted !== commit || copy.now?.commit === commit) return;
      try {
        const old = copy.now;
        copy.now = await launch(project, copy, commit);
        remember(project.id, { up: true, commit, note: undefined, at: Date.now() });
        await old?.clear();
      } catch (error) {
        log(`test copy of ${project.id}: ${error.message}`);
        remember(project.id, { up: copy.now !== undefined, note: error.message });
        if (!again) tell(project, { title: `The test copy did not take the newest change${copy.now ? ", the one before it keeps running" : ""}`, text: error.message, colour: "red" });
      }
    });
    return copy.turn;
  }

  async function newest(project) {
    const clone = await cloneOf(home, project);
    await fetched(clone);
    return commitAt(clone, `refs/remotes/origin/${project.base}`);
  }

  async function follow(project) {
    if (!project.copy || ending) return;
    mkdirSync(join(home, "logs"), { recursive: true });
    await show(project, await newest(project));
  }

  async function stop() {
    ending = true;
    for (const copy of copies.values()) {
      copy.server?.close();
      copy.now?.stop.abort();
      await copy.turn;
      await copy.now?.clear();
    }
  }

  return { follow, newest, stop, states, commitOf: (id) => (copies.get(id)?.now ? states[id]?.commit : undefined) };
}
