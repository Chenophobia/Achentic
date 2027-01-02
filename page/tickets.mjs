const STAGES = ["Queued", "Building", "Checking", "Merged", "Live"];
const NAMES = new Set(["iPhone", "iPad", "iOS", "macOS", "GitHub", "ChatGPT", "TLDR"]);
const word = /[\p{L}\p{N}]+/gu;
const written = (text) => typeof text === "string" && text.trim() ? text : undefined;

function readable(text, limit, names = NAMES) {
  const words = typeof text === "string" && text.trim();
  if (!words || [...words].length > limit) return undefined;
  const marks = /[\x60/\\_={}<>|]|(?<![\p{L}\p{N}])-(?=[\p{L}\p{N}-])|[\p{L}\p{N}](?:\.+|--+)[\p{L}\p{N}]/u;
  const capitals = /[\p{L}\p{N}]\p{Lu}[\p{L}\p{N}]*\p{Ll}|\p{Ll}[\p{L}\p{N}]*\p{Lu}|(?<![\p{L}\p{N}])(?:\p{N}*\p{Lu}){4,}\p{N}*(?![\p{L}\p{N}])/u;
  const programs = /(?<![\p{L}\p{N}])(?:npm|npx|pnpm|yarn|node|deno|bun|python3?|pip|pytest|git|docker|curl|bash|powershell|cargo|(?:make|go)\s+(?:test|build|run|install))(?![\p{L}\p{N}])/iu;
  return marks.test(words) || programs.test(words) || capitals.test(words.replace(word, (part) => names.has(part) ? "Name" : part)) ? undefined : words;
}

export const ticketTitle = (one) => written(one.title) ?? "App change";
export const ticketSummary = (one) => readable(one.builtTldr, 200) ?? readable(one.tldr, 200)
  ?? written(one.builtTldr) ?? written(one.tldr) ?? "This ticket has no short summary yet.";

export function roundWords(text, one) {
  if (!text) return undefined;
  const context = one && (`${ticketTitle(one)} ${ticketSummary(one)}`.match(word) ?? []);
  const names = context && new Set([...NAMES, ...context.filter((part) => /\p{Ll}/u.test(part))]);
  return readable(text, 120, names);
}

const stepWords = (step, one) => roundWords(step?.plain, one) ?? roundWords(step?.plainDraft, one);

function stage(one) {
  if (one.status === "merged") return one.version ? 4 : 3;
  if (one.status === "github") return 2;
  if (one.status === "working") return (one.now ? one.now.phase === "Checking" : (one.job || one.pull) && !one.feedback && !one.repairing) ? 2 : 1;
  if (one.status === "stopped") {
    const failedAtGithub = one.steps?.some(({ who, bad, at }) => who === "GitHub" && bad && at >= (one.since ?? 0));
    if (one.now?.phase === "Checking" || failedAtGithub || (one.pull && !one.repairing)) return 2;
    if (one.since || one.now) return 1;
  }
  return 0;
}

export const needsYou = (one) => ["idea", "stopped"].includes(one.status) && !one.job;

export function ticketTldr(one) {
  const words = one.status === "merged" ? one.builtTldr ?? one.tldr : one.tldr;
  if (one.held && words) return "This change was taken back. It stays out until you decide to release it again.";
  return (one.status !== "dropped" && one.problem) || words;
}

export const minutes = (ms) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : `${Math.floor(ms / 3_600_000)} h ${Math.round((ms % 3_600_000) / 60_000)} min`);

export const ownerSource = (from) => from === "Mission control" || from === "Discord";
export const ticketActor = (from) => from === undefined ? undefined : ownerSource(from) ? "You" : from === "Claude" ? "Claude" : "A command";
export const GITHUB_WAIT = "Waiting for GitHub's tests";
const GITHUB_NEXT = "When they pass, it goes in by itself.";

