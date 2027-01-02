const STAGES = ["Queued", "Building", "Checking", "Merged", "Live"];
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });
const technical = /[\\/\x60<>]|[\w-]+\.[a-z][a-z0-9]{0,9}\b|\b(?:[a-z]+)?(?:Error|Exception):|\b(?:exit code|stack trace)\b|(?:^|\s)--[a-z]/i;
const command = /\b(?:npm|npx|pnpm|curl|powershell|pwsh|rg|sed)\s+\S+|\b(?:git\s+(?:add|branch|checkout|clone|commit|diff|fetch|log|merge|pull|push|rebase|reset|restore|show|status|switch|tag)|(?:yarn|bun)\s+(?:add|build|dev|exec|install|lint|run|start|test)|docker\s+(?:build|compose|exec|pull|push|run|stop))\b|(?:^|[.!?]\s+|\b(?:run|ran|using)\s+)(?:git|node|yarn|python|bash|docker|cat)\s+\S+/i;
const systemErrors = new Set((
  "E2BIG EACCES EADDRINUSE EADDRNOTAVAIL EAFNOSUPPORT EAGAIN EALREADY EBADF EBUSY ECANCELED ECHARSET " +
  "ECONNABORTED ECONNREFUSED ECONNRESET EDEADLK EDESTADDRREQ EDOM EDQUOT EEXIST EFAULT EFBIG EFTYPE EHOSTDOWN " +
  "EHOSTUNREACH EIDRM EILSEQ EINPROGRESS EINTR EINVAL EIO EISCONN EISDIR ELOOP EMFILE EMLINK EMSGSIZE " +
  "EMULTIHOP ENAMETOOLONG ENETDOWN ENETRESET ENETUNREACH ENFILE ENOBUFS ENODATA ENODEV ENOENT ENOEXEC " +
  "ENOLCK ENOLINK ENOMEM ENOMSG ENONET ENOPROTOOPT ENOSPC ENOSR ENOSTR ENOSYS ENOTCONN ENOTDIR ENOTEMPTY " +
  "ENOTFOUND ENOTRECOVERABLE ENOTSOCK ENOTSUP ENOTTY ENXIO EOF EOPNOTSUPP EOVERFLOW EOWNERDEAD EPERM EPIPE " +
  "EPROTO EPROTONOSUPPORT EPROTOTYPE ERANGE EREMOTEIO EROFS ESHUTDOWN ESOCKTNOSUPPORT ESPIPE ESRCH ESTALE " +
  "ETIME ETIMEDOUT ETXTBSY EUNATCH EWOULDBLOCK EXDEV"
).split(" "));
const errorPrefix = /\b(?:EAI_|ERR_|ERROR_|WSAE)\w+\b/i;

function readable(text) {
  const words = typeof text === "string" && text.trim();
  const prose = words && words.replace(/\b(?:iPhone|iPad|macOS|eBay)\b/g, "");
  const hasErrorCode = words && (errorPrefix.test(words) || words.toUpperCase().match(/\bE[A-Z0-9_]+\b/g)?.some((word) => systemErrors.has(word)));
  return words && !/[\r\n]|\b[a-z]+[A-Z]\w*/.test(prose) && !technical.test(words) && !command.test(words) && !hasErrorCode ? words : undefined;
}

export function roundWords(text) {
  const words = readable(text);
  return words && [...words].length <= 120 && [...sentences.segment(words)].length === 1 ? words : undefined;
}

export const ticketTitle = (one) => readable(one.title) ?? "App change";
export const ticketSummary = (one) => readable(one.builtTldr) ?? readable(one.tldr) ?? "This ticket has no short summary yet.";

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
  if (one.status === "github") return ["Being checked", "violet"];
  if (one.status === "working") return at === 2 ? ["Being checked", "violet"] : ["Being built", "blue"];
  if (one.status === "merged") return one.version ? ["Live", "green"] : [one.held ? "Taken back" : "Merged", one.held ? "amber" : "green"];
  return { idea: ["Waits for your yes", "amber"], queued: ["Queued", ""], stopped: ["Stuck", "red"], dropped: ["Dropped", ""] }[one.status];
}

export function atGithub({ tested }) {
  if (!tested?.total) return "";
  if (tested.state === "green") return "GitHub: all tests passed";
  return tested.state === "red" ? "GitHub: a test failed" : `GitHub: ${tested.done} of ${tested.total} tests`;
}

export function live(one, state) {
  if (one.status === "github") return { what: one.tested?.state === "green" ? "Goes in now" : "Waits for the tests at GitHub", more: [atGithub(one)] };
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
  return one.status === "merged" && !one.held && !one.version ? "Waits for the release" : words;
}

