const PAGES = [["Home", "#/"], ["Tickets", "#/tickets"], ["Releases", "#/releases"], ["Settings", "#/settings"]];
const STAGES = ["Queued", "Building", "Checking", "Merged", "Live"];
const AIS = { claude: "Claude", codex: "ChatGPT", grok: "Grok" };
const EVERY_MS = 3000;

const main = document.querySelector("main");
const dialog = document.querySelector("dialog");
const trouble = document.querySelector("#trouble");
let state;
let shown = "";
let opened;
let tab = "Summary";
let search = "";
let onlyProject = "";

function make(tag, props = {}, ...children) {
  const { class: name, ...rest } = props;
  const one = document.createElement(tag);
  if (name) one.className = name;
  for (const [key, value] of Object.entries(rest)) {
    if (key.startsWith("on")) one.addEventListener(key.slice(2), value);
    else if (key in one) one[key] = value;
    else one.setAttribute(key, value);
  }
  one.append(...children.flat().filter((child) => child !== undefined && child !== false && child !== ""));
  return one;
}

const dot = (colour) => make("span", { class: `dot ${colour}` });
const label = (text, colour) => make("span", { class: `state ${colour}` }, dot(colour), text);
const dots = (...parts) => parts.filter(Boolean).join(" · ");
const minutes = (ms) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : `${Math.floor(ms / 3_600_000)} h ${Math.round((ms % 3_600_000) / 60_000)} min`);
const hour = (at) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = (at) => new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const money = (cost) => (cost ? `$${cost.toFixed(2)}` : "");
const projectOf = (id) => state.projects.find((one) => one.id === id) ?? { id, name: id };

const isChecked = (one) => one.status === "github" || (one.status === "working" && (one.now ? one.now.phase === "Checking" : one.pull && !one.feedback && !one.repairing));

function look(one) {
  if (one.paused && ["queued", "working", "github"].includes(one.status)) return ["Paused", "amber"];
  if (one.status === "github") return ["Testing at GitHub", "violet"];
  if (one.status === "working") return isChecked(one) ? ["Checking", "violet"] : [one.now?.phase ?? "Building", "blue"];
  if (one.status === "merged") return one.version ? [`Live in ${one.version}`, "green"] : [one.held ? "Taken back" : "Merged", one.held ? "amber" : "green"];
  return { idea: ["Waits for your yes", "amber"], queued: ["Queued", ""], stopped: ["Stuck", "red"], dropped: ["Dropped", ""] }[one.status];
}

async function ask(path, input) {
  const response = await fetch(path, input ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) } : {});
  const said = await response.json().catch(() => ({ error: "Mission control gave no answer. You may have to sign in again." }));
  if (!response.ok) throw new Error(said.error);
  return said;
}

function say(text) {
  trouble.textContent = text ?? "";
  trouble.hidden = !text;
}

async function act(input, button) {
  if (button) button.disabled = true;
  try {
    const { answer } = await ask("/do", input);
    say();
    await refresh(true);
    return answer ?? {};
  } catch (error) {
    if (dialog.open) dialog.querySelector(".said").textContent = error.message;
    else say(error.message);
    return undefined;
  } finally {
    if (button) button.disabled = false;
  }
}

const press = (text, input, kind = "") => state.owner && make("button", { class: kind, onclick: (event) => act(typeof input === "function" ? input() : input, event.currentTarget) }, text);

function sure(text, question, input) {
  if (!state.owner) return false;
  const button = make("button", {}, text);
  button.addEventListener("click", () => {
    if (button.classList.contains("sure")) return act(input(), button);
    button.classList.add("sure");
    button.textContent = question;
    return setTimeout(() => {
      button.classList.remove("sure");
      button.textContent = text;
    }, 5000);
  });
  return button;
}

const QUIET_MS = 150_000;