export function workClock(one) {
  const active = one.status === "working" || one.status === "github";
  const since = one.since ?? one.now?.since ?? one.waiting;
  const worked = one.workedMs ?? (one.status === "merged" && since && one.mergedAt
    ? Math.max(0, one.mergedAt - since)
    : active && since ? 0 : (one.steps ?? []).reduce((sum, step) => sum + (step.ms ?? 0), 0));
  return {
    worked,
    since: active ? since : undefined,
    step: active ? (one.status === "github" ? one.waiting : one.now?.since) ?? since : undefined,
    ...(one.status === "github" && one.clockPausedAt !== undefined && { pausedAt: one.clockPausedAt }),
  };
}

function look(one, at) {
  if (one.status === "github") return [one.tested?.state === "rerunning" ? "Being checked" : GITHUB_WAIT, "violet"];
  if (one.status === "working") return at === 2 ? ["Being checked", "violet"] : ["Being built", "blue"];
  if (one.status === "merged") return one.releasable === false ? ["Finished", "green"] : one.version ? ["Live", "green"] : [one.held ? "Taken back" : "Merged", one.held ? "amber" : "green"];
  return { idea: ["Waits for your yes", "amber"], queued: ["Queued", ""], stopped: ["Stuck", "red"], dropped: ["Dropped", ""] }[one.status];
}

export function atGithub({ tested }) {
  if (!tested?.total) return "";
  if (tested.state === "green") return "GitHub: all tests passed";
  return tested.state === "red" ? "GitHub: a test failed" : `GitHub: ${tested.done} of ${tested.total} tests`;
}

export function live(one, state) {
  if (one.status === "github") return { what: one.tested?.state === "green" ? "Goes in now" : progressWords(one), more: [atGithub(one)] };
  if (one.status !== "working") return undefined;
  const computer = state.computers.find(({ id }) => id === one.machine);
  const quiet = one.now?.quiet > 150_000 && `no sign of life for ${minutes(one.now.quiet)}`;
  const who = stage(one) === 2 ? "Checker" : ["Preparing", "Quick checks"].includes(one.now?.phase) ? "Achentic" : "Builder";
  const time = one.now?.since && minutes(Math.max(0, state.now - one.now.since));
  return { what: one.note ?? one.now?.phase ?? STAGES[stage(one)], more: [[who, computer?.name ?? one.machine].filter(Boolean).join(" · "), time && `for ${time}`, quiet, one.pull && atGithub(one)], detail: one.now?.detail };
}

export function board(state, project) {
  const list = state.requests.filter((one) => !project || one.project === project);
  const open = list.filter((one) => ["working", "github"].includes(one.status));
  const byId = new Map(state.requests.map((one) => [one.id, one]));
  const queue = state.queue.map((id) => byId.get(id)).filter((one) => one && (!project || one.project === project));
  for (const one of list.filter(needsYou)) {
    const later = queue.findIndex((other) => other.created > one.created);
    queue.splice(later === -1 ? queue.length : later, 0, one);
  }
  return {
    Queue: queue,
    Building: open.filter((one) => stage(one) === 1),
    Checking: open.filter((one) => stage(one) === 2),
    Merged: list.filter((one) => stage(one) >= 3 && !one.job).sort((a, b) => b.mergedAt - a.mergedAt),
    Dropped: list.filter((one) => one.status === "dropped" && !one.job).sort((a, b) => b.created - a.created),
  };
}

function current(one, state, words) {
  if (needsYou(one)) return "Waits for you";
  if (["queued", "working", "github"].includes(one.status)) {
    if (one.status === "queued") {
      const waits = (one.after ?? []).map((id) => state.requests.find((other) => other.id === id))
        .filter((other) => other && !["merged", "dropped"].includes(other.status));
      if (waits.length > 0) return `First comes “${ticketTitle(waits[0])}”.`;
      const ais = state.projects?.find(({ id }) => id === one.project)?.ais ?? [];
      const computers = state.computers.filter(({ id }) => !one.machine || id === one.machine);
      const chatgpt = ais.length === 1 && ais[0] === "codex" || Boolean(one.machine && computers[0]?.ai === "codex");
      if (chatgpt && !computers.some(({ on, ai }) => on && ai === "codex")) return "Waits for a computer with ChatGPT";
      return "Waits for a free worker";
    }
    return progressWords(one);
  }
  return one.status === "merged" && one.releasable !== false && !one.held && !one.version ? "Waits for the release" : words;
}

