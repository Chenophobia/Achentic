import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { workClock } from "../page/tickets.mjs";
import { AIS } from "../page/settings.mjs";
import { featureNote, featuresFound, finderFailed, recordFeature, reportedFeatures, saveFeatures, screenPath } from "./features.mjs";
import { LEAST_DISK_GB } from "./files.mjs";
import { githubAccount, githubHasCommit } from "./github.mjs";
import { openStore } from "./store.mjs";
import { hideAddresses, personalAddresses } from "./security/keys.mjs";
import { shortWords } from "./tldr.mjs";

const OFFLINE_MS = 90_000;
const ASKS_MS = 60_000;
const MOST_ASKING = 5;
const MOST_TRIES = 3;
const MOST_CLASHES = 5;
const NO_TESTS_MS = 15 * 60_000;
const OPEN = new Set(["idea", "queued", "working", "github", "stopped"]);
const KINDS = new Set(["new", "improved", "fixed"]);
const ADDED_LATER = "\n\nAdded later: ";
const WORK_ERRORS = {
  Preparing: "The computer could not get ready.",
  Building: "The builder could not finish.",
  Checking: "The checker could not finish.",
  "Quick checks": "Achentic could not finish its checks.",
  "No change": "The builder could not make a change.",
};

const digest = (key) => createHash("sha256").update(key).digest();
export const proofOf = (key) => digest(key).toString("hex");
export const codeOf = (proof) => proof.slice(0, 6).toUpperCase();
const firstLine = (text) => text.trim().split("\n")[0].replace(/^#+\s*/, "").slice(0, 80);
const MAX_WORKERS = 50;
const limit = (value) => Number.isInteger(value) && value >= 0 && value <= MAX_WORKERS;
export const lowRoom = ({ disk, memory }) => [Number.isFinite(disk) && disk < LEAST_DISK_GB && "disk space", Number.isFinite(memory) && memory < 1.5 && "free memory"].filter(Boolean).join(" and ");

export class Refused extends Error {}

function endWork(one, at = Date.now()) {
  const { worked, since, pausedAt } = workClock(one);
  if (since !== undefined) one.workedMs = worked + Math.max(0, Math.min(at, pausedAt ?? at) - since);
  one.clockPausedAt = undefined;
}

export function createHub({ home, github, alerts = { send: async () => {} }, onMerged = () => {}, onChange = () => {}, ownProject, target = () => undefined, log = () => {}, account = githubAccount, commitAtGithub = githubHasCommit }) {
  const store = openStore(home);
  if (ownProject) store.projects.value.achentic = { ...ownProject, ...store.projects.value.achentic, live: ownProject.live };
  const live = new Map();
  const merging = new Map();

  const project = (id) => {
    const found = Object.hasOwn(store.projects.value, id) && store.projects.value[id];
    if (!found) throw new Refused(`There is no project named ${id}. Known: ${Object.keys(store.projects.value).join(", ") || "none"}`);
    const info = { id, name: id, ais: ["claude"], base: "main", ...found };
    const workers = Object.hasOwn(store.settings.value.projectWorkers, id) ? store.settings.value.projectWorkers[id]
      : id === "achentic" ? 8 : info.ais.length === 1 && info.ais[0] === "claude" ? 4 : 2;
    return { ...info, workers };
  };
  const request = (id) => {
    const found = store.requests.get(id);
    if (!found) throw new Refused(`There is no request ${id}`);
    return found;
  };
  const tell = (one, what, text, colour, more) => alerts.send(project(one.project), { title: `${what}: ${one.title}`, text, colour, id: one.id, ...more }).catch((error) => log(`alert: ${error.message}`));

  function answerCards(one, action, what, at) {
    let answered = false;
    for (const card of one.discord ?? []) {
      if (card.answer || card.status === one.status) continue;
      const label = { yes: "Yes", again: "Try again", drop: card.status === "idea" ? "No" : "Drop it" }[action] ?? what;
      card.answer = { label, at };
      answered = true;
    }
    if (answered) onChange();
  }

  function order() {
    return store.all().filter((one) => one.status === "queued").sort((a, b) => (b.front ?? 0) - (a.front ?? 0) || a.created - b.created);
  }

  function add({ project: name, text, title, tldr, by = "owner", idea = false, after = [], full = false, kind, hard = false, source, job, from, ...rest }) {
    const where = project(name);
    if (!text?.trim()) throw new Refused("The request has no words");
    if (source && store.all().some((one) => one.source === source)) return undefined;
    for (const id of after) request(id);
    const id = job === "features" ? `${where.key}-${randomUUID()}-features`
      : job ? `${where.key}-check-${Date.now().toString(36)}` : store.nextId(where);
    const made = { id, project: name, text: text.trim(), title: title?.trim() || firstLine(text), tldr: shortWords(tldr) ?? shortWords(text.trim().replace(/^#+\s*/, ""), 1), by, kind: KINDS.has(kind) ? kind : "improved", status: idea ? "idea" : "queued", created: Date.now(), after, always: full, hard, source, job, from, tries: 0, steps: [], ...rest };
    store.step(made, { who: by === "owner" ? "You" : by, from, what: idea ? "Suggested. It waits for your yes" : "Asked" });
    if (idea) tell(made, "Waits for your yes", made.tldr, "amber", { decision: "idea" });
    return made;
  }

  function stop(one, why, cause) {
    endWork(one);
    const problem = `${cause} Choose whether to try again.`;
    Object.assign(one, { status: "stopped", stopReason: why, problem, claim: undefined, note: undefined });
    store.step(one, { who: "Achentic", what: problem, detail: why, bad: true });
    if (one.job) return jobEnded(one, { ok: false, broken: true, problem: why });
    tell(one, "Stuck", problem, "red", { facts: { Tries: one.tries }, decision: "stopped" });
  }

  function sendBack(one, reason, { counts = true, clash = false } = {}) {
    one.feedback = reason;
    one.ready = false;
    if (clash) one.clashes = (one.clashes ?? 0) + 1;
    if (counts) one.tries += 1;
    if (one.tries >= MOST_TRIES) return stop(one, `It did not work after ${MOST_TRIES} tries. The last problem:\n${reason}`, "The tests kept finding a problem.");
    if ((one.clashes ?? 0) > MOST_CLASHES) return stop(one, "Other changes touched the same place again and again.", "Other changes kept getting in the way.");
    one.problem = clash ? "Another change got in the way. Achentic will fit the changes together." : "A test found a problem. The builder will fix it and try again.";
    endWork(one);
    Object.assign(one, { status: "queued", claim: undefined, note: undefined });
    store.save(one);
  }

  const machine = (id) => {
    store.machines.value[id] ??= { id, name: id === "mac-mini" ? "Mac mini" : id };
    return store.machines.value[id];
  };
  const isOn = (id) => Date.now() - (live.get(id)?.seen ?? 0) < OFFLINE_MS;
  const isPaused = (one) => store.settings.value.paused || store.settings.value.pausedProjects.includes(one.project) || one.paused === true;
  function syncGithubClock(one, at = Date.now()) {
    if (one.status !== "github" || isPaused(one) === (one.clockPausedAt !== undefined)) return false;
    if (isPaused(one)) one.clockPausedAt = at;
    else {
      const { since, step, pausedAt } = workClock(one);
      const idle = Math.max(0, at - pausedAt);
      one.since = since === undefined ? undefined : since + idle;
      one.waiting = step === undefined ? undefined : step + idle;
      one.clockPausedAt = undefined;
    }
    return true;
  }
  const isFree = (one) => (one.after ?? []).every((id) => ["merged", "dropped"].includes(store.requests.get(id)?.status ?? "merged"));
  const computerWorkers = (id, slots) => {
    const { computerWorkers } = store.settings.value;
    if (Object.hasOwn(computerWorkers, id)) return computerWorkers[id];
    const defaultWorkers = id === "mac-mini" ? 4 : id === "windows-pc" ? 8 : 2;
    return slots !== 2 && limit(slots) ? slots : defaultWorkers;
  };

  function claim(id, { active = [], ai, free = true, fresh, installed, ...facts }) {
    const own = machine(id);
    const lastSeen = live.get(id)?.seen;
    live.set(id, { ...facts, ai, active, seen: Date.now() });
    const newAI = Object.hasOwn(AIS, ai) && own.ai !== ai;
    const newVersion = installed && (installed.commit !== own.installed?.commit || installed.version !== own.installed?.version);
    if (newAI || newVersion) {
      if (newAI) own.ai = ai;
      if (newVersion) own.installed = { version: installed.version, commit: installed.commit };
      store.machines.save();
    }
    for (const one of store.all()) {
      if (one.status !== "working" || one.machine !== id || active.includes(one.id)) continue;
      if (one.job === "features") {
        releaseFinder(one);
        continue;
      }
      endWork(one, Math.max(lastSeen ?? 0, one.now?.since ?? 0, one.since ?? 0, one.steps?.at(-1)?.at ?? 0,
        one.activity?.steps?.at(-1)?.at ?? 0, one.activity?.commands?.at(-1)?.at ?? 0));
      Object.assign(one, { status: "queued", claim: undefined, note: undefined });
      store.step(one, { who: "Achentic", what: "Goes on after a restart" });
    }
    if (fresh && own.hold?.broken) own.hold = undefined;
    const wanted = own.key && target();
    if (installed && wanted && (installed.commit !== wanted.commit || installed.version !== wanted.version)) return { update: wanted };
    if (!free || lowRoom(facts) || own.hold?.until > Date.now() || active.length >= computerWorkers(id, facts.slots)) return undefined;
    const working = store.all().filter((one) => one.status === "working");
    if (working.length >= store.settings.value.most) return undefined;
    own.hold = undefined;
    const counts = Map.groupBy(working, (one) => one.project);
    const next = order().find((one) => {
      if (active.includes(one.id) || isPaused(one) || !isFree(one) || (one.machine !== undefined && one.machine !== id)) return false;
      const { ais, workers } = project(one.project);
      return (counts.get(one.project)?.length ?? 0) < workers && ais.includes(ai)
        && (one.job !== "features" || (facts.features === true && Object.hasOwn(AIS, ai)));
    });
    if (!next) return undefined;
    const { worked } = workClock(next);
    const since = Date.now();
    Object.assign(next, { status: "working", machine: id, claim: randomUUID(), note: "Starts", now: { phase: next.job ? "Checking" : "Preparing", since }, since, workedMs: worked });
    store.save(next);
    const claimed = structuredClone(next);
    if (claimed.text.includes(ADDED_LATER)) claimed.text = `If the owner's instructions conflict, follow the most recent ones.\n\n${claimed.text}`;
    return { request: claimed, project: project(next.project), addresses: store.addresses.value[next.id] };
  }

  function hasCommit({ project: id, sha }) {
    if (!/^[0-9a-f]{40,64}$/.test(sha)) throw new Refused("That is no commit");
    return commitAtGithub(project(id), sha);
  }

  function held(id, { request: name, claim: key }) {
    const one = store.requests.get(name);
    return one?.status === "working" && one.machine === id && one.claim === key ? one : undefined;
  }

  async function afterGithub(one, wait, apply) {
    const snapshot = { status: one.status, claim: one.claim, pull: one.pull, head: one.head, ready: one.ready };
    if (one.status === "github") snapshot.now = one.now;
    const current = () => {
      const ticket = store.requests.get(one.id);
      if (ticket && Object.entries(snapshot).every(([name, value]) => ticket[name] === value)) return ticket;
    };
    let result;
    try {
      result = await wait(() => {
        const ticket = current();
        return ticket && !isPaused(ticket);
      });
    } catch (error) {
      if (current()) throw error;
      return;
    }
    const ticket = current();
    if (ticket) return apply?.(ticket, result);
  }

  function remember(one, activity) {
    if (!Number.isSafeInteger(activity?.serial) || activity.serial <= (one.activity?.serial ?? 0)) return false;
    const entries = (kind) => Array.isArray(activity[kind]) ? activity[kind].slice(-40).filter((entry) => typeof entry?.text === "string" && Number.isFinite(entry.at)).map(({ text, at }) => ({ text: text.slice(0, 100), at })) : [];
    one.activity = { serial: activity.serial, steps: entries("steps"), commands: entries("commands") };
    return true;
  }

  function ping(id, { jobs = [], ...facts }) {
    const finishing = jobs.filter((job) => job.finishing && held(id, job)).map((job) => job.request);
    live.set(id, { ...live.get(id), ...facts, finishing, seen: Date.now() });
    return jobs.map((job) => {
      const one = held(id, job);
      if (!one) return { request: job.request, order: "leave" };
      if (one.job === "features" && one.findingWith && !project(one.project).ais.includes(one.findingWith)) {
        return { request: job.request, order: "pause" };
      }
      if (job.phase && job.phase !== one.now?.phase) one.now = { phase: job.phase, since: Date.now() };
      if (job.note) Object.assign(one, { note: job.note, now: { ...one.now, detail: job.detail, quiet: job.quiet } });
      if (remember(one, job.activity)) store.save(one);
      return { request: job.request, order: isPaused(one) ? "pause" : "go on" };
    });
  }

  function waitingForStep() {
    for (const [id, { finishing }] of live) {
      if (!isOn(id)) continue;
      const request = finishing?.find((name) => store.requests.get(name)?.status === "working");
      if (request) return request;
    }
  }

  async function report(id, job) {
    const one = held(id, job);
    if (!one) return { order: "leave" };
    if (one.job === "features") return reportFinder(id, one, job);
    const { kind, patch = {}, step } = job;
    if ((kind === "built" || kind === "failed") && typeof job.stepReport === "string" && job.stepReport.length === 36) {
      if (one.stepReport === job.stepReport) return { order: "go on", tries: one.tries };
      one.stepReport = job.stepReport;
    }
    if (Array.isArray(job.addresses)) {
      store.addresses.value[one.id] = [...personalAddresses([...(store.addresses.value[one.id] ?? []), ...job.addresses])];
      store.addresses.save();
    }
    for (const name of ["session", "sessionAt", "checkSession", "checkedAt", "head", "lane", "why", "deep", "summary", "verdict", "kind", "remarks", "feedback", "files"]) if (name in patch) one[name] = patch[name] ?? undefined;
    if (kind === "built") {
      const feature = featureNote(patch.feature);
      if (feature) one.feature = feature;
      const screen = screenPath(patch.screen);
      if (screen) one.screen = screen;
    }
    if (one.wordsEdited === job.wordsEdited) {
      if ((!one.titleEdited || patch.changed === true) && patch.title) one.title = patch.title;
      const builtTldr = shortWords(patch.builtTldr);
      if (builtTldr) one.builtTldr = builtTldr;
    }
    remember(one, job.activity);
    if (!KINDS.has(one.kind)) one.kind = "improved";
    const failedCount = job.quick ? "quickTries" : "tries";
    if (kind === "failed") {
      one[failedCount] = (one[failedCount] ?? 0) + 1;
      one.problem = `${job.quick ? "A check" : "The checker"} found a problem. The builder will fix it and try again.`;
    }
    if (step) store.step(one, step);
    else store.save(one);
    if (kind === "pushed") {
      one.quickTries = 0;
      return (await openPull(one)) ?? { order: "leave" };
    }
    if (kind === "ready") {
      const waiting = Date.now();
      Object.assign(one, { ready: true, feedback: undefined, problem: undefined, status: "github", claim: undefined, note: "Waits for the tests at GitHub", waiting });
      syncGithubClock(one, waiting);
      store.save(one);
    }
    if (kind === "failed" && one[failedCount] >= MOST_TRIES) {
      stop(one, `It did not work after ${MOST_TRIES} tries. The last problem:\n${job.reason}`, job.quick ? "The checks kept finding a problem." : "The checker kept finding a problem.");
    }
    if (kind === "hold") {
      machine(id).hold = { until: job.until, why: job.reason, broken: job.broken, plan: job.plan };
      store.machines.save();
      endWork(one);
      Object.assign(one, { status: "queued", claim: undefined, note: undefined, ...(job.broken && !one.summary && { machine: undefined }) });
      one.problem = job.broken ? "This computer could not start the work. Achentic will try again." : job.signIn
        ? "The builder needs you to sign in again. Achentic will try again later."
        : "The builder had to pause. Achentic will try again later.";
      store.step(one, { who: "Achentic", what: one.problem, detail: job.reason, bad: true });
      if (job.signIn || job.broken) await tell(one, job.broken ? "Cannot build" : "Sign in again", one.problem, "red");
    }
    if (kind === "paused") {
      endWork(one);
      Object.assign(one, { status: "queued", claim: undefined, note: undefined });
      store.save(one);
    }
    if (kind === "stuck") stop(one, job.reason, Object.hasOwn(WORK_ERRORS, job.phase) ? WORK_ERRORS[job.phase] : "Achentic could not finish the work.");
    if (kind === "checked") {
      endWork(one);
      Object.assign(one, { status: "merged", claim: undefined });
      store.save(one);
      jobEnded(one, job.outcome);
    }
    return { order: one.status === "stopped" ? "leave" : "go on", tries: one.tries };
  }

  function openPull(one) {
    const where = project(one.project);
    const body = [`> ${one.text.slice(0, 3000).replaceAll("\n", "\n> ")}`, one.summary, `Lane: ${one.lane}, because ${one.why}.`, "Built by Achentic."].filter(Boolean).join("\n\n");
    const fields = { branch: branchOf(one), title: `${one.id}: ${one.title}`, body };
    return afterGithub(one, (mayWrite) => one.pull ?? github.open(where, fields, mayWrite), (ticket, pull) => {
      if (pull && !ticket.pull) {
        ticket.pull = pull;
        store.step(ticket, { who: "Achentic", what: `Opened pull request ${pull}` });
      }
      if (!pull || isPaused(ticket)) {
        endWork(ticket);
        Object.assign(ticket, { status: "queued", claim: undefined, note: undefined });
        store.save(ticket);
        return { order: "leave" };
      }
      return { order: "go on", tries: ticket.tries };
    });
  }

  function lookAt(one) {
    if (!one.pull || !["github", "working"].includes(one.status)) return;
    const where = project(one.project);
    return afterGithub(one, () => github.state(where, one.pull), (ticket, state) => usePullState(ticket, where, state));
  }

  function usePullState(one, where, state) {
    if (state.merged) return merged(one, state.commit);
    if (state.closed) return stop(one, "Its pull request was closed at GitHub without merging.", "Someone closed the change before it could go in.");
    if (one.status === "working" && one.head && (one.tested?.head !== one.head || one.tested.state === "waiting")) {
      return afterGithub(one, () => github.progress(where, one.head), (ticket, progress) => { ticket.tested = { head: ticket.head, ...progress }; });
    }
    if (one.status !== "github" || !one.ready || isPaused(one)) return;
    if (state.clash) {
      store.step(one, { who: "Achentic", what: "Another change touched the same place. It is adapted." });
      return sendBack(one, undefined, { counts: false, clash: true });
    }
    if (state.head !== one.head) return stop(one, "Its branch at GitHub was changed by somebody else, so it was not merged.", "Someone edited the change while Achentic was checking it.");
    return afterGithub(one, () => github.tests(where, one.head), (ticket, tests) => useTests(ticket, where, state, tests));
  }

  async function useTests(one, where, state, tests) {
    if (isPaused(one)) return;
    one.tested = { head: one.head, state: tests.state, done: tests.done, total: tests.total };
    if (tests.state === "red") {
      const addresses = store.addresses.value[one.id] ?? [];
      const failed = tests.failed.map(({ name, log }) => ({ name: hideAddresses(name, addresses), log: hideAddresses(log, addresses) }));
      one.redTests = (one.redTests ?? 0) + 1;
      if (one.redTests >= 2) one.always = true;
      const reason = `These tests failed at GitHub:\n${failed.map((test) => `## ${test.name}\n${test.log}`).join("\n\n")}`;
      store.step(one, { who: "GitHub", what: "A test failed", detail: reason, bad: true });
      return sendBack(one, reason);
    }
    if (tests.state !== "green") {
      if (tests.none && Date.now() - one.waiting > NO_TESTS_MS) stop(one, "GitHub started no tests for it, so it was not merged.", "The tests never started.");
      return;
    }
    if (one.lane !== "fast" && one.verdict !== "PASS") return stop(one, "It needs the checker's yes and does not have it.", "The checker still needs to say the change works.");
    if (!state.mergeable) return;
    const work = afterGithub(one, (mayWrite) => github.merge(where, one.pull, one.head, `${one.id}: ${one.title} (#${one.pull})`, mayWrite), (ticket, commit) => {
      if (commit) return merged(ticket, commit);
    });
    merging.set(one.id, work);
    try {
      await work;
    } finally {
      merging.delete(one.id);
    }
  }

  function merged(one, commit) {
    const mergedAt = Date.now();
    endWork(one, mergedAt);
    if (Object.hasOwn(store.addresses.value, one.id)) {
      delete store.addresses.value[one.id];
      store.addresses.save();
    }
    Object.assign(one, { status: "merged", mergedAt, commit, claim: undefined, note: undefined, problem: undefined });
    answerCards(one, "merged", "Merged", one.mergedAt);
    store.step(one, { who: "GitHub", what: "All tests passed. It went in." });
    try {
      recordFeature(store, one);
    } catch (error) {
      log(`${one.id}: Could not save its project feature. ${error.message}`);
    }
    tell(one, "Merged", one.builtTldr ?? one.tldr, "green", { facts: { "Pull request": one.pull && `#${one.pull}` }, links: { "See the change": one.pull && `https://github.com/${project(one.project).repo}/pull/${one.pull}` } });
    const where = project(one.project);
    return afterGithub(one, () => github.dropBranch(where, branchOf(one)).catch((error) => error), (ticket, error) => {
      if (error) log(`${ticket.id}: ${error.message}`);
      onMerged(where, ticket);
    });
  }

  let looking;
  async function look() {
    if (looking) return looking;
    looking = (async () => {
      for (const one of store.all()) {
        try {
          await lookAt(one);
        } catch (error) {
          log(`${one.id}: ${error.message}`);
        }
      }
    })();
    try {
      await looking;
    } finally {
      looking = undefined;
    }
  }

  const waiting = new Map();
  function jobEnded(one, outcome) {
    waiting.get(one.id)?.(outcome);
    waiting.delete(one.id);
  }
  function askCheck(details) {
    const made = add({ ...details, by: "Achentic", front: Date.now() });
    if (made.job === "features") return made;
    return new Promise((resolve) => waiting.set(made.id, resolve));
  }
  for (const one of store.all()) {
    if (one.job && one.job !== "features" && OPEN.has(one.status)) store.save(Object.assign(one, { status: "dropped" }));
    else if (syncGithubClock(one)) store.save(one);
  }

  function featureStatus(id) {
    if (featuresFound(store, id)) return { status: "The features have already been found." };
    const { ais } = project(id);
    if (!Object.values(store.machines.value).some(({ ai }) => Object.hasOwn(AIS, ai) && ais.includes(ai))) {
      const names = ais.filter((ai) => Object.hasOwn(AIS, ai)).map((ai) => AIS[ai]);
      const missing = names.length ? `Finding the features needs a computer with ${new Intl.ListFormat("en", { type: "disjunction" }).format(names)}.`
        : "Allow an AI to build this project before finding its features.";
      return { status: missing, missing };
    }
    const jobs = store.all().filter((one) => one.project === id && one.job === "features");
    const one = jobs.find((one) => one.status === "queued" || one.status === "working");
    if (one?.status === "working" && isOn(one.machine)) return { status: "Finding the features." };
    if (one) return { status: "Waiting for a computer that can find the features." };
    return { canFind: true, problem: jobs.find((one) => one.status === "stopped")?.problem };
  }

  function findFeatures(id, live) {
    const { status, missing, canFind } = featureStatus(id);
    if (missing) throw new Refused(missing);
    if (!canFind) return { status };
    askCheck({ project: id, text: "Find the features", job: "features", live: live && { commit: live.commit, at: live.at },
      sourceAt: live?.at ?? Date.now(), reported: reportedFeatures(store, id) });
    return { status: featureStatus(id).status };
  }

  function finishFinder(one, problem) {
    endWork(one);
    Object.assign(one, { status: problem ? "stopped" : "merged", problem, claim: undefined });
    store.save(one);
  }

  function releaseFinder(one) {
    if (featuresFound(store, one.project)) finishFinder(one);
    else if (one.findingWith) finishFinder(one, finderFailed);
    else {
      endWork(one);
      store.save(Object.assign(one, { status: "queued", claim: undefined, machine: undefined }));
    }
  }

  function reportFinder(id, one, { kind, ai, outcome }) {
    const allowed = (kind) => Object.hasOwn(AIS, kind) && project(one.project).ais.includes(kind);
    if (kind === "finding") {
      if (one.findingWith || live.get(id)?.ai !== ai || !allowed(ai) || isPaused(one)) return { order: "leave" };
      one.findingWith = ai;
      store.save(one);
    } else if (kind === "paused") releaseFinder(one);
    else if (kind === "checked") {
      if (featuresFound(store, one.project)) {
        finishFinder(one);
        return { order: "go on" };
      }
      let problem = finderFailed;
      if (outcome && allowed(one.findingWith)) {
        try {
          saveFeatures(store, one.project, one.sourceAt, outcome);
          problem = undefined;
        } catch (error) {
          log(`${one.id}: ${error.message}`);
        }
      }
      finishFinder(one, problem);
    } else return { order: "leave" };
    return { order: "go on" };
  }

  function change(id, action, input = {}) {
    const one = request(id);
    if (one.job === "features") throw new Refused("Use the project's Features page for this job.");
    const say = (what) => {
      const at = Date.now();
      answerCards(one, action, what, at);
      store.step(one, { who: "You", what, at, from: input.from });
    };
    const addWords = (words) => {
      one.text += ADDED_LATER + words;
      one.checkSession = undefined;
      one.checkedAt = undefined;
    };
    const can = (...statuses) => {
      if (!statuses.includes(one.status)) throw new Refused(`${id} is ${one.status}, so this cannot be done now`);
    };
    const acts = {
      yes() {
        can("idea");
        one.status = "queued";
        say("Said yes");
      },
      drop() {
        can("idea", "queued", "stopped", "working", "github");
        const pull = one.pull;
        endWork(one);
        Object.assign(one, { status: "dropped", claim: undefined, note: undefined });
        say("Dropped it. Its branch is kept.");
        if (pull) afterGithub(one, () => github.close(project(one.project), pull)).catch((error) => log(`${id}: ${error.message}`));
      },
      up() {
        can("queued");
        const queue = order();
        const seen = new Set();
        const earlier = [];
        function visit(ticket) {
          if (!ticket || seen.has(ticket.id) || ["merged", "dropped"].includes(ticket.status)) return;
          seen.add(ticket.id);
          if (input.both === true) for (const waiting of ticket.after ?? []) visit(store.requests.get(waiting));
          if (ticket.status === "queued") earlier.push(ticket);
        }
        visit(one);
        let front = Math.max(Date.now(), queue[0]?.front ?? 0) + earlier.length;
        for (const ticket of earlier) {
          ticket.front = front--;
          store.step(ticket, { who: "You", what: ticket === one ? "Moved it up" : `Moved it up for ${id}`, from: input.from });
        }
      },
      pause() {
        can("queued", "working", "github");
        one.paused = true;
        syncGithubClock(one);
        say("Paused it");
      },
      resume() {
        one.paused = false;
        syncGithubClock(one);
        say("Let it go on");
      },
      again() {
        if (one.status === "merged") throw new Refused(`${id} is merged. Ask for the change as a new request`);
        can("stopped");
        const words = input.note?.trim();
        if (words) addWords(words);
        Object.assign(one, { status: "queued", tries: 0, quickTries: 0, clashes: 0, stopReason: undefined, problem: undefined, feedback: [words && `The owner says: ${words}`, one.feedback].filter(Boolean).join("\n\n") || "Go on from the work that is there." });
        say(words ? `Try again: ${firstLine(words)}` : "Try again");
      },
      note() {
        if (one.status === "merged") throw new Refused(`${id} is merged. Use add to ask for a new ticket.`);
        can("idea", "queued", "working", "github", "stopped");
        const words = input.note?.trim();
        if (!words) throw new Refused("The note has no words");
        addWords(words);
        if (one.status === "github" || one.status === "working" || one.head || one.session || one.summary) one.feedback = [one.feedback, `The owner added: ${words}`].filter(Boolean).join("\n\n");
        if (["github", "working"].includes(one.status)) {
          endWork(one);
          Object.assign(one, { status: "queued", ready: false, claim: undefined, note: undefined });
        }
        say(`Added: ${firstLine(words)}`);
      },
      over() {
        can("queued", "stopped", "working");
        endWork(one);
        Object.assign(one, { status: "queued", machine: undefined, claim: undefined, tries: 0 });
        say("Gave it to another computer");
      },
      check() {
        one.always = true;
        say("Asked for the full check");
      },
      tldr() {
        const words = shortWords(input.note);
        const title = typeof input.title === "string" && firstLine(input.title).trim();
        if (!words || (input.title !== undefined && !title)) throw new Refused("Give the ticket a short summary and, if supplied, a title.");
        one.tldr = words;
        if (one.builtTldr || one.status === "merged") one.builtTldr = words;
        if (title) Object.assign(one, { title, titleEdited: true });
        one.wordsEdited = (one.wordsEdited ?? 0) + 1;
        say("Corrected the ticket’s words");
      },
    };
    if (!Object.hasOwn(acts, action)) throw new Refused(`Achentic does not know ${action}`);
    acts[action]();
    return one;
  }

  function set(input, from) {
    const { value, save } = store.settings;
    if (input.adjust === 1 || input.adjust === -1) {
      const move = (count) => Math.min(MAX_WORKERS, Math.max(0, count + input.adjust));
      if (input.computer) {
        if (!Object.hasOwn(store.machines.value, input.computer) && !live.has(input.computer)) throw new Refused("That computer is no longer here.");
        value.computerWorkers = { ...value.computerWorkers, [input.computer]: move(computerWorkers(input.computer, live.get(input.computer)?.slots)) };
      } else if (input.project) {
        const { id, workers } = project(input.project);
        value.projectWorkers = { ...value.projectWorkers, [id]: move(workers) };
      } else value.most = Math.max(1, move(value.most));
      return save();
    }
    const scope = typeof input.paused === "boolean" ? {} : input.project && typeof input.pausedProject === "boolean" ? project(input.project) : undefined;
    const before = scope?.id ? value.pausedProjects.includes(scope.id) : value.paused;
    const paused = scope?.id ? input.pausedProject : input.paused;
    if (typeof input.paused === "boolean") value.paused = input.paused;
    if (limit(input.most) && input.most > 0) value.most = input.most;
    if (input.project && typeof input.pausedProject === "boolean") value.pausedProjects = [...value.pausedProjects.filter((one) => one !== project(input.project).id), ...(input.pausedProject ? [input.project] : [])];
    if (input.project && Array.isArray(input.ais) && input.ais.every((ai) => ["claude", "codex", "grok"].includes(ai))) {
      store.projects.value[project(input.project).id].ais = input.ais;
      store.projects.save();
    }
    save();
    if (scope) {
      const what = paused ? `Paused ${scope.name ?? "everything"}` : `Let ${scope.name ?? "everything"} go on`;
      const at = Date.now();
      for (const one of store.all().filter((one) => OPEN.has(one.status) && (!scope.id || one.project === scope.id))) {
        const clockChanged = syncGithubClock(one, at);
        if (before !== paused) store.step(one, { who: "You", what, from, at });
        else if (clockChanged) store.save(one);
      }
    }
  }

  const asking = new Map();
  function askToJoin({ name, proof }) {
    const shown = String(name ?? "").trim().slice(0, 40);
    const id = shown.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!id || id === "mac-mini" || !/^[0-9a-f]{64}$/.test(proof ?? "")) throw new Refused("Give the computer a name of its own");
    if (!asking.has(id) && joining().length >= MOST_ASKING) throw new Refused("Too many computers ask at once");
    asking.set(id, { id, name: shown, proof, at: Date.now() });
  }

  const joining = () => [...asking.values()].filter((one) => Date.now() - one.at < ASKS_MS).map(({ id, name, proof }) => ({ id, name, code: codeOf(proof) }));

  function allowMachine({ id, code }) {
    const one = asking.get(id);
    if (!one || codeOf(one.proof) !== code) throw new Refused("That computer does not ask any more. Look again.");
    store.machines.value[id] = { id, name: one.name, key: one.proof };
    store.machines.save();
    asking.delete(id);
  }

  function dropMachine(id) {
    delete store.machines.value[id];
    live.delete(id);
    store.machines.save();
    for (const one of store.all()) {
      if (one.job === "features" && one.status === "working" && one.machine === id) releaseFinder(one);
    }
  }

  function machineOf(key) {
    if (!key) return undefined;
    const asked = digest(key);
    return Object.values(store.machines.value).find((one) => one.key && timingSafeEqual(Buffer.from(one.key, "hex"), asked))?.id;
  }

  function computers() {
    const ids = new Set([...Object.keys(store.machines.value), ...live.keys()]);
    return [...ids].map((id) => {
      const { key, ...known } = store.machines.value[id] ?? machine(id);
      const { ai, memory, disk, version, slots, seen } = live.get(id) ?? {};
      return { ...known, ai, memory, disk, shortage: lowRoom({ disk, memory }), version: known.installed?.version ?? version, slots: computerWorkers(id, slots), seen, on: isOn(id), helper: key !== undefined };
    });
  }

  return { store, project, request, order, add, claim, ping, report, account, hasCommit, look, change, set, merging: (id) => merging.get(id), askToJoin, joining, allowMachine, dropMachine, machineOf, computers, askCheck, findFeatures, featureStatus, isPaused, isOn, waitingForStep };
}

export const branchOf = (one) => `agent/${one.id}`;