function atGithub({ tested }) {
  if (!tested?.total) return "";
  if (tested.state === "green") return "GitHub: all tests passed";
  return tested.state === "red" ? "GitHub: a test failed" : `GitHub: ${tested.done} of ${tested.total} tests`;
}

function live(one) {
  if (one.status === "github") return { what: one.tested?.state === "green" ? "Goes in now" : "Waits for the tests at GitHub", more: [atGithub(one)] };
  if (one.status !== "working") return undefined;
  const computer = state.computers.find(({ id }) => id === one.machine);
  const quiet = one.now?.quiet > QUIET_MS && `no sign of life for ${minutes(one.now.quiet)}`;
  const who = isChecked(one) ? "Checker" : ["Preparing", "Quick checks"].includes(one.now?.phase) ? "Achentic" : "Builder";
  const time = one.now?.since && minutes(state.now - one.now.since);
  return { what: one.note ?? "Works", more: [dots(who, computer?.name ?? one.machine), time && `for ${time}`, quiet, one.pull && atGithub(one)], detail: one.now?.detail };
}

function nowBox(one) {
  const now = live(one);
  return make("div", { class: "live", hidden: !now, "aria-live": "polite" }, now && [make("p", {}, dot(look(one)[1]), now.what), make("p", { class: "soft" }, dots(...now.more)), now.detail && make("p", { class: "soft detail" }, now.detail)]);
}

const opens = (one) => () => (location.hash = `#/request/${one.id}`);

const row = (one, side, extra) => make("div", { class: `row ${look(one)[1] ?? ""}` }, make("button", { class: "open", onclick: opens(one) }, make("span", { class: "name" }, one.title), make("span", { class: "soft" }, dots(one.id, projectOf(one.project).name, extra))), side);

function card(one, colour, says, side) {
  return make("div", { class: "row" }, make("button", { class: "open", onclick: opens(one) }, make("span", { class: "soft" }, one.job ? "Before a release" : one.id), make("span", { class: "name" }, one.title), says && make("span", { class: `doing ${["working", "github"].includes(one.status) && !one.paused ? "busy" : ""}` }, dot(colour), says)), side);
}

const column = (title, colour, rows, empty) => make("section", { class: colour ?? "" }, make("h2", {}, colour !== undefined && dot(colour), title, rows.length > 0 && make("small", {}, rows.length)), rows.length > 0 ? rows : make("p", { class: "soft empty" }, empty));

const LOOK_ONLY = "You can only look here. Decide in mission control on your PC or your phone.";

const needsYou = (one) => ["idea", "stopped"].includes(one.status) && !one.job;

function waiting() {
  const line = (name, why, button) => make("li", {}, make("span", {}, make("span", { class: "name" }, name), make("span", { class: "soft" }, why)), button);
  const asks = state.requests.filter(needsYou);
  return [
    ...state.joining.map((one) => line(`${one.name} wants to help build`, `Code ${one.code}`, press("Allow", { act: "allow computer", id: one.id, code: one.code }, "main"))),
    ...asks.map((one) => line(one.title, dots(one.id, one.status === "stopped" ? "Stuck" : one.by === "error" ? "Found in the live app" : "Claude's idea"), make("button", { onclick: () => (location.hash = `#/request/${one.id}`) }, state.owner ? "Decide" : "Open"))),
    ...state.computers.filter((one) => one.hold?.until > state.now).map((one) => line(`${one.name} waits`, one.hold.why)),
  ];
}

const MOST_WAITING = 3;

function banner() {
  const all = waiting();
  const more = all.length - MOST_WAITING;
  return all.length > 0 && make("aside", { class: "needs amber", "aria-label": "Needs you" }, make("h2", {}, dot("amber"), "Needs you"), make("ul", {}, all.slice(0, MOST_WAITING), more > 0 && make("li", { class: "soft" }, `${more} more after these`)));
}

function up(one) {
  const button = press("↑", { act: "change", id: one.id, what: "up" }, "up");
  if (button) button.ariaLabel = button.title = `Move ${one.id} up`;
  return button;
}