function pausedElsewhere(one, state) {
  return state.settings.paused || state.settings.pausedProjects.includes(one.project)
    || (one.status === "queued" && state.projects?.find(({ id }) => id === one.project)?.workers === 0);
}

export function ticketState(one, state) {
  const at = stage(one);
  const paused = ["queued", "working", "github"].includes(one.status) && (one.paused || pausedElsewhere(one, state));
  const [words, colour] = paused ? ["Paused", "amber"] : look(one, at);
  return { at, words, colour, what: paused ? words : current(one, state, words),
    ...(words === GITHUB_WAIT && { detail: GITHUB_NEXT, waitSince: workClock(one).step }) };
}

function progressWords(one) {
  if (one.status === "github") return one.tested?.state === "rerunning" ? one.note : GITHUB_WAIT;
  if (["Checking", "Quick checks"].includes(one.now?.phase)
    || ["Runs the code checks", "Runs tests", "Runs the browser test", "Looks at the app in the browser"].includes(one.note)) return "Trying it out";
  if (["Changes the code", "Builds the app", "Saves the work"].includes(one.note)) return "Making the change";
  return "Reading how it works today";
}

const stoppedWords = new Map([
  ["The computer could not get ready.", "The computer could not get ready to work on it."],
  ["The builder could not make a change.", "The builder could not make the change."],
  ["The tests never started.", "The checks never started."],
  ["The checker still needs to say the change works.", "The checker could not confirm that the change works."],
  ["Someone closed the change before it could go in.", "Someone closed the change before it could go in."],
  ["Someone edited the change while Achentic was checking it.", "Someone edited the change while it was being checked."],
  ["Other changes kept getting in the way.", "Other changes kept getting in the way."],
  ...["tests", "checks", "checker"].map((who) => ["The " + who + " kept finding a problem.", "The same work ran into problems three times."]),
]);

export function finishedState(one) {
  if (one.status === "dropped") return ["Dropped", ""];
  if (one.releasable === false) return ["Finished", "green"];
  if (one.held) return ["Taken back", "amber"];
  return one.version ? ["Live", "green"] : ["Waits for a release", "amber"];
}