function pausedElsewhere(one, state) {
  return state.settings.paused || state.settings.pausedProjects.includes(one.project)
    || (one.status === "queued" && state.projects?.find(({ id }) => id === one.project)?.workers === 0);
}

export function ticketState(one, state) {
  const at = stage(one);
  const paused = ["queued", "working", "github"].includes(one.status) && (one.paused || pausedElsewhere(one, state));
  const [words, colour] = paused ? ["Paused", "amber"] : look(one, at);
  return { at, words, colour, what: paused ? words : current(one, state, words) };
}

function progressWords(one) {
  if (one.status === "github" || ["Checking", "Quick checks"].includes(one.now?.phase)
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
  if (one.held) return ["Taken back", "amber"];
  return one.version ? ["Live", "green"] : ["Waits for a release", "amber"];
}

export function ticketNow(one, state) {
  const { words, colour } = ticketState(one, state);
  const project = state.projects?.find(({ id }) => id === one.project);
  const result = (heading, detail, actions, tone = colour) => ({ heading, detail, actions, colour: tone });
  if (one.status === "dropped") return result("Dropped", "Nobody works on it. The work so far is kept.", ["bring"]);
  if (one.status === "merged") {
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
    return result("Stuck, and waits for you", roundWords(lastCheck?.plain) ?? stoppedWords.get(cause) ?? "The work stopped before it could be finished.", ["again", "drop"], "amber");
  }
  if (words === "Paused") {
    const elsewhere = pausedElsewhere(one, state);
    return result("Paused", "The work so far is kept. It goes on exactly there." + (elsewhere ? " Work is paused in Settings." : ""), elsewhere ? ["drop"] : ["resume", "drop"]);
  }
  if (one.status === "queued") {
    const first = (one.after ?? []).map((id) => state.requests.find((ticket) => ticket.id === id))
      .find((ticket) => ticket && !["merged", "dropped"].includes(ticket.status));
    if (first) return result("Waits for another ticket", "First comes “" + ticketTitle(first) + "”.", ["pause", "drop"]);
    const before = state.queue.indexOf(one.id);
    if (before > 0) return result("Waits for its turn", before === 1 ? "1 ticket is before it." : before + " tickets are before it.", ["up", "pause", "drop"]);
    return result("Next in line", "It starts as soon as a place is free.", ["pause", "drop"]);
  }
  const next = colour === "violet" ? "When the checks pass, it is finished." : "Next, the change is checked before it is finished.";
  return result(words, next, ["pause", "drop"]);
}

const ownerMoments = new Map([
  ["Asked", "You asked for it"], ["Suggested. It waits for your yes", "An idea was suggested"],
  ["Said yes", "You asked for it to be built"], ["Moved it up", "You moved it up"],
  ["Paused it", "You paused it"], ["Let it go on", "You let it go on"],
  ["Try again", "You asked to try again"], ["Dropped it. Its branch is kept.", "You dropped it"],
  ["Brought it back", "You brought it back"], ["Corrected the ticket’s words", "You updated the summary"],
]);

export function ticketMoments(one, state) {
  const moments = [];
  const add = (words, at, colour = "") => moments.push({ words, at: Number.isFinite(at) ? at : one.created ?? state.now, colour });
  const steps = one.steps ?? [];
  if (steps[0]?.what !== "Asked" && steps[0]?.what !== "Suggested. It waits for your yes") {
    add(one.status === "idea" ? "An idea was suggested" : "The ticket was added", one.created);
  }
  let repairs = 0;
  let built = false;
  for (const step of steps) {
    if (step.who === "You" || step === steps[0]) {
      const words = ownerMoments.get(step.what);
      if (words) add(words, step.at);
    }
    if (step.who === "Builder" && (step.detail || step.plain || step.what === "Built it") && !step.bad) {
      built = true;
      add(roundWords(step.plain) ?? (repairs === 0 ? "Built it" : repairs === 1 ? "Sent back once and repaired" : "Sent back and repaired again"), step.at, "green");
    }
    if (step.who === "Checker" && (step.detail || step.plain || ["Sent it back", "It works"].includes(step.what))) {
      add(roundWords(step.plain) ?? (step.bad ? "Sent it back" : "Tried it. It works"), step.at, step.bad ? "amber" : "green");
    }
    if (step.bad && ["Checker", "GitHub", "Quick checks"].includes(step.who)) {
      repairs += 1;
      if (step.who !== "Checker") add("A check found something to fix", step.at, "amber");
    }
  }
  if (!built && one.status === "merged" && one.mergedAt) add("Built it", one.mergedAt, "green");
  moments.sort((a, b) => a.at - b.at);
  const { heading, colour } = ticketNow(one, state);
  const active = ["working", "github"].includes(one.status) && heading !== "Paused";
  const words = active ? progressWords(one) : one.status === "merged" ? finishedState(one)[0] : heading;
  const release = one.version && state.projects?.find(({ id }) => id === one.project)?.releases?.find(({ version }) => version === one.version);
  const at = active ? (one.status === "github" ? one.waiting : one.now?.since) : release?.at ?? one.droppedAt ?? one.mergedAt;
  add(words, Math.max(at ?? 0, moments.at(-1)?.at ?? 0, one.created ?? 0) || state.now, colour);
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
const ACTIONS = {
  up: ["Do it next"], pause: ["Pause"], resume: ["Go on"],
  bring: ["Bring it back"], again: ["Try again", "Three new tries, starting from what is there."],
  yes: ["Yes, build it", "It goes to the end of the queue."], drop: ["Drop it", "Nobody goes on with it."],
};

function technicalPanels(one, { make, dots, day, hour, money }) {
  const steps = one.steps ?? [];
  const list = (items) => items.length && make("ul", {}, items);
  const words = (text) => text && make("p", { class: "words" }, text);
  const block = (title, items) => {
    const body = items.flat().filter(Boolean);
    return body.length && make("section", {}, make("h3", {}, title), body);
  };
  const fact = (text, detail) => make("li", { class: "technical-pair" }, make("span", { class: "words" }, text), detail && make("span", { class: "soft" }, detail));
  const events = (entries) => list((entries ?? []).map(({ text, at }) => fact(text, hour(at))));
  const work = steps.filter(({ model, ms, cost, tokens }) => model || ms || cost || tokens);
  const reports = steps.filter(({ detail, who, bad }) => detail || bad || ["Builder", "Checker"].includes(who));
  const log = steps.filter((step) => !reports.includes(step));
  return make("div", { class: "technical-panels" }, [
    block("What the AI was told", [words(one.text?.trim()), !readable(one.title) && words(one.title), !readable(one.tldr) && words(one.tldr)]),
    block("Who worked on it", [list(work.map((step) => fact(dots(step.who, step.model, step.effort),
      dots(step.ms && minutes(step.ms), money(step.cost) || (step.tokens ? Math.round(step.tokens / 1000) + "k tokens" : ""), day(step.at)))))]),
    block("Reports", [
      words(one.stopReason), !reports.some(({ who, detail }) => who === "Builder" && detail === one.summary) && words(one.summary),
      !reports.some(({ who, detail }) => who === "Checker" && detail) && words(one.remarks),
      list(reports.map((step) => make("li", {}, make("span", { class: "soft" }, dots(step.who, day(step.at))),
        words(step.what), step.detail !== step.what && words(step.detail), words(step.plainDraft ?? (!roundWords(step.plain) && step.plain))))),
    ]),
    block("Tests and checks", [words(atGithub(one)),
      words(one.verdict && (one.verdict === "PASS" ? "Checker: It works" : "Checker: Sent it back")),
      words(one.lane && dots(one.lane === "fast" ? "Fast lane" : "Full lane", one.why))]),
    block("Changed files", [list((one.files ?? []).map((file) => make("li", {}, make("code", {}, file))))]),
    block("Commands", [events(one.activity?.commands)]),
    block("Work log", [words(one.note), events(one.activity?.steps),
      list(log.map((step) => fact(step.what, dots(step.who, step.from, day(step.at)))))]),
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
      make("div", {}, label(now.heading, now.colour), make("p", { class: need ? "" : "soft" }, now.detail)),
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
    const content = button === tabs[1] ? technicalPanels(one, ui) : make("ol", { class: "ticket-moments" },
      ticketMoments(one, state).map(({ words, colour, at }, index, list) => make("li", index === list.length - 1 ? { "aria-current": "step" } : {}, dot(colour), make("span", {}, words),
        make("time", { class: "soft", dateTime: new Date(at).toISOString() }, dayName(at, {}) === "Today" ? hour(at) : dots(dayName(at, { weekday: undefined }), hour(at))))));
    if (!content.isEqualNode(panel.firstChild)) panel.replaceChildren(content);
  }
  for (const button of tabs) button.onclick = () => choose(button);
  choose(tabs.find((button) => button.getAttribute("aria-pressed") === "true"));
  if (!dialog.open) dialog.showModal();
  else if (!same) head.querySelector("#title").focus();
}