const byProject = () => state.projects.length > 1 && make("div", { class: "pills", role: "group", "aria-label": "Project" }, [{ id: "", name: "All projects" }, ...state.projects].map(({ id, name }) => make("button", { "aria-pressed": String(id === onlyProject), onclick: () => { onlyProject = id; draw(true); } }, name)));

function inOrder(list) {
  const queued = state.queue.map((id) => list.find((one) => one.id === id)).filter(Boolean);
  for (const one of list.filter(needsYou)) {
    const later = queued.findIndex((other) => other.created > one.created);
    queued.splice(later === -1 ? queued.length : later, 0, one);
  }
  return queued;
}

function home() {
  const list = state.requests.filter((one) => !onlyProject || one.project === onlyProject);
  const open = list.filter((one) => ["working", "github"].includes(one.status));
  const shownAs = (some, colour) => some.map((one) => (one.paused ? card(one, "amber", "Paused") : card(one, colour, live(one).what)));
  const merged = list.filter((one) => one.status === "merged" && !one.job).sort((a, b) => b.mergedAt - a.mergedAt).slice(0, 5).map((one) => card(one, "green", one.version && `Live in ${one.version}`));
  const first = state.queue[0];
  const waitsFor = (one) => (one.after ?? []).filter((id) => state.requests.find((other) => other.id === id)?.status !== "merged");
  const queue = inOrder(list).map((one) => {
    if (needsYou(one)) return card(one, "amber", "Waits for you");
    if (one.paused) return card(one, "amber", "Paused");
    if (waitsFor(one).length > 0) return card(one, "", `Waits for ${waitsFor(one).join(", ")}`, up(one));
    return one.id === first ? card(one, "", "Next") : card(one, "", "Waits for its turn", up(one));
  });
  const paused = state.settings.paused && make("p", { class: "buttons" }, label("Everything is paused", "amber"), press("Go on", { act: "set", paused: false }, "main"));
  return [banner(), paused, byProject(), make("div", { class: "columns board" }, column("Queue", "", queue, "Nothing waits."), column("Building", "blue", shownAs(open.filter((one) => !isChecked(one)), "blue"), "Nothing is being built."), column("Checking", "violet", shownAs(open.filter(isChecked), "violet"), "Nothing is being checked."), column("Merged", "green", merged, "Nothing yet."))];
}

function dayName(at) {
  const date = new Date(at);
  const days = Math.round((new Date(state.now).setHours(0, 0, 0, 0) - date.setHours(0, 0, 0, 0)) / 86_400_000);
  return ["Today", "Yesterday"][days] ?? date.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
}