export function ticketNow(one, state) {
  const { words, colour, waitSince } = ticketState(one, state);
  const project = state.projects?.find(({ id }) => id === one.project);
  const result = (heading, detail, actions, tone = colour) => ({ heading, detail, actions, colour: tone });
  if (one.status === "dropped") return result("Dropped", "Nobody works on it. The work so far is kept.", ["bring"]);
  if (one.status === "merged") {
    if (one.releasable === false) return result("Finished", undefined, project?.copy?.up && project.copy.url ? ["try"] : []);
    if (one.held) return result("Taken back", "It stays out until you decide to release it again.", ["releases"]);
    if (one.version) {
      const version = /^v?\d+(?:\.\d+)*(?:[-+][\w.-]+)?$/.test(one.version) ? one.version : undefined;
      return result("Live", version ? "It is in the app you use, since version " + version + "." : "It is in the app you use.", project?.url ? ["app"] : []);
    }
    return result("Finished", "It goes live with the next release.", project?.copy?.up && project.copy.url ? ["try", "releases"] : ["releases"]);
  }
  if (one.status === "idea") return result("An idea that waits for you", one.by === "error" ? "A problem was found in the app you use." : "Work can start once you say yes.", ["yes", "drop"]);
  if (one.status === "stopped") {
    const cause = one.problem?.replace(/ Choose whether to try again\.$/, "");
    const lastCheck = cause === "The checker kept finding a problem." && one.steps?.findLast((step) => step.who === "Checker" && step.bad);
    return result("Stuck, and waits for you", stepWords(lastCheck, one) ?? stoppedWords.get(cause) ?? "The work stopped before it could be finished.", ["again", "drop"], "amber");
  }
  if (words === "Paused") {
    const elsewhere = pausedElsewhere(one, state);
    const pauses = [
      one.paused && "Paused it",
      state.settings.paused && "Paused everything",
      state.settings.pausedProjects.includes(one.project) && `Paused ${project?.name ?? one.project}`,
    ];
    const last = one.steps?.findLast(({ what }) => what && pauses.includes(what));
    const detail = last && [momentWords(last) + ".", last.detail].filter(Boolean).join(" ");
    return result("Paused", [detail ?? "The work so far is kept. It goes on exactly there.", elsewhere && "Work is paused in Settings."].filter(Boolean).join(" "), elsewhere ? ["drop"] : ["resume", "drop"]);
  }
  if (one.status === "queued") {
    const first = (one.after ?? []).map((id) => state.requests.find((ticket) => ticket.id === id))
      .find((ticket) => ticket && !["merged", "dropped"].includes(ticket.status));
    if (first) return result("Waits for another ticket", "First comes “" + ticketTitle(first) + "”.", ["pause", "drop"]);
    const before = state.queue.indexOf(one.id);
    if (before > 0) return result("Waits for its turn", before === 1 ? "1 ticket is before it." : before + " tickets are before it.", ["up", "pause", "drop"]);
    return result("Next in line", "It starts as soon as a place is free.", ["pause", "drop"]);
  }
  if (words === GITHUB_WAIT) return { ...result(words, GITHUB_NEXT, ["pause", "drop"]), waitSince };
  const next = one.status === "github" ? progressWords(one)
    : colour === "violet" ? "When the checks pass, it is finished." : "Next, the change is checked before it is finished.";
  return result(words, next, ["pause", "drop"]);
}

const ownerMoments = new Map([
  ["Asked", "You asked for it"], ["Suggested. It waits for your yes", "An idea was suggested"],
  ["Said yes", "You asked for it to be built"], ["Moved it up", "You moved it up"],
  ["Paused it", "You paused it"], ["Let it go on", "You let it go on"],
  ["Try again", "You asked to try again"], ["Dropped it. Its branch is kept.", "You dropped it"],
  ["Brought it back", "You brought it back"], ["Corrected the ticket’s words", "You updated the summary"],
]);

function momentWords({ what, from }) {
  const legacy = ownerMoments.get(what);
  const actor = ticketActor(from);
  if (!actor) return legacy;
  if (what === "Asked" && actor !== "You") return `${actor} added it`;
  if (what === "Suggested. It waits for your yes") return `${actor} suggested it`;
  if (legacy) return legacy.replace(/^You /, actor + " ");
  if (what?.startsWith("Try again:")) return `${actor} asked to try again`;
  if (what?.startsWith("Added:")) return `${actor} added to the request`;
  return what && `${actor} ${what[0].toLowerCase()}${what.slice(1)}`;
}

