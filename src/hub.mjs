import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { isReleaseKind } from "../page/releases.mjs";
import { GITHUB_WAIT, legacyCodex, ownerSource, roundWords, ticketActor, workClock } from "../page/tickets.mjs";
import { featureNote, featuresDiscovered, finderProblems, recordFeature, reportedFeatures, saveFeatures, screenPath } from "./features.mjs";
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
const RERUN_NOTE = "The failed test runs once more";
const OPEN = new Set(["idea", "queued", "working", "github", "stopped"]);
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
const AI_NAMES = { claude: "Claude", codex: "ChatGPT", grok: "Grok" };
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
  const pullUpdates = new Map();
  const { value: settings, save: saveSettings } = store.settings;
  delete settings.most;
  for (const [limits, pauses] of [["projectWorkers", "pausedProjects"], ["computerWorkers", "pausedComputers"]]) {
    for (const [id, count] of Object.entries(settings[limits])) {
      if (count !== 0) continue;
      settings[limits][id] = 1;
      if (!settings[pauses].includes(id)) settings[pauses].push(id);
      saveSettings();
    }
  }

  function trackPull(id, work) {
    pullUpdates.set(id, work);
    const clear = () => { if (pullUpdates.get(id) === work) pullUpdates.delete(id); };
    work.then(clear, clear);
    return work;
  }

  const project = (id) => {
    const found = Object.hasOwn(store.projects.value, id) && store.projects.value[id];
    if (!found) throw new Refused(`There is no project named ${id}. Known: ${Object.keys(store.projects.value).join(", ") || "none"}`);
    const info = { id, name: id, ais: ["claude"], base: "main", checks: [], ...found };
    const workers = Object.hasOwn(settings.projectLimits, id) ? settings.projectLimits[id]
      : Object.hasOwn(settings.projectWorkers, id) ? settings.projectWorkers[id]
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
    const made = { id, project: name, text: text.trim(), title: title?.trim() || firstLine(text), tldr: shortWords(tldr) ?? shortWords(text.trim().replace(/^#+\s*/, ""), 1), by, kind: isReleaseKind(kind) ? kind : "improved", status: idea ? "idea" : "queued", created: Date.now(), after, always: full, hard, source, job, from, tries: 0, steps: [], ...rest };
    store.step(made, { who: ticketActor(from) ?? (by === "owner" ? "You" : by), from, what: idea ? "Suggested. It waits for your yes" : "Asked" });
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
  const canTake = (one, id, ai, facts, counts) => {
    if (pullUpdates.has(one.id) || isPaused(one) || !isFree(one)) return false;
    const { ais, workers } = project(one.project);
    if (one.machine !== undefined && one.machine !== id) {
      const previousAI = store.machines.value[one.machine]?.ai;
      if (!previousAI || ais.includes(previousAI)) return false;
    }
    return ais.includes(ai) && (workers === null || (counts.get(one.project)?.length ?? 0) < workers)
      && (one.job !== "features" || (facts.features === true && Object.hasOwn(AI_NAMES, ai)));
  };
  const computerWorkers = (id, slots) => {
    const { computerWorkers } = settings;
    if (Object.hasOwn(computerWorkers, id)) return computerWorkers[id];
    const defaultWorkers = id === "mac-mini" ? 4 : id === "windows-pc" ? 8 : 2;
    return slots !== 2 && Number.isSafeInteger(slots) && slots > 0 ? slots : defaultWorkers;
  };
  const computerMaximum = (id, slots, totalMemory) => Math.max(computerWorkers(id, slots),
    Object.hasOwn(settings.computerFloors, id) ? settings.computerFloors[id] : 1,
    Number.isFinite(totalMemory) ? Math.floor(totalMemory / 4) : 1);
  const projectPlaces = (ais) => [...live].reduce((sum, [id, { ai, slots }]) =>
    sum + (isOn(id) && ais.includes(ai) ? computerWorkers(id, slots) : 0), 0);

  function migrateProjectLimits() {
    let changed = false;
    for (const id of Object.keys(store.projects.value)) {
      if (Object.hasOwn(settings.projectLimits, id)) continue;
      const { ais, workers } = project(id);
      const places = projectPlaces(ais);
      if (!places) continue;
      settings.projectLimits[id] = workers >= places ? null : workers;
      changed = true;
    }
    if (changed) saveSettings();
  }

  function seeComputer(id, facts) {
    const own = machine(id);
    const reading = { ...live.get(id), ...facts, seen: Date.now() };
    live.set(id, reading);
    if (reading.slots === 0 && !Object.hasOwn(settings.computerWorkers, id)) {
      settings.computerWorkers[id] = 1;
      if (!settings.pausedComputers.includes(id)) settings.pausedComputers.push(id);
      saveSettings();
    }
    if (Object.hasOwn(AI_NAMES, reading.ai) && own.ai !== reading.ai) {
      own.ai = reading.ai;
      store.machines.save();
    }
    return reading;
  }

  function claim(id, { active = [], ai, free = true, fresh, installed, ...facts }) {
    const own = machine(id);
    const lastSeen = live.get(id)?.seen;
    const reading = seeComputer(id, { ...facts, ai, free, installed });
    if (installed && (installed.commit !== own.installed?.commit || installed.version !== own.installed?.version)) {
      own.installed = { version: installed.version, commit: installed.commit };
      store.machines.save();
    }
    for (const one of store.all()) {
      if (one.status !== "working" || one.machine !== id || active.includes(one.id)) continue;
      if (one.job === "features") {
        releaseFinder(one, "offline");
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
    if (!free || lowRoom(reading) || own.hold?.until > Date.now() || settings.pausedComputers.includes(id)) return undefined;
    const working = store.all().filter((one) => one.status === "working");
    if (working.filter((one) => one.machine === id).length >= computerWorkers(id, reading.slots)) return undefined;
    own.hold = undefined;
    const counts = Map.groupBy(working, (one) => one.project);
    const next = order().find((one) => !active.includes(one.id) && canTake(one, id, ai, facts, counts));
    if (!next) return undefined;
    const { worked } = workClock(next);
    const since = Date.now();
    if (next.machine !== undefined && next.machine !== id) {
      Object.assign(next, { session: undefined, checkSession: undefined, sessionAt: undefined });
    }
    Object.assign(next, { status: "working", machine: id, claim: randomUUID(), note: "Starts", now: { phase: next.job ? "Checking" : "Preparing", since }, since, workedMs: worked });
    store.save(next);
    const claimed = structuredClone(next);
    const builder = claimed.steps?.findLast((step) => step.who === "Builder" && step.detail);
    claimed.builderPlain = builder?.plain ?? builder?.plainDraft;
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

  function ping(id, { jobs = [], cpu, ...facts }) {
    const finishing = jobs.filter((job) => job.finishing && held(id, job)).map((job) => job.request);
    const reading = cpu === null ? live.get(id)?.cpu : Number.isFinite(cpu) && cpu >= 0 && cpu <= 100 ? Math.round(cpu) : undefined;
    seeComputer(id, { ...facts, cpu: reading, finishing });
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
    for (const name of ["session", "sessionAt", "checkSession", "checkClock", "checkedAt", "head", "lane", "why", "deep", "summary", "verdict", "kind", "remarks", "feedback", "files"]) if (name in patch) one[name] = patch[name] ?? undefined;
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
    const removed = shortWords(patch.removed, 1);
    if (removed || (kind === "built" && patch.changed && patch.removed === null)) one.removed = removed;
    remember(one, job.activity);
    if (!isReleaseKind(one.kind)) one.kind = "improved";
    const failedCount = job.quick ? "quickTries" : "tries";
    if (kind === "failed") {
      one[failedCount] = (one[failedCount] ?? 0) + 1;
      one.problem = `${job.quick ? "A check" : "The checker"} found a problem. The builder will fix it and try again.`;
    }
    const builderPlain = step?.who === "Checker" && roundWords(patch.builderPlain);
    if (builderPlain) {
      const builder = one.steps?.findLast((entry) => entry.who === "Builder" && entry.detail);
      if (builder) builder.plain = builderPlain;
    }
    if (step) {
      const { usageSession, resumed, cost, from, who, ...entry } = step;
      entry.who = ["Builder", "Checker", "Quick checks"].includes(who) ? who : "Achentic";
      if (["codex", "claude"].includes(entry.ai) && /^[0-9a-f-]{36}$/i.test(usageSession ?? "") && Number.isSafeInteger(entry.tokens) && entry.tokens >= 0) {
        const totals = (one.sessionUsage ??= {});
        const previous = totals[usageSession];
        totals[usageSession] = entry.tokens;
        if (previous !== undefined && entry.tokens >= previous) entry.tokens -= previous;
        else if (previous === undefined && resumed && one.steps?.some((old) => old.who === entry.who && (
          entry.ai === "codex" ? legacyCodex(old) : old.ai === "claude" && Number.isFinite(old.tokens)
        ))) entry.tokens = undefined;
        entry.counted = true;
      }
      store.step(one, { ...entry, plain: roundWords(step.plain) });
    }
    else store.save(one);
    if (kind === "pushed") {
      one.quickTries = 0;
      return (await openPull(one)) ?? { order: "leave" };
    }
    if (kind === "ready") {
      const waiting = Date.now();
      Object.assign(one, { ready: true, feedback: undefined, problem: undefined, status: "github", claim: undefined, note: GITHUB_WAIT, waiting });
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
    return afterGithub(one, (mayWrite) => one.pull ?? trackPull(one.id, github.open(where, fields, mayWrite)), (ticket, pull) => {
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
    const rerun = one.testReruns?.[one.head];
    return afterGithub(one, () => github.tests(where, one.head, { mayRerun: !rerun, rerun }), (ticket, tests) => useTests(ticket, where, state, tests));
  }

  async function useTests(one, where, state, tests) {
    if (isPaused(one)) return;
    const head = one.head;
    const addresses = store.addresses.value[one.id] ?? [];
    one.tested = { head, state: tests.state, done: tests.done, total: tests.total };
    if (tests.retry) {
      const runs = tests.retry.map(({ names, ...run }) => ({ ...run, names: names.map((name) => hideAddresses(name, addresses)) }));
      const rerun = { runs, until: Date.now() + NO_TESTS_MS };
      (one.testReruns ??= {})[head] = rerun;
      one.note = RERUN_NOTE;
      one.tested.state = "rerunning";
      store.save(one);
      return afterGithub(one, (mayWrite) => Promise.all(rerun.runs.map(({ id }) => github.rerunFailed(where, id, mayWrite))), (ticket, accepted) => {
        rerun.runs = rerun.runs.filter((_, i) => accepted[i]);
        store.save(ticket);
        if (!rerun.runs.length) return useTests(ticket, where, state, { ...tests, retry: undefined });
      });
    }
    if (tests.state === "rerunning") return;
    const rerun = one.testReruns?.[head];
    if (tests.state === "red") {
      if (rerun) one.testReruns[head] = {};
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
    if (rerun?.runs) {
      one.testReruns[head] = {};
      one.note = GITHUB_WAIT;
      if (tests.flaky?.length) store.step(one, { who: "GitHub", what: "These tests failed by chance and passed the second time", detail: [...new Set(tests.flaky)].join("\n") });
      else store.save(one);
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
          if (one.job === "features" && one.status === "working" && finderOffline(one)) releaseFinder(one, "offline");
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
    const made = add({ ...details, by: "Achentic", front: details.job === "features" ? undefined : Date.now() });
    if (made.job === "features") return made;
    return new Promise((resolve) => waiting.set(made.id, resolve));
  }
  for (const one of store.all()) {
    if (one.job && one.job !== "features" && OPEN.has(one.status)) store.save(Object.assign(one, { status: "dropped" }));
    else if (syncGithubClock(one)) store.save(one);
  }

  const finderOffline = (one) => !isOn(one.machine) && Date.now() - Math.max(live.get(one.machine)?.seen ?? 0, one.since ?? 0) >= OFFLINE_MS;

  function featureStatus(id) {
    const where = project(id);
    const { ais } = where;
    const count = featuresDiscovered(store, id);
    if (count) return { state: "done", count };
    const jobs = store.all().filter((one) => one.project === id && one.job === "features").sort((a, b) => a.created - b.created);
    const one = jobs.findLast((one) => ["queued", "working"].includes(one.status)) ?? jobs.at(-1);
    if (one?.status === "working") {
      if (finderOffline(one)) return { state: "failed", status: finderProblems.offline };
      const computer = machine(one.machine);
      return { state: "working", ai: AI_NAMES[one.findingWith ?? computer.ai] ?? "The AI",
        computer: computer.name, since: one.since, reading: Boolean(one.findingWith) };
    }
    if (one?.status === "stopped") return { state: "failed", status: finderProblems[one.finderFailure] ?? finderProblems.answer };
    if (one?.status === "merged") return { state: "empty", status: "No features were found in the code." };
    const eligible = computers().filter(({ ai }) => Object.hasOwn(AI_NAMES, ai) && ais.includes(ai));
    if (one?.status === "queued") {
      const waiting = (status) => ({ state: "waiting", status });
      if (settings.paused) return waiting("Everything is paused.");
      if (settings.pausedProjects.includes(id)) return waiting(`${where.name} is paused.`);
      const working = store.all().filter(({ status }) => status === "working");
      const counts = Map.groupBy(working, (job) => job.project);
      const active = Map.groupBy(working, (job) => job.machine);
      const update = target();
      const now = Date.now();
      let candidates = eligible;
      const reasons = [
        [(pc) => !pc.paused, (pc) => `${pc.name} is paused.`],
        [(pc) => pc.on, (pc) => `The ${pc.name} is switched off.`],
        [(pc) => !(pc.hold?.plan && pc.hold.until > now), (pc) => `The ${AI_NAMES[pc.ai]} plan is used up.`, (pc) => ({ until: pc.hold.until })],
        [(pc) => !pc.shortage, (pc) => `The ${pc.name} does not have enough ${pc.shortage}.`],
        [(pc) => {
          const installed = live.get(pc.id)?.installed;
          return !pc.helper || !update || !installed || (installed.commit === update.commit && installed.version === update.version);
        }, (pc) => `The ${pc.name} is being updated.`],
        [(pc) => (active.get(pc.id)?.length ?? 0) < pc.slots, (pc) => pc.slots === 1
          ? `The only place on the ${pc.name} is busy.` : `All ${pc.slots} places of the ${pc.name} are busy.`],
      ];
      for (const [available, reason, more] of reasons) {
        const remaining = candidates.filter(available);
        if (candidates.length && !remaining.length) return { ...waiting(reason(candidates[0])), ...more?.(candidates[0]) };
        candidates = remaining;
      }
      const ready = candidates.filter((pc) => live.get(pc.id)?.features && live.get(pc.id)?.free !== false && !(pc.hold?.until > now));
      if (where.workers !== null && (counts.get(id)?.length ?? 0) >= where.workers) return waiting(`All places for ${where.name} are busy.`);
      const queue = order();
      const before = queue.slice(0, queue.indexOf(one));
      const tickets = before.filter((job) => !job.job && ready.some((pc) => canTake(job, pc.id, pc.ai, live.get(pc.id), counts))).length;
      if (tickets) return waiting(tickets === 1 ? "1 ticket is before it." : `${tickets} tickets are before it.`);
      if (ready.length) return waiting("It is next in line.");
      return waiting("Waiting for a computer that can find the features.");
    }
    if (!eligible.length) {
      const names = ais.filter((ai) => Object.hasOwn(AI_NAMES, ai)).map((ai) => AI_NAMES[ai]);
      const missing = names.length ? `Finding the features needs a computer with ${new Intl.ListFormat("en", { type: "disjunction" }).format(names)}.`
        : "Allow an AI to build this project before finding its features.";
      return { status: missing, missing };
    }
    return { canFind: true };
  }

  function findFeatures(id, live) {
    const existing = store.all().find((one) => one.project === id && one.job === "features" && one.status === "working");
    if (existing && finderOffline(existing)) releaseFinder(existing, "offline");
    const { status, state, missing, canFind } = featureStatus(id) ?? {};
    if (missing) throw new Refused(missing);
    if (!canFind && !["empty", "failed"].includes(state)) return { status };
    askCheck({ project: id, text: "Find the features", job: "features", live: live && { commit: live.commit, at: live.at },
      sourceAt: live?.at ?? Date.now(), reported: reportedFeatures(store, id) });
    return { status: featureStatus(id).status };
  }

  function finishFinder(one, failure) {
    endWork(one);
    Object.assign(one, { status: failure ? "stopped" : "merged", finderFailure: failure, claim: undefined });
    store.save(one);
  }

  function releaseFinder(one, failure) {
    if (featuresDiscovered(store, one.project)) finishFinder(one);
    else if (failure) finishFinder(one, failure);
    else {
      endWork(one);
      store.save(Object.assign(one, { status: "queued", claim: undefined, machine: undefined, findingWith: undefined }));
    }
  }

  function reportFinder(id, one, { kind, ai, outcome }) {
    const allowed = (kind) => Object.hasOwn(AI_NAMES, kind) && project(one.project).ais.includes(kind);
    if (kind === "finding") {
      if (one.findingWith || live.get(id)?.ai !== ai || !allowed(ai) || isPaused(one)) return { order: "leave" };
      one.findingWith = ai;
      store.save(one);
    } else if (kind === "paused") releaseFinder(one);
    else if (kind === "checked") {
      if (featuresDiscovered(store, one.project)) {
        finishFinder(one);
        return { order: "go on" };
      }
      let failure = Object.hasOwn(finderProblems, outcome?.failure) ? outcome.failure : "answer";
      if (!outcome?.failure && outcome && allowed(one.findingWith)) {
        try {
          saveFeatures(store, one.project, one.sourceAt, outcome);
          failure = undefined;
        } catch (error) {
          failure = "list";
          log(`${one.id}: ${error.message}`);
        }
      }
      if (one.findingWith) {
        const now = Date.now();
        if (failure === "limit" && Number.isFinite(outcome.until) && outcome.until > now) {
          machine(id).hold = { plan: true, until: Math.min(outcome.until, now + 6 * 60 * 60_000) };
          store.machines.save();
        }
        one.steps.push({ at: now, ai: one.findingWith, tokens: Number.isSafeInteger(outcome?.tokens) && outcome.tokens >= 0 ? outcome.tokens : undefined, counted: true });
      }
      finishFinder(one, failure);
    } else return { order: "leave" };
    return { order: "go on" };
  }

  function change(id, action, input = {}) {
    const one = request(id);
    if (one.job === "features") throw new Refused("Use the project's Features page for this job.");
    const { from } = input;
    const who = ticketActor(from) ?? "You";
    const say = (what, detail) => {
      const at = Date.now();
      answerCards(one, action, what, at);
      store.step(one, { who, what, at, from, detail });
    };
    const addWords = (words) => {
      one.text += ADDED_LATER + words;
      one.checkSession = undefined;
      one.checkClock = undefined;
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
        const opening = pullUpdates.get(id);
        endWork(one);
        Object.assign(one, { status: "dropped", droppedAt: Date.now(), claim: undefined, note: undefined });
        say("Dropped it. Its branch is kept.");
        if (pull || opening) trackPull(id, Promise.resolve(opening).catch(() => undefined).then(async (opened) => {
          if (pull || opened) await github.close(project(one.project), pull ?? opened);
        }).catch((error) => log(`${id}: ${error.message}`)));
      },
      bring() {
        can("dropped");
        Object.assign(one, {
          status: "queued", droppedAt: undefined, paused: false, pull: undefined, ready: false, tested: undefined,
          tries: 0, quickTries: 0, clashes: 0, stopReason: undefined, problem: undefined,
        });
        say("Brought it back");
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
          store.step(ticket, { who, what: ticket === one ? "Moved it up" : `Moved it up for ${id}`, from });
        }
      },
      pause() {
        can("queued", "working", "github");
        const detail = typeof input.note === "string" ? input.note.trim() : undefined;
        if (from !== undefined && !ownerSource(from)) {
          const last = one.steps?.findLast((step) => ownerSource(step.from) && ["Let it go on", "Paused it"].includes(step.what));
          if (last?.what === "Let it go on" && input.ownerAsked !== true) {
            throw new Refused(`The owner let it go on at ${new Date(last.at).toTimeString().slice(0, 5)}.`);
          }
          if (!detail) throw new Refused(`Give a reason in plain words: pause ${id} "why"`);
        }
        one.paused = true;
        syncGithubClock(one);
        say("Paused it", detail);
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

  const undoable = new Map();

  function changed(field, message, restore) {
    const id = randomUUID();
    undoable.set(field, { id, restore, until: Date.now() + 6000 });
    setTimeout(() => {
      if (undoable.get(field)?.id === id) undoable.delete(field);
    }, 6000).unref();
    return { message, undo: id };
  }

  function undo(id) {
    const entry = [...undoable].find(([, change]) => change.id === id);
    if (!entry || entry[1].until <= Date.now()) throw new Refused("That change can no longer be undone.");
    const [field, { restore }] = entry;
    restore();
    undoable.delete(field);
    return { message: "Change undone." };
  }

  function setPause(list, id, paused) {
    settings[list] = settings[list].filter((one) => one !== id);
    if (paused) settings[list].push(id);
  }

  function pauseWork(where, paused, from, note) {
    const before = where ? settings.pausedProjects.includes(where.id) : settings.paused;
    if (before === paused) return;
    if (where) setPause("pausedProjects", where.id, paused);
    else settings.paused = paused;
    saveSettings();
    const name = where?.name ?? "everything";
    const what = paused ? `Paused ${name}` : `Let ${name} go on`;
    const detail = paused && typeof note === "string" ? note.trim() : undefined;
    const at = Date.now();
    for (const one of store.all()) {
      if (!OPEN.has(one.status) || (where && one.project !== where.id)) continue;
      syncGithubClock(one, at);
      store.step(one, { who: ticketActor(from) ?? "You", what, from, at, detail });
    }
  }

  function set(input, from, note) {
    const { adjust, computer, project: id, ai, allow, paused, pausedProject, pausedComputer } = input;
    if (computer !== undefined && typeof computer !== "string") throw new Refused("Give a computer ID as text.");
    if (id !== undefined && typeof id !== "string") throw new Refused("Give a project ID as text.");
    if ("most" in input || (adjust !== undefined && !computer && !id)) {
      throw new Refused("The total setting is gone. It is the sum of the computers that are on and taking tickets.");
    }
    const fields = [adjust, ai, paused, pausedProject, pausedComputer].filter((one) => one !== undefined);
    if (fields.length !== 1 || (computer && id) || "ais" in input) throw new Refused("Choose one setting to change.");
    if (adjust !== undefined && adjust !== -1 && adjust !== 1) throw new Refused("Change the number one place at a time.");

    if (computer) {
      const one = store.machines.value[computer];
      if (!one || !isOn(computer)) throw new Refused("That computer is switched off.");
      const { slots, totalMemory } = live.get(computer);
      if (typeof pausedComputer === "boolean") {
        const before = settings.pausedComputers.includes(computer);
        setPause("pausedComputers", computer, pausedComputer);
        saveSettings();
        return changed(`computer-pause/${computer}`, pausedComputer ? `${one.name} is paused.` : `${one.name} takes new tickets again.`, () => {
          setPause("pausedComputers", computer, before);
          saveSettings();
        });
      }
      if (!adjust) throw new Refused("Choose how this computer takes tickets.");
      const current = computerWorkers(computer, slots);
      const next = current + adjust;
      if (next < 1) throw new Refused("A computer needs at least one place. To stop it, press Pause.");
      if (next > computerMaximum(computer, slots, totalMemory)) throw new Refused("This is the most it handles well.");
      if (!Object.hasOwn(settings.computerFloors, computer)) settings.computerFloors[computer] = current;
      settings.computerWorkers[computer] = next;
      saveSettings();
      const busy = store.all().filter((job) => job.status === "working" && job.machine === computer).length;
      const message = busy > next ? `${one.name}: ${busy} being finished. After that it takes ${next} at once.` : `${one.name} takes ${next} at once.`;
      return changed(`computer-limit/${computer}`, message, () => {
        settings.computerWorkers[computer] = current;
        saveSettings();
      });
    }

    if ((!id && typeof paused === "boolean") || (id && typeof pausedProject === "boolean")) {
      const where = id ? project(id) : undefined;
      const before = where ? settings.pausedProjects.includes(id) : settings.paused;
      const next = where ? pausedProject : paused;
      const name = where?.name ?? "Everything";
      pauseWork(where, next, from, note);
      return changed(`pause/${id ?? ""}`, next ? `${name} is paused.` : `${name} goes on.`, () => pauseWork(where, before, from));
    }

    if (!id) throw new Refused("Choose a project to change.");
    const { name, ais, workers } = project(id);
    if (adjust) {
      const places = projectPlaces(ais);
      const current = workers === null ? places : Math.min(workers, places);
      const next = current + adjust;
      if (next < 1) throw new Refused("A project needs at least one place. To stop it, press Pause.");
      if (next > places) throw new Refused("This project already has all the places it can use.");
      const limit = next === places ? null : next;
      settings.projectLimits[id] = limit;
      saveSettings();
      const busy = store.all().filter((job) => job.status === "working" && job.project === id).length;
      const message = limit === null ? `${name} can use all ${places} places.`
        : busy > limit ? `${name}: ${busy} being finished. After that it takes ${limit} at once.`
        : `${name} takes at most ${limit} at once.`;
      return changed(`project-limit/${id}`, message, () => {
        settings.projectLimits[id] = workers;
        saveSettings();
      });
    }
    const available = computers().map((one) => one.ai);
    if (!Object.hasOwn(AI_NAMES, ai) || !available.includes(ai)) throw new Refused("No computer has that AI.");
    if (typeof allow !== "boolean" || ais.includes(ai) === allow) throw new Refused("That choice has already changed. Look again.");
    const next = allow ? [...ais, ai] : ais.filter((one) => one !== ai);
    if (!next.some((choice) => available.includes(choice))) throw new Refused(`${name} needs at least one AI. To stop it, press Pause.`);
    const words = AI_NAMES[ai];
    if (!Object.hasOwn(settings.projectLimits, id) && !Object.hasOwn(settings.projectWorkers, id)) {
      settings.projectWorkers[id] = workers;
      saveSettings();
    }
    const choose = (choices) => {
      store.projects.value[id].ais = choices;
      store.projects.save();
    };
    choose(next);
    const message = allow ? `${words} may build ${name}.` : `${words} takes no new tickets of ${name}.`;
    return changed(`project-ai/${id}`, message, () => choose(ais));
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
    undoable.delete(`remove/${id}`);
    store.machines.value[id] = { ...store.machines.value[id], id, name: one.name, key: one.proof };
    store.machines.save();
    asking.delete(id);
  }

  function dropMachine(id) {
    if (typeof id !== "string") throw new Refused("Give a computer ID as text.");
    const one = store.machines.value[id];
    if (id === "mac-mini" || !one?.key || isOn(id)) throw new Refused("Only a switched-off helper can be removed.");
    const reading = live.get(id);
    delete store.machines.value[id];
    live.delete(id);
    store.machines.save();
    for (const job of store.all()) {
      if (job.job === "features" && job.status === "working" && job.machine === id) releaseFinder(job, "offline");
    }
    return changed(`remove/${id}`, `${one.name} removed.`, () => {
      if (store.machines.value[id]) throw new Refused("That computer has already joined again.");
      store.machines.value[id] = one;
      if (reading) live.set(id, reading);
      store.machines.save();
    });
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
      const { ai = known.ai, cpu, memory, totalMemory, disk, totalDisk, version, slots, seen } = live.get(id) ?? {};
      return { ...known, ai, cpu, memory, totalMemory, disk, totalDisk, shortage: lowRoom({ disk, memory }), version: known.installed?.version ?? version,
        slots: computerWorkers(id, slots), maximum: computerMaximum(id, slots, totalMemory), paused: settings.pausedComputers.includes(id),
        seen, on: isOn(id), helper: id !== "mac-mini" && key !== undefined };
    });
  }

  return { store, project, request, order, add, claim, ping, report, account, hasCommit, look, change, set, undo, migrateProjectLimits, merging: (id) => merging.get(id), askToJoin, joining, allowMachine, dropMachine, machineOf, computers, askCheck, findFeatures, featureStatus, isPaused, isOn, waitingForStep };
}

export const branchOf = (one) => `agent/${one.id}`;