function tickets() {
  const ended = (one) => one.mergedAt ?? one.created;
  const list = state.requests.filter((one) => ["merged", "dropped"].includes(one.status) && !one.job && (!onlyProject || one.project === onlyProject) && `${one.id} ${one.title}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => ended(b) - ended(a));
  const latest = list.slice(0, 200);
  const days = [...new Set(latest.map((one) => dayName(ended(one))))];
  const find = make("input", { type: "search", id: "search", placeholder: "Search", "aria-label": "Search", value: search, oninput: (event) => { search = event.target.value; draw(true); } });
  return [make("h1", {}, "Tickets"), byProject(), make("div", { class: "filter" }, find), make("div", { class: "days" }, days.length > 0 ? days.map((name) => column(name, undefined, latest.filter((one) => dayName(ended(one)) === name).map((one) => row(one, label(...look(one)), one.mergedAt && hour(one.mergedAt))))) : column("Nothing found", undefined, [], "No finished ticket."))];
}

function releases() {
  return [make("h1", {}, "Releases"), make("div", { class: "columns" }, state.projects.map((project) => {
    const waiting = state.requests.filter((one) => one.project === project.id && one.status === "merged" && !one.version && !one.job);
    const held = waiting.filter((one) => one.held);
    const fresh = waiting.filter((one) => !one.held);
    const also = project.also ?? [];
    const count = fresh.length + also.length;
    const live = project.releases.filter((one) => one.status === "live");
    const choice = make("select", { "aria-label": "Size" }, make("option", { value: "new" }, "Normal"), make("option", { value: "fix" }, "Small fix"), make("option", { value: "big" }, "Big one"));
    return make("section", {},
      make("h2", {}, project.name),
      make("p", { class: "soft" }, project.url ? dots(project.live ? `${project.live} is live` : "Live", count > 0 ? `${count} new` : "nothing new") : "No live app is set up here."),
      project.copy && make("p", { class: "soft" }, project.copy.up ? make("a", { href: project.copy.url, target: "_blank", rel: "noreferrer" }, "Open the test copy") : "The test copy is not running", project.copy.note ? `: ${project.copy.note.split("\n")[0]}` : ""),
      project.busy && make("p", {}, label(project.busy, "blue")),
      project.notice && make("p", { class: "bad words" }, project.notice),
      fresh.length > 0 && [make("h3", {}, "New since then"), ...fresh.map((one) => row(one, make("span")))],
      also.length > 0 && [make("h3", {}, "Also goes live"), ...also.map((title) => make("div", { class: "row" }, make("span", { class: "name" }, title)))],
      held.length > 0 && [make("h3", {}, "Taken back"), ...held.map((one) => row(one, make("span")))],
      project.url && !project.busy && state.owner && make("div", { class: "buttons" }, count > 0 && choice, count > 0 && press("Release", () => ({ act: "release", project: project.id, level: choice.value }), "main"), held.length > 0 && sure("Release with what was taken back", "Yes, everything", () => ({ act: "release", project: project.id, level: choice.value, withHeld: true })), live.length > 1 && sure("Go back", `Go back to ${live.at(-2).version}?`, () => ({ act: "back", project: project.id }))),
      project.releases.length > 0 && [make("h3", {}, "Earlier"), ...project.releases.toReversed().slice(0, 6).map((one) => make("div", { class: "row" }, make("div", {}, make("span", { class: "name" }, one.version), make("span", { class: "soft words" }, one.notes.replace(/^## /gm, "").replace(/\n\n/g, "\n"))), label({ live: day(one.at), failed: "Did not start", starting: "Starting" }[one.status] ?? "Taken back", one.status === "live" ? "green" : one.status === "starting" ? "blue" : "red")))],
    );
  }))];
}

function room(one) {
  if (!one.on) return label(one.seen ? `Off since ${day(one.seen)}` : "Never seen", "");
  if (one.hold?.until > state.now) return label("Waits", "amber");
  return one.room ? label("Has room", "green") : label("Full", "amber");
}

function settings() {
  const { paused, pausedProjects, most } = state.settings;
  return [make("h1", {}, "Settings"), make("div", { class: "columns" },
    make("section", {}, make("h2", {}, "Work"),
      make("div", { class: "row" }, make("div", {}, "Everything"), paused ? press("Go on", { act: "set", paused: false }, "main") : press("Pause", { act: "set", paused: true })),
      state.projects.map((project) => make("div", { class: "row" }, make("div", {}, project.name), pausedProjects.includes(project.id) ? press("Go on", { act: "set", project: project.id, pausedProject: false }, "main") : press("Pause", { act: "set", project: project.id, pausedProject: true }))),
      make("div", { class: "row" }, make("div", {}, "At the same time"), make("span", {}, press("−", { act: "set", most: most - 1 }, "plain"), ` ${most} `, press("+", { act: "set", most: most + 1 }, "plain")))),
    make("section", {}, make("h2", {}, "Computers"),
      state.computers.map((one) => make("div", { class: "row" }, make("div", {}, make("span", { class: "name" }, one.name), make("span", { class: "soft" }, dots(one.version ? `Version ${one.version}` : "Version unknown", AIS[one.ai], one.disk !== undefined && `${one.disk} GB free`, one.slots && `up to ${one.slots} at once`, one.hold?.until > state.now && one.hold.why))), state.achentic && (one.installed?.commit !== state.achentic.commit || one.version !== state.achentic.version) && label("Behind", "amber"), room(one), one.helper && sure("Remove", "Remove it?", () => ({ act: "remove computer", id: one.id }))))),
    make("section", {}, make("h2", {}, "Who may build"),
      state.projects.map((project) => make("div", { class: "row" }, make("div", {}, project.name), make("span", {}, Object.entries(AIS).map(([ai, words]) => press(words, () => ({ act: "set", project: project.id, ais: project.ais.includes(ai) ? project.ais.filter((one) => one !== ai) : [...project.ais, ai] }), project.ais.includes(ai) ? "main" : "plain")))))),
  )];
}

function stage(one) {
  const at = one.version ? 4 : one.status === "merged" ? 3 : isChecked(one) ? 2 : one.status === "working" || one.steps.length > 1 ? 1 : 0;
  return make("div", { class: "bar" }, STAGES.map((name, place) => make("span", { class: `${place <= at ? "done" : ""} ${place === at ? "now" : ""}` }, name)));
}

const SHOWS = {
  Summary: (one) => [
    one.stopReason && one.status === "stopped" && [make("h3", {}, "Why it stopped"), make("p", { class: "words bad" }, one.stopReason)],
    one.summary && [make("h3", {}, "What was built"), make("p", { class: "words" }, one.summary)],
    one.remarks && [make("h3", {}, "The checker's remarks"), make("p", { class: "words" }, one.remarks)],
    make("h3", {}, "What was asked"), make("p", { class: "words" }, one.text),
    one.lane && make("p", { class: "soft" }, `${one.lane === "fast" ? "Fast lane" : "Full lane"}, because ${one.why}.`),
  ],
  History: (one) => one.steps.map((step) => make("div", { class: "step" }, dot(step.bad ? "red" : ""), make("div", {}, step.what, make("div", { class: "soft" }, dots(step.who, day(step.at), step.ms && minutes(step.ms))), step.detail && make("p", { class: "soft words" }, step.detail)))),
  "Time & cost": (one) => {
    const list = one.steps.filter((step) => step.ms);
    const total = (name) => list.reduce((sum, step) => sum + (step[name] ?? 0), 0);
    return make("table", {}, make("tr", {}, ["Step", "Model", "Time", "Cost"].map((name) => make("th", {}, name))), list.map((step) => make("tr", {}, [step.who, dots(step.model, step.effort), minutes(step.ms), money(step.cost) || (step.tokens ? `${Math.round(step.tokens / 1000)}k tokens` : "")].map((text) => make("td", {}, text)))), make("tr", {}, ["Together", "", list.length > 0 ? minutes(total("ms")) : "", money(total("cost"))].map((text) => make("td", {}, text))));
  },
};

function decisions(one) {
  if (!state.owner) return make("p", { class: "soft" }, LOOK_ONLY);
  const to = (what) => ({ act: "change", id: one.id, what });
  const open = ["queued", "working", "github"].includes(one.status);
  if (!open && !["idea", "stopped"].includes(one.status)) return "";
  return make("div", { class: "buttons" },
    one.status === "idea" && press("Yes, build it", to("yes"), "main"),
    one.status === "stopped" && press("Try again", to("again"), "main"),
    open && (one.paused ? press("Go on", to("resume"), "main") : press("Pause", to("pause"))),
    sure(one.status === "idea" ? "No" : "Drop it", "Yes, drop it", () => to("drop")));
}

async function openRequest(id, again = false) {
  const one = await ask(`/request/${encodeURIComponent(id)}`);
  if (opened !== id) return;
  if (again && dialog.querySelector(".sure")) return;
  const { now, note, tested, ...still } = one;
  const text = JSON.stringify([still, now?.phase]);
  if (again && dialog.dataset.shown === text) return dialog.querySelector(".live").replaceWith(nowBox(one));
  dialog.dataset.shown = text;
  const project = projectOf(one.project);
  const [words, colour] = look(one);
  const body = make("div", { role: "tabpanel" });
  const tabs = make("div", { class: "tabs", role: "tablist" });
  const choose = (name) => {
    tab = name;
    tabs.replaceChildren(...Object.keys(SHOWS).map((title) => make("button", { role: "tab", "aria-selected": String(title === name), onclick: () => choose(title) }, title)));
    body.replaceChildren(...[SHOWS[name](one)].flat(3).filter((part) => part instanceof Node));
  };
  const at = dialog.scrollTop;
  dialog.replaceChildren(
    make("div", { class: "top" }, make("div", {}, make("h2", { id: "title" }, one.title), make("p", { class: "soft" }, dots(one.id, project.name, state.computers.find(({ id }) => id === one.machine)?.name ?? one.machine), " \u00a0", label(words, colour)), one.pull && project.repo && make("a", { class: "soft", href: `https://github.com/${project.repo}/pull/${one.pull}`, target: "_blank", rel: "noreferrer" }, `Pull request ${one.pull}`)), make("button", { class: "plain", "aria-label": "Close", onclick: () => dialog.close() }, "✕")),
    ...[decisions(one)].filter(Boolean), make("p", { class: "said bad", role: "alert" }), stage(one), nowBox(one), tabs, body,
  );
  choose(tab);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = again ? at : 0;
}