export function ticketMoments(one, state) {
  const moments = [];
  const add = (words, at, colour = "", detail, waitSince) => moments.push({
    words, at: Number.isFinite(at) ? at : one.created ?? state.now, colour, detail, waitSince,
  });
  const steps = one.steps ?? [];
  if (steps[0]?.what !== "Asked" && steps[0]?.what !== "Suggested. It waits for your yes") {
    add(one.status === "idea" ? "An idea was suggested" : "The ticket was added", one.created);
  }
  let repairs = 0;
  let built = false;
  for (const step of steps) {
    if (step.from !== undefined || step.who === "You" || step === steps[0]) {
      const words = momentWords(step);
      if (words) add(words, step.at, "", step.what?.startsWith("Paused ") ? step.detail : undefined);
    }
    const plain = stepWords(step, one);
    if (step.who === "Builder" && (step.detail || step.plain || plain || step.what === "Built it") && !step.bad) {
      built = true;
      add(plain ?? (repairs === 0 ? "Built it" : repairs === 1 ? "Sent back once and repaired" : "Sent back and repaired again"), step.at, "green");
    }
    if (step.who === "Checker" && (step.detail || step.plain || plain || ["Sent it back", "It works"].includes(step.what))) {
      add(step.bad ? (plain ? `Sent back: ${plain}` : "Sent it back") : plain ?? "Tried it. It works", step.at, step.bad ? "amber" : "green");
    }
    if (step.bad && ["Checker", "GitHub", "Quick checks"].includes(step.who)) {
      repairs += 1;
      if (step.who !== "Checker") add("A check found something to fix", step.at, "amber");
    }
  }
  if (!built && one.status === "merged" && one.mergedAt) add("Built it", one.mergedAt, "green");
  moments.sort((a, b) => a.at - b.at);
  const { heading, colour, detail, waitSince } = ticketNow(one, state);
  const active = ["working", "github"].includes(one.status) && heading !== "Paused";
  const words = active ? progressWords(one) : one.status === "merged" ? finishedState(one)[0] : heading;
  const release = one.version && state.projects?.find(({ id }) => id === one.project)?.releases?.find(({ version }) => version === one.version);
  const at = active ? (one.status === "github" ? one.waiting : one.now?.since) : release?.at ?? one.droppedAt ?? one.mergedAt;
  add(words, Math.max(at ?? 0, moments.at(-1)?.at ?? 0, one.created ?? 0) || state.now, colour,
    heading === GITHUB_WAIT ? detail : undefined, waitSince);
  return moments;
}

export function finishedTickets(state, { make, label, dayName, projectOf, byProject, onlyProject, search, find }) {
  const ended = (one) => one.status === "dropped" ? one.droppedAt ?? one.created : one.mergedAt ?? one.created;
  const query = search.trim().toLowerCase();
  const list = state.requests.filter((one) => ["merged", "dropped"].includes(one.status) && !one.job
    && (!onlyProject || one.project === onlyProject)
    && [one.id, ticketTitle(one), ticketSummary(one), projectOf(one.project).name].some((words) => words.toLowerCase().includes(query)));
  list.sort((a, b) => ended(b) - ended(a));
  const days = Map.groupBy(list, (one) => new Date(ended(one)).setHours(0, 0, 0, 0));
  return [
    make("h1", {}, "Tickets"),
    make("div", { class: "filter" }, find, byProject()),
    list.length ? make("div", { class: "finished" }, [...days].map(([at, tickets]) =>
      make("section", {}, make("h2", { class: "soft" }, dayName(at, { year: new Date(at).getFullYear() === new Date(state.now).getFullYear() ? undefined : "numeric" })),
        make("ul", {}, tickets.map((one) => {
          const [words, colour] = finishedState(one);
          return make("li", {},
            make("a", { class: "finished-ticket", href: "#/request/" + one.id },
              make("span", { class: "finished-title" }, make("span", { class: "name" }, ticketTitle(one)), make("span", { class: "soft ticket-short" }, ticketSummary(one))),
              label(words, colour), make("span", { class: "soft finished-project" }, projectOf(one.project).name)));
        })))))
      : make("p", { class: "soft" }, "No finished ticket found."),
  ];
}

const TABS = ["What happened", "Technical"];
export const isAiWork = (step) => Boolean(step.ai || step.model) || Number.isFinite(step.tokens) || Number.isFinite(step.cost);
export const legacyCodex = (step) => !step.counted && Number.isFinite(step.tokens) &&
  (step.ai === "codex" || /^(?:gpt-|codex)/i.test(step.model ?? ""));

