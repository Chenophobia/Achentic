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
let refreshId = 0;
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

function ticketState(one) {
  const { status, version, held, now } = one;
  const paused = (one.paused || one.pausedBySettings) && ["queued", "working", "github"].includes(status);
  const checking = status === "github" || (status === "working" && (now ? now.phase === "Checking" : (one.job || one.pull) && !one.repairing));
  const at = status === "merged" ? (version ? 4 : 3) : checking ? 2 : status === "working" ? 1 : 0;
  const queue = { idea: ["Waits for your yes", "amber"], stopped: ["Stuck", "red"], dropped: ["Dropped", ""] };
  const [words, colour] = paused ? ["Paused", "amber"] : queue[status] ?? [
    held && at === 3 ? "Taken back" : at === 4 ? `Live in ${version}` : STAGES[at],
    held && at === 3 ? "amber" : ["", "blue", "violet", "green", "green"][at],
  ];
  const waits = status === "queued" ? (one.after ?? []).filter((id) => state.requests.some((other) => other.id === id && !["merged", "dropped"].includes(other.status))) : [];
  const what = paused ? words : [
    () => status === "queued" ? (waits.length ? `Waits for ${waits.join(", ")}` : one.id === state.queue[0] ? "Next" : "Waits for its turn") : status === "dropped" ? words : "Waits for you",
    () => one.note || one.now?.phase || words,
    () => status === "github" ? (one.tested?.state === "green" ? "Goes in now" : "Waits for the tests at GitHub") : one.note || words,
    () => held ? words : "Waits for the release",
    () => words,
  ][at]();
  return { at, words, colour, what };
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
    const message = dialog.open && dialog.querySelector(".said");
    if (message) message.textContent = error.message;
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

function nowBox(one, { at, what, colour }) {
  if (at !== 1 && at !== 2) return false;
  const computer = state.computers.find(({ id }) => id === one.machine);
  const quiet = one.now?.quiet > QUIET_MS && `no sign of life for ${minutes(one.now.quiet)}`;
  const who = one.status === "github" ? "GitHub" : at === 2 ? "Checker" : ["Preparing", "Quick checks"].includes(one.now?.phase) ? "Achentic" : "Builder";
  const time = one.now?.since && minutes(state.now - one.now.since);
  return make("div", {}, make("h3", {}, "Right now"), make("p", {}, label(what, colour)), make("p", { class: "soft" }, dots(who, computer?.name ?? one.machine, time && `for ${time}`, quiet, atGithub(one))));
}

const opens = (one) => () => (location.hash = `#/request/${one.id}`);

const finished = (one, date) => {
  const { words, colour } = ticketState(one);
  return make("div", { class: `row ${colour}` }, make("button", { class: "open", onclick: opens(one) }, make("span", { class: "name" }, one.title), make("span", { class: "soft" }, dots(one.id, projectOf(one.project).name))), make("span", { class: "state", title: words }, dot(colour), date));
};

function card(one, { colour, what }, side) {
  return make("div", { class: `row ${colour}` }, make("button", { class: "open", onclick: opens(one) }, make("span", { class: "number" }, one.id), make("span", { class: "name" }, one.title), make("span", { class: "doing" }, dot(colour), what)), side);
}

const column = (title, colour, rows, empty) => make("section", { class: colour ?? "" }, make("h2", {}, colour !== undefined && dot(colour), title, rows.length > 0 && make("small", {}, rows.length)), rows.length > 0 ? rows : make("p", { class: "soft empty" }, empty));

const LOOK_ONLY = "You can only look here. Decide in mission control on your PC or your phone.";

const needsYou = (one) => ["idea", "stopped"].includes(one.status) && !one.job;

function waiting() {
  const line = (name, why, button) => make("li", {}, make("span", {}, make("span", { class: "name" }, name), make("span", { class: "soft" }, why)), button);
  const asks = state.requests.filter(needsYou);
  return [
    ...state.joining.map((one) => line(`${one.name} wants to help build`, `Code ${one.code}`, press("Allow", { act: "allow computer", id: one.id, code: one.code }, "main"))),
    ...asks.map((one) => line(one.title, dots(one.id, one.status === "stopped" ? "Stuck" : one.by === "error" ? "Found in the live app" : "Idea"), make("button", { onclick: opens(one) }, state.owner ? "Decide" : "Open"))),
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

const byProject = () => state.projects.length > 1 && make("div", { class: "pills", role: "group", "aria-label": "Project" }, [{ id: "", name: "All" }, ...state.projects].map(({ id, name }) => make("button", { id: `filter-${id}`, "aria-pressed": String(id === onlyProject), onclick: () => { onlyProject = id; draw(true); } }, name)));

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
  const placed = list.map((one) => [one, ticketState(one)]);
  const shownAs = (at) => placed.filter(([, status]) => status.at === at).map(([one, status]) => card(one, status));
  const merged = placed.filter(([one, status]) => status.at >= 3 && !one.job).sort(([a], [b]) => b.mergedAt - a.mergedAt).slice(0, 5).map(([one, status]) => card(one, status));
  const queue = inOrder(list).map((one) => card(one, ticketState(one), one.status === "queued" && !one.paused && !one.pausedBySettings && one.id !== state.queue[0] && up(one)));
  const paused = state.settings.paused && make("p", { class: "buttons" }, label("Everything is paused", "amber"), press("Go on", { act: "set", paused: false }, "main"));
  return [banner(), paused, byProject(), make("div", { class: "columns board" }, column("Queue", "", queue, "Nothing waits."), column("Building", "blue", shownAs(1), "Nothing is being built."), column("Checking", "violet", shownAs(2), "Nothing is being checked."), column("Merged", "green", merged, "Nothing yet."))];
}

function dayName(at) {
  const date = new Date(at);
  const days = Math.round((new Date(state.now).setHours(0, 0, 0, 0) - date.setHours(0, 0, 0, 0)) / 86_400_000);
  return ["Today", "Yesterday"][days] ?? date.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
}

function tickets() {
  const ended = (one) => one.mergedAt ?? one.created;
  const list = state.requests.filter((one) => ["merged", "dropped"].includes(one.status) && !one.job && (!onlyProject || one.project === onlyProject) && `${one.id} ${one.title}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => ended(b) - ended(a));
  const find = make("input", { type: "search", id: "search", placeholder: "Search", "aria-label": "Search", value: search, oninput: (event) => { search = event.target.value; draw(true); } });
  return [make("h1", {}, "Finished tickets"), make("div", { class: "filter" }, find, byProject()),
    list.length ? make("div", { class: "finished" }, list.slice(0, 200).map((one) => finished(one, dayName(ended(one))))) : make("p", { class: "soft" }, "No finished ticket found.")];
}

const GROUPS = [["new", "New", "green"], ["improved", "Improved", "blue"], ["fixed", "Fixed", "amber"], ["also", "Also in it", ""], ["held", "Taken back", ""]];
const LEVELS = [["new", "Normal"], ["fix", "Small fix"], ["big", "Big one"]];
const releaseDate = (at) => new Date(at).toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" });
const releaseLine = (notes) => (notes ?? "").split("\n").filter((line) => line.trim() && !line.startsWith("## ")).map((line) => line.replace(/^- /, "")).join(" · ");
const closeButton = () => make("button", { class: "close plain", "aria-label": "Close", onclick: () => dialog.close() }, "×");

function releaseGroups(project) {
  const groups = { new: [], improved: [], fixed: [], also: [...project.also], held: [] };
  for (const one of state.requests) {
    if (one.project !== project.id || one.status !== "merged" || one.version || one.job) continue;
    const kind = one.held ? "held" : ["new", "improved", "fixed"].includes(one.kind) ? one.kind : "also";
    groups[kind].push(one);
  }
  return groups;
}

function confirmRelease(project, groups, trigger) {
  let level = "new";
  const title = make("h2", { id: "title" });
  const message = make("p", { class: "said bad", role: "alert" });
  const confirm = make("button", { class: "main", onclick: async () => {
    const answer = await act({ act: "release", project: project.id, level, withHeld: groups.held.length > 0, expected: project.next[level] }, confirm);
    if (answer !== undefined) dialog.close();
  } }, "Release");
  const choices = LEVELS.map(([key, text]) => make("button", { onclick: () => { level = key; choose(); } }, text, make("span", { class: "soft" }, project.next[key])));
  const choose = () => {
    title.textContent = "Release " + project.name + " " + project.next[level] + "?";
    choices.forEach((button, index) => button.setAttribute("aria-pressed", String(LEVELS[index][0] === level)));
  };
  choose();
  dialog.className = "release-question";
  dialog.replaceChildren(
    make("div", { class: "top" }, title, closeButton()),
    make("ul", { class: "release-items preview" }, Object.entries(groups).flatMap(([kind, items]) => items.map((item) => make("li", {}, item.title ?? item, kind === "held" && make("span", { class: "soft" }, " · Taken back"))))),
    make("div", { class: "choices", role: "group", "aria-label": "Release size" }, choices),
    message,
    make("div", { class: "buttons" }, confirm, make("button", { onclick: () => dialog.close() }, "Cancel")),
  );
  dialog.addEventListener("close", () => (document.getElementById(trigger.id) ?? trigger).focus(), { once: true });
  dialog.showModal();
}

function releases() {
  return [make("h1", {}, "Releases"), make("div", { class: "columns releases" }, state.projects.map((project) => {
    const groups = releaseGroups(project);
    const pending = Object.values(groups).some((items) => items.length);
    const canRelease = project.url && state.owner && !project.busy;
    const history = project.releases.toReversed();
    const current = history.find((one) => one.status === "live");
    const previous = history.slice(history.indexOf(current) + 1).find((one) => one.status === "live");
    return make("section", { class: "release" },
      make("div", { class: "top" }, make("div", {}, make("h2", {}, project.name),
        project.live ? label(project.live + " is live", "green") : make("p", { class: "soft" }, project.url ? "No version recorded" : "No live app set up")),
        canRelease && pending && make("button", { id: "release-" + project.id, class: "main", disabled: !project.next, onclick: (event) => confirmRelease(project, groups, event.currentTarget) }, "Release")),
      project.busy && make("p", { class: "release-note" }, label(project.busy, "blue")),
      project.notice && make("p", { class: "release-note bad words" }, project.notice),
      project.copy && (project.copy.up ? make("a", { class: "release-note soft", href: project.copy.url, target: "_blank", rel: "noreferrer" }, "Open the test copy") : make("p", { class: "release-note soft" }, "The test copy is not running")),
      pending ? GROUPS.map(([key, title, colour]) => groups[key].length > 0 && make("div", { class: "release-group" },
        make("h3", {}, dot(colour), title), make("ul", { class: "release-items" }, groups[key].map((item) => make("li", {}, item.id ? make("a", { href: "#/request/" + item.id }, item.title) : item)))))
        : project.live && make("p", { class: "release-note soft" }, "Everything is live."),
      history.length > 0 && make("div", { class: "versions" }, make("h3", {}, "Versions"), make("ul", {}, history.map((one) => {
        const line = releaseLine(one.notes);
        const side = one === current ? label("Live", "green") : one === previous && canRelease
          ? sure("Go back", "Go back to " + one.version + "?", () => ({ act: "back", project: project.id }))
          : one.status !== "live" && label({ failed: "Did not start", starting: "Starting", "taken back": "Taken back" }[one.status], one.status === "failed" ? "red" : one.status === "starting" ? "blue" : "");
        return make("li", {}, make("div", {}, make("span", { class: "version" }, one.version), make("span", { class: "soft date" }, releaseDate(one.at)),
          line && make("p", { class: "soft release-line", title: line }, line)), side);
      }))),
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
      state.computers.map((one) => make("div", { class: "row" }, make("div", {}, make("span", { class: "name" }, one.name), make("span", { class: "soft" }, dots(AIS[one.ai], one.disk !== undefined && `${one.disk} GB free`, one.slots && `up to ${one.slots} at once`, one.hold?.until > state.now && one.hold.why))), room(one), one.helper && sure("Remove", "Remove it?", () => ({ act: "remove computer", id: one.id }))))),
    make("section", {}, make("h2", {}, "Who may build"),
      state.projects.map((project) => make("div", { class: "row" }, make("div", {}, project.name), make("span", {}, Object.entries(AIS).map(([ai, words]) => press(words, () => ({ act: "set", project: project.id, ais: project.ais.includes(ai) ? project.ais.filter((one) => one !== ai) : [...project.ais, ai] }), project.ais.includes(ai) ? "main" : "plain")))))),
  )];
}

const stage = (at) => make("div", { class: "bar", "aria-label": "Progress" }, STAGES.map((name, place) => make("span", { class: place <= at ? "done" : "", ...(place === at ? { "aria-current": "step" } : {}) }, name)));
const fact = (title, text) => text && [make("h3", {}, title), make("p", { class: "words" }, text)];
const lines = (entries) => entries.length > 0 && make("ul", { class: "ticket-lines" }, entries.map(([text, detail]) => make("li", {}, make("span", { class: "words" }, text), detail && make("span", { class: "soft" }, detail))));
const events = (list) => lines((list ?? []).map(({ text, at }) => [text, hour(at)]));

const SHOWS = {
  Summary: (one, status) => [
    one.status === "stopped" && fact("Why it stopped", one.stopReason),
    fact("What was asked", one.text), fact("What was built", one.summary),
    nowBox(one, status),
  ],
  History: (one) => one.steps.map((step) => make("div", { class: "step" }, dot(step.bad ? "red" : ""), make("div", {}, step.what, make("div", { class: "soft" }, dots(step.who, day(step.at), step.ms && minutes(step.ms))), step.detail && make("p", { class: "soft words" }, step.detail)))),
  Checks: (one) => [
    fact("GitHub", atGithub(one).replace(/^GitHub: /, "")),
    one.verdict && fact("Checker", one.verdict === "PASS" ? "It works" : "Sent it back"),
    fact("Remarks", one.remarks),
    one.lane && fact(one.lane === "fast" ? "Fast lane" : "Full lane", one.why),
  ],
  Agents: (one) => {
    const used = one.steps.filter((step) => ["Builder", "Checker"].includes(step.who));
    const agents = new Map(used.map(({ who, model, effort }) => [dots(who, model, effort), [who, dots(model, effort)]]));
    const computer = state.computers.find(({ id }) => id === one.machine);
    return [lines([...agents.values()]), computer && fact("Computer", dots(computer.name, AIS[computer.ai]))];
  },
  Files: (one) => lines((one.files ?? []).map((file) => [file])),
  Commands: (one) => events(one.activity?.commands),
  Steps: (one) => events(one.activity?.steps),
  "Time & cost": (one) => {
    const list = one.steps.filter((step) => step.ms);
    if (!list.length) return false;
    const total = (name) => list.reduce((sum, step) => sum + (step[name] ?? 0), 0);
    return make("table", {}, make("thead", {}, make("tr", {}, ["Step", "Model", "Time", "Cost"].map((name) => make("th", { scope: "col" }, name)))), make("tbody", {},
      list.map((step) => make("tr", {}, [step.who, dots(step.model, step.effort), minutes(step.ms), money(step.cost) || (step.tokens ? Math.round(step.tokens / 1000) + "k tokens" : "")].map((text) => make("td", {}, text)))),
      make("tr", {}, ["Together", "", minutes(total("ms")), money(total("cost"))].map((text) => make("td", {}, text)))));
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

function openRequest(one, again) {
  const project = projectOf(one.project);
  const status = ticketState(one);
  const panel = (name) => [SHOWS[name](one, status)].flat(3).filter((part) => part instanceof Node);
  const panels = Object.fromEntries(Object.keys(SHOWS).map((name) => [name, panel(name)]).filter(([, nodes]) => nodes.length));
  tab = Object.hasOwn(panels, tab) ? tab : Object.keys(panels)[0];
  const head = make("div", { class: "ticket-head", "data-view": JSON.stringify([one.title, project.name, status.at, status.words, status.colour, state.owner, one.paused]) },
    make("div", { class: "top" }, make("h2", { id: "title" }, one.title), closeButton()),
    make("div", { class: "soft ticket-id" }, dots(one.id, project.name), label(status.words, status.colour)),
    decisions(one), stage(status.at));
  if (!again || !dialog.open) {
    dialog.className = "ticket";
    dialog.replaceChildren(head, make("p", { class: "said bad", role: "alert" }), make("div", { class: "tabs", role: "group", "aria-label": "Ticket details" }), make("div", { class: "ticket-panel" }));
  } else if (dialog.querySelector(".ticket-head").dataset.view !== head.dataset.view) {
    const focus = [...dialog.querySelectorAll(".ticket-head button")].indexOf(document.activeElement);
    dialog.querySelector(".ticket-head").replaceWith(head);
    if (focus !== -1) head.querySelectorAll("button")[focus]?.focus();
  }
  const tabs = dialog.querySelector(".tabs");
  const body = dialog.querySelector(".ticket-panel");
  const choose = (name) => {
    tab = name;
    for (const button of tabs.children) button.setAttribute("aria-pressed", String(button.textContent === tab));
    if (!Array.from(body.childNodes).every((node, i) => node.isEqualNode(panels[name]?.[i])) || body.childNodes.length !== panels[name]?.length) body.replaceChildren(...(panels[name] ?? []));
  };
  if (Object.keys(panels).join("|") !== [...tabs.children].map((button) => button.textContent).join("|")) {
    const focused = tabs.contains(document.activeElement);
    tabs.replaceChildren(...Object.keys(panels).map((name) => make("button", {}, name)));
    if (focused) [...tabs.children].find((button) => button.textContent === tab)?.focus();
  }
  for (const button of tabs.children) button.onclick = () => choose(button.textContent);
  choose(tab);
  if (!dialog.open) dialog.showModal();
}

const route = () => location.hash || "#/";
const ticketId = () => /^#\/request\/(.+)$/.exec(route())?.[1];

function draw(force = false) {
  if (!state) return;
  const request = ticketId();
  const page = request ? (main.dataset.page ?? "#/") : route();
  const cards = state.requests.map(({ now, tested, ...one }) => [one, now?.phase, tested?.state]);
  const text = JSON.stringify([state.owner, state.settings, state.queue, cards, state.projects, state.joining, state.computers.map(({ seen, ...one }) => one), page, Math.floor(state.now / 60_000)]);
  if (force || page !== main.dataset.page || (text !== shown && !main.querySelector(".sure"))) {
    const active = document.activeElement;
    const selection = active.id === "search" && [active.selectionStart, active.selectionEnd];
    shown = text;
    main.dataset.page = page;
    main.replaceChildren(...[({ "#/tickets": tickets, "#/releases": releases, "#/settings": settings }[page] ?? home)()].flat(3).filter(Boolean));
    const held = active.id && document.getElementById(active.id);
    if (held) {
      held.focus();
      if (selection) held.setSelectionRange(...selection);
    }
    const waits = waiting().length;
    const isNew = state.projects.some((project) => project.url && Object.values(releaseGroups(project)).some((items) => items.length));
    document.querySelector("nav").replaceChildren(...PAGES.map(([name, link]) => make("a", { href: link, ...(link === page ? { "aria-current": "page" } : {}) }, name, name === "Releases" && isNew && dot("green"), name === "Home" && waits > 0 && make("small", { class: "count" }, waits))));
  }
  if (request && state.ticket?.id === request) {
    const again = opened === request && dialog.open;
    if (!again) tab = "Summary";
    opened = request;
    openRequest({ ...state.requests.find((one) => one.id === request), ...state.ticket }, again);
  } else if (opened && request !== opened) {
    opened = undefined;
    dialog.close();
  }
}

async function refresh(force) {
  const requested = ticketId();
  const id = ++refreshId;
  try {
    const answer = await ask(requested ? "/state?ticket=" + encodeURIComponent(requested) : "/state");
    if (id !== refreshId) return;
    state = answer;
    say(requested && !state.ticket ? "There is no ticket " + requested : undefined);
    draw(force);
  } catch (error) {
    if (id === refreshId) say(error.message === "Failed to fetch" ? "Mission control does not answer. It tries again by itself." : error.message);
  }
}

dialog.addEventListener("close", () => {
  if (opened && ticketId() === opened) location.hash = main.dataset.page ?? "#/";
});
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) {
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  }
});
addEventListener("hashchange", () => { draw(); refresh(); });
setInterval(() => document.hidden || refresh(), EVERY_MS);
document.addEventListener("visibilitychange", () => document.hidden || refresh());
refresh();