function draw(force = false) {
  if (!state) return;
  const hash = location.hash || "#/";
  const request = /^#\/request\/(.+)$/.exec(hash)?.[1];
  const page = request ? (main.dataset.page ?? "#/") : hash;
  const text = JSON.stringify([state.owner, state.achentic, state.settings, state.queue, state.requests, state.projects, state.joining, state.computers.map(({ seen, ...one }) => one), page, Math.floor(state.now / 60_000)]);
  const busy = main.contains(document.activeElement) && ["INPUT", "SELECT"].includes(document.activeElement.tagName);
  if (force || (text !== shown && !busy && !main.querySelector(".sure"))) {
    const held = document.activeElement?.id;
    shown = text;
    main.dataset.page = page;
    main.replaceChildren(...[({ "#/tickets": tickets, "#/releases": releases, "#/settings": settings }[page] ?? home)()].flat(3).filter(Boolean));
    if (held && held !== "title") document.getElementById(held)?.focus();
    const waits = waiting().length;
    const isNew = state.requests.some((one) => one.status === "merged" && !one.version && !one.held && projectOf(one.project).url) || state.projects.some((one) => one.also?.length > 0);
    document.querySelector("nav").replaceChildren(...PAGES.map(([name, link]) => make("a", { href: link, ...(link === page ? { "aria-current": "page" } : {}) }, name, name === "Releases" && isNew && dot("green"), name === "Home" && waits > 0 && make("small", { class: "count" }, waits))));
  }
  const again = opened === request;
  opened = request;
  if (request) openRequest(request, again).catch((error) => say(error.message));
  else if (dialog.open) dialog.close();
}

async function refresh(force) {
  try {
    const latest = await ask("/state");
    if (state?.achentic && state.achentic.commit !== latest.achentic?.commit) return location.reload();
    state = latest;
    say();
    draw(force);
  } catch (error) {
    say(error.message === "Failed to fetch" ? "Mission control does not answer. It tries again by itself." : error.message);
  }
}

dialog.addEventListener("close", () => {
  if (opened) location.hash = main.dataset.page ?? "#/";
});
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});
addEventListener("hashchange", () => draw());
setInterval(() => document.hidden || refresh(), EVERY_MS);
document.addEventListener("visibilitychange", () => document.hidden || refresh());
refresh();