export function tokenUsage(work) {
  let tokens;
  let missing = false;
  let older = false;
  for (const step of work) {
    if (Number.isFinite(step.tokens)) tokens = (tokens ?? 0) + step.tokens;
    else missing = true;
    older ||= legacyCodex(step);
  }
  return { tokens, missing: tokens !== undefined && missing, older };
}

export const usageNotes = ({ missing, older }) => [
  missing && "Some older work was not recorded.",
  older && "Older work by ChatGPT is counted too high.",
].filter(Boolean);

const ACTIONS = {
  up: ["Do it next"], pause: ["Pause"], resume: ["Go on"],
  bring: ["Bring it back"], again: ["Try again", "Three new tries, starting from what is there."],
  yes: ["Yes, build it", "It goes to the end of the queue."], drop: ["Drop it", "Nobody goes on with it."],
};

function technicalPanels(one, { make, dots, day, hour }) {
  const steps = one.steps ?? [];
  const list = (items) => items.length && make("ul", {}, items);
  const words = (text) => text && make("p", { class: "words" }, text);
  const block = (title, items) => {
    const body = items.flat().filter(Boolean);
    return body.length && make("section", {}, make("h3", {}, title), body);
  };
  const fact = (text, detail) => make("li", { class: "technical-pair" }, make("span", { class: "words" }, text), detail && make("span", { class: "soft" }, detail));
  const events = (entries) => list((entries ?? []).map(({ text, at }) => fact(text, hour(at))));
  const work = steps.filter(isAiWork);
  const usage = tokenUsage(work);
  const number = new Intl.NumberFormat();
  const tokens = (value) => Number.isFinite(value) ? `${number.format(value)} tokens` : "Not recorded";
  const reports = steps.filter(({ detail, who, bad }) => detail || bad || ["Builder", "Checker"].includes(who));
  const log = steps.filter((step) => !reports.includes(step));
  const actor = (step) => ticketActor(step.from) ?? step.who;
  return make("div", { class: "technical-panels" }, [
    block("What the AI was told", [words(one.text?.trim()), ...Array.from(new Set([one.title, one.tldr, one.builtTldr].filter((text) => !readable(text, 200))), words)]),
    block("Who worked on it", [words(tokens(usage.tokens)), usageNotes(usage).map(words),
      list(work.map((step) => fact(dots(step.who, step.model, step.effort),
        dots(step.ms && minutes(step.ms), tokens(step.tokens), day(step.at)))))]),
    block("Reports", [
      words(one.stopReason), !reports.some(({ who, detail }) => who === "Builder" && detail === one.summary) && words(one.summary),
      !reports.some(({ who, detail }) => who === "Checker" && detail) && words(one.remarks),
      list(reports.map((step) => make("li", {}, make("span", { class: "soft" }, dots(actor(step), day(step.at))),
        words(step.what), step.detail !== step.what && words(step.detail), !stepWords(step, one) && words(step.plainDraft ?? step.plain)))),
    ]),
    block("Tests and checks", [words(atGithub(one)),
      words(one.verdict && (one.verdict === "PASS" ? "Checker: It works" : "Checker: Sent it back")),
      words(one.lane && dots(one.lane === "fast" ? "Fast lane" : "Full lane", one.why))]),
    block("Changed files", [list((one.files ?? []).map((file) => make("li", {}, make("code", {}, file))))]),
    block("Commands", [events(one.activity?.commands)]),
    block("Work log", [words(one.note), events(one.activity?.steps),
      list(log.map((step) => fact(step.what, dots(actor(step), ownerSource(step.from) && step.from, day(step.at)))))]),
  ].filter(Boolean));
}

export function openTicket(one, state, dialog, same, ui) {
  const { make, dots, dot, label, clock, closeButton, projectOf, act, dropped, hour, dayName } = ui;
  const project = projectOf(one.project);
  const now = ticketNow(one, state);
  const { worked, since, pausedAt } = workClock(one);
  const need = ["idea", "stopped"].includes(one.status);
  const tryUrl = one.see || project.copy?.url;
  const link = (text, href, kind, external) => make("a", { class: "ticket-link " + kind, href, ...(external && { target: "_blank", rel: "noreferrer" }) }, text);
  const actions = now.actions.map((what) => {
    if (what === "try") return link("Try it", tryUrl, "main", true);
    if (what === "app") return link("Open the app", project.url, "main", true);
    if (what === "releases") return link("Go to Releases", "#/releases", "");
    if (!state.owner) return false;
    const [text, detail] = ACTIONS[what];
    return make("button", {
      "data-action": what, class: ["again", "yes", "resume"].includes(what) ? "main" : "",
      onclick: async (event) => {
        const answer = await act({ act: "change", id: one.id, what }, event.currentTarget);
        if (what === "drop" && answer) dropped(one.id);
      },
    }, text, need && make("span", {}, detail));
  }).filter(Boolean);
  const head = make("div", { class: "ticket-head", "data-view": JSON.stringify([ticketTitle(one), ticketSummary(one), project.name, project.url, tryUrl, now, state.owner, worked, since, pausedAt]) },
    make("div", { class: "top" }, make("h2", { id: "title", tabIndex: -1, autofocus: true }, ticketTitle(one)), closeButton()),
    make("div", { class: "ticket-id soft" }, dots(one.id, project.name), (worked > 0 || since) && clock(since, worked, true, pausedAt)),
    make("p", { class: "ticket-tldr" }, ticketSummary(one)),
    make("section", { class: ["ticket-now", now.colour, need ? "ticket-choice" : ""].join(" ") },
      make("div", {}, label(now.heading, now.colour), now.waitSince && [" ", clock(now.waitSince)], make("p", { class: need ? "" : "soft" }, now.detail)),
      actions.length > 0 && make("div", { class: "ticket-actions" }, actions)));

  if (!same) {
    dialog.className = "ticket";
    dialog.replaceChildren(head, make("p", { class: "said bad", role: "alert" }),
      make("div", { class: "tabs", role: "group", "aria-label": "Ticket details" }, TABS.map((name) => make("button", { "aria-pressed": String(name === TABS[0]) }, name))),
      make("div", { class: "ticket-panel" }));
    dialog.scrollTop = 0;
  } else {
    const previous = dialog.querySelector(".ticket-head");
    if (previous.dataset.view !== head.dataset.view) {
      const focused = document.activeElement;
      previous.replaceWith(head);
      if (previous.contains(focused)) {
        const controls = [...head.querySelectorAll("button, a")];
        (controls.find((control) => control.dataset.action === focused.dataset.action && control.textContent === focused.textContent) ?? head.querySelector("#title")).focus({ preventScroll: true });
      }
    }
  }
  const tabs = [...dialog.querySelector(".tabs").children];
  const panel = dialog.querySelector(".ticket-panel");
  function choose(button) {
    tabs.forEach((tab) => tab.setAttribute("aria-pressed", String(tab === button)));
    const content = button === tabs[1] ? technicalPanels(one, { ...ui, make: ui.makeTechnical }) : make("ol", { class: "ticket-moments" },
      ticketMoments(one, state).map(({ words, colour, at, detail, waitSince }, index, list) => make("li", index === list.length - 1 ? { "aria-current": "step" } : {}, dot(colour),
        make("div", {}, words, detail && make("p", { class: "soft" }, detail)),
        waitSince ? clock(waitSince) : make("time", { class: "soft", dateTime: new Date(at).toISOString() }, dayName(at, {}) === "Today" ? hour(at) : dots(dayName(at, { weekday: undefined }), hour(at))))));
    if (!content.isEqualNode(panel.firstChild)) panel.replaceChildren(content);
  }
  for (const button of tabs) button.onclick = () => choose(button);
  choose(tabs.find((button) => button.getAttribute("aria-pressed") === "true"));
  if (!dialog.open) dialog.showModal();
  else if (!same) head.querySelector("#title").focus();
}
