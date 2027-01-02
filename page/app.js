import { projects } from "./projects.mjs";
import { AIS, holdWords, settings, shortOnRoom } from "./settings.mjs";
import { atGithub, board, live, minutes, needsYou, STAGES, ticketState, ticketTldr, workClock } from "./tickets.mjs";

const PAGES = [["Home", "#/"], ["Tickets", "#/tickets"], ["Releases", "#/releases"], ["Projects", "#/projects"], ["Settings", "#/settings"]];
const EVERY_MS = 2500;
const QUIET_MS = 10_000;

const main = document.querySelector("main");
const nav = document.querySelector("nav");
const dialog = document.querySelector("dialog");
const trouble = document.querySelector("#trouble");
const connection = document.querySelector("#connection");
const pageVersion = document.querySelector('meta[name="page-version"]').content;
const startedAt = performance.now();
const confirmations = new Map();
let state;
let shown = "";
let opened;
let refreshId = 0;
let answeredId = 0;
let heardAt;
let signIn = false;
let tab;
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
const hour = (at) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = (at) => new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const money = (cost) => (cost ? `$${cost.toFixed(2)}` : "");
const projectOf = (id) => state.projects.find((one) => one.id === id) ?? { id, name: id };

async function ask(path, input) {
  const response = await fetch(path, {
    redirect: "manual", cache: "no-store",
    ...(input ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) } : { signal: AbortSignal.timeout(4000) }),
  });
  if (response.type === "opaqueredirect" || response.status === 401 || (!input && response.status === 403)) {
    throw new Error("Your sign-in has run out.", { cause: "sign-in" });
  }
  const said = await response.json().catch(() => undefined);
  if (!response.ok || !said) throw new Error(said?.error ?? "Mission control gave no answer.");
  return said;
}

function say(text) {
  trouble.textContent = text ?? "";
  trouble.hidden = !text;
}

async function act(input, button) {
  const focused = document.activeElement === button && button.id;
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
    if (focused && document.activeElement === document.body) document.getElementById(focused)?.focus();
  }
}

const press = (text, input, kind = "") => state.owner && make("button", { class: kind, onclick: (event) => act(typeof input === "function" ? input() : input, event.currentTarget) }, text);

function sure(text, question, input) {
  if (!state.owner) return false;
  const key = JSON.stringify([input(), question]);
  const button = make("button", { class: confirmations.has(key) ? "sure" : "", "data-confirm": key }, confirmations.has(key) ? question : text);
  button.addEventListener("click", () => {
    if (confirmations.has(key)) return act(input(), button);
    confirmations.set(key, setTimeout(() => {
      confirmations.delete(key);
      for (const armed of document.querySelectorAll("button.sure")) {
        if (armed.dataset.confirm !== key) continue;
        armed.classList.remove("sure");
        armed.textContent = text;
      }
    }, 5000));
    button.classList.add("sure");
    button.textContent = question;
  });
  return button;
}

function elapsed(since, worked, relative) {
  const now = state.now + performance.now() - heardAt;
  const ms = worked + (since ? Math.max(0, now - since) : 0);
  if (relative) return "for " + minutes(ms);
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function clock(since, worked = 0, relative = false, pausedAt) {
  if (since !== undefined && pausedAt !== undefined) {
    worked += Math.max(0, pausedAt - since);
    since = undefined;
  }
  return make("span", { class: relative ? "" : "clock", ...(since && { "data-since": since, "data-worked": worked, "data-relative": String(relative) }) }, elapsed(since, worked, relative));
}

function nowBox(one, { what, colour }) {
  const activity = live(one, state);
  if (!activity) return false;
  const more = activity.more.map((part, index) => one.status === "working" && index === 1 && part ? clock(one.now.since, 0, true) : part)
    .filter(Boolean).flatMap((part, index) => index ? [" · ", part] : [part]);
  return make("div", {}, make("h3", {}, "Right now"), make("p", {}, label(what, colour)),
    make("p", { class: "soft" }, more));
}

const opens = (one) => () => (location.hash = `#/request/${one.id}`);

const finished = (one, date) => {
  const { words, colour } = ticketState(one, state);
  const { worked } = workClock(one);
  const tldr = ticketTldr(one);
  return make("div", { class: `row ${colour}` },
    make("button", { class: "open", onclick: opens(one) }, make("span", { class: "name" }, one.title),
      tldr && make("span", { class: "ticket-short" }, tldr), make("span", { class: "soft" }, dots(one.id, projectOf(one.project).name))),
    make("span", { class: "state", title: words }, dot(colour), date, one.status === "merged" && clock(undefined, worked)));
};

function card(one, { at, colour, what }, side) {
  const { worked, since, pausedAt } = workClock(one);
  const moving = colour === "blue" || colour === "violet";
  return make("div", { class: `row ${colour}${moving ? " moving" : ""}${one.version ? " released" : ""}` },
    make("button", { class: "open", onclick: opens(one) }, make("span", { class: "number" }, one.id), make("span", { class: "name" }, one.title),
      make("span", { class: "doing" }, dot(colour), what, at > 0 && clock(since, worked, false, pausedAt))), side);
}

const column = (title, colour, rows, empty) => make("section", { class: colour ?? "" }, make("h2", {}, colour !== undefined && dot(colour), title, rows.length > 0 && make("small", {}, rows.length)), rows.length > 0 ? rows : make("p", { class: "soft empty" }, empty));

const LOOK_ONLY = "You can only look here. Decide in mission control on your PC or your phone.";

function waiting() {
  const line = (name, why, button) => make("li", {}, make("span", {}, make("span", { class: "name" }, name), make("span", { class: "soft" }, why)), button);
  const asks = state.requests.filter(needsYou);
  return [
    ...state.computers.filter(shortOnRoom).map((one) => line(one.name, dots(shortOnRoom(one), holdWords(one, state.now, day)))),
    ...state.joining.map((one) => line(`${one.name} wants to help build`, `Code ${one.code}`, press("Allow", { act: "allow computer", id: one.id, code: one.code }, "main"))),
    ...asks.map((one) => line(one.title, dots(one.id, one.status === "stopped" ? "Stuck" : one.by === "error" ? "Found in the live app" : "Idea"), make("button", { onclick: opens(one) }, state.owner ? "Decide" : "Open"))),
    ...state.computers.filter((one) => !shortOnRoom(one) && holdWords(one, state.now, day)).map((one) => line(`${one.name} waits`, holdWords(one, state.now, day))),
  ];
}

const MOST_WAITING = 3;

function banner() {
  const all = waiting();
  const visible = MOST_WAITING + state.computers.filter(shortOnRoom).length;
  const more = all.length - visible;
  return all.length > 0 && make("aside", { class: "needs amber", "aria-label": "Needs you" }, make("h2", {}, dot("amber"), "Needs you"), make("ul", {}, all.slice(0, visible), more > 0 && make("li", { class: "soft" }, `${more} more after these`)));
}

function up(one) {
  const button = press("↑", { act: "change", id: one.id, what: "up" }, "up");
  if (button) button.ariaLabel = button.title = `Move ${one.id} up`;
  return button;
}

const byProject = () => state.projects.length > 1 && make("div", { class: "pills", role: "group", "aria-label": "Project" }, [{ id: "", name: "All" }, ...state.projects].map(({ id, name }) => make("button", { id: `filter-${id}`, "aria-pressed": String(id === onlyProject), onclick: () => { onlyProject = id; draw(true); } }, name)));

function home() {
  const groups = board(state, onlyProject);
  const cards = (list) => list.map((one) => card(one, ticketState(one, state)));
  const queue = groups.Queue.map((one) => {
    const status = ticketState(one, state);
    return card(one, status, one.status === "queued" && status.words !== "Paused" && one.id !== state.queue[0] && up(one));
  });
  const paused = state.settings.paused && make("p", { class: "buttons" }, label("Everything is paused", "amber"), press("Go on", { act: "set", paused: false }, "main"));
  return [banner(), paused, byProject(), make("div", { class: "columns board" }, column("Queue", "", queue, "Nothing waits."), column("Building", "blue", cards(groups.Building), "Nothing is being built."), column("Checking", "violet", cards(groups.Checking), "Nothing is being checked."), column("Merged", "green", cards(groups.Merged.slice(0, 5)), "Nothing yet."))];
}

function dayName(at, format = { weekday: "long" }, locale) {
  const date = new Date(at);
  const days = Math.round((new Date(state.now).setHours(0, 0, 0, 0) - date.setHours(0, 0, 0, 0)) / 86_400_000);
  return ["Today", "Yesterday"][days] ?? date.toLocaleDateString(locale, { day: "numeric", month: "long", ...format });
}

function tickets() {
  const ended = (one) => one.mergedAt ?? one.created;
  const list = state.requests.filter((one) => ["merged", "dropped"].includes(one.status) && !one.job && (!onlyProject || one.project === onlyProject) && `${one.id} ${one.title} ${ticketTldr(one) ?? ""}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => ended(b) - ended(a));
  const find = make("input", { type: "search", id: "search", placeholder: "Search", "aria-label": "Search", value: search, oninput: (event) => { search = event.target.value; draw(true); } });
  return [make("h1", {}, "Finished tickets"), make("div", { class: "filter" }, find, byProject()),
    list.length ? make("div", { class: "finished" }, list.slice(0, 200).map((one) => finished(one, dayName(ended(one))))) : make("p", { class: "soft" }, "No finished ticket found.")];
}

const GROUPS = [["new", "New", "green"], ["improved", "Improved", "blue"], ["fixed", "Fixed", "amber"], ["also", "Also in it", ""], ["held", "Taken back", ""]];
const LEVELS = [["new", "Normal"], ["fix", "Small fix"], ["big", "Big one"]];
function releaseDate(at) {
  const date = new Date(at);
  const now = new Date(state.now);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1);
  const recent = date.getFullYear() === now.getFullYear()
    || (date.getFullYear() === lastMonth.getFullYear() && date.getMonth() === lastMonth.getMonth());
  return dayName(at, recent ? {} : { year: "numeric" }, "en-GB");
}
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

function releaseItem(item, linked = false) {
  const tldr = item.builtTldr ?? item.tldr;
  const title = linked && item.id ? make("a", { href: "#/request/" + item.id }, item.title) : item.title ?? item;
  return make("li", {}, title, tldr && tldr !== item.title && make("p", { class: "soft ticket-short" }, tldr));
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
    make("ul", { class: "release-items preview" }, Object.values(groups).flatMap((items) => items.map((item) => {
      const line = releaseItem(item);
      if (item.held) line.append(make("span", { class: "soft" }, "Taken back"));
      return line;
    }))),
    make("div", { class: "choices", role: "group", "aria-label": "Release size" }, choices),
    message,
    make("div", { class: "buttons" }, confirm, make("button", { onclick: () => dialog.close() }, "Cancel")),
  );
  dialog.addEventListener("close", () => (document.getElementById(trigger.id) ?? trigger).focus(), { once: true });
  dialog.showModal();
}

const releaseButton = (project, groups, pending) => project.url && state.owner && !project.busy && pending &&
  make("button", { id: "release-" + project.id, class: "main", disabled: !project.next, onclick: (event) => confirmRelease(project, groups, event.currentTarget) }, "Release");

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
        releaseButton(project, groups, pending)),
      (project.waitingForStep || project.busy) && make("p", { class: "release-note" }, label(project.waitingForStep ? `Waits for ${project.waitingForStep} to finish its step` : project.busy, "blue")),
      project.notice && make("p", { class: "release-note bad words" }, project.notice),
      project.copy && (project.copy.up ? make("a", { class: "release-note soft", href: project.copy.url, target: "_blank", rel: "noreferrer" }, "Open the test copy") : make("p", { class: "release-note soft" }, "The test copy is not running")),
      pending ? GROUPS.map(([key, title, colour]) => groups[key].length > 0 && make("div", { class: "release-group" },
        make("h3", {}, dot(colour), title), make("ul", { class: "release-items" }, groups[key].map((item) => releaseItem(item, true)))))
        : project.live && make("p", { class: "release-note soft" }, "Everything is live."),
      history.length > 0 && make("div", { class: "versions" }, make("h3", {}, "Versions"), make("ul", {}, history.map((one) => {
        const line = releaseLine(one.notes);
        const side = one === current ? label("Live", "green") : one === previous && canRelease
          ? sure("Go back", "Go back to " + one.version + "?", () => ({ act: "back", project: project.id }))
          : one.status !== "live" && label({ failed: "Did not start", starting: "Starting", "taken back": "Taken back" }[one.status], one.status === "failed" ? "red" : one.status === "starting" ? "blue" : "");
        return make("li", {}, make("div", {}, make("span", { class: "version" }, one.version), make("span", { class: "soft date" }, releaseDate(one.at)),
          one.from && make("p", { class: "soft" }, `Started via ${one.from}`),
          one.backFrom && make("p", { class: "soft" }, `Taken back via ${one.backFrom}`),
          line && make("p", { class: "soft release-line", title: line }, line)), side);
      }))),
    );
  }))];
}

const stage = (at, stopped) => make("div", { class: "bar", "aria-label": "Progress" }, STAGES.map((name, place) => make("span", { class: place === at && stopped && at > 0 ? "bad" : place <= at ? "done" : "", ...(place === at ? { "aria-current": "step" } : {}) }, name)));
const fact = (title, text) => text && [make("h3", {}, title), make("p", { class: "words" }, text)];
const lines = (entries) => entries.length > 0 && make("ul", { class: "ticket-lines" }, entries.map(([text, detail]) => make("li", {}, make("span", { class: "words" }, text), detail && make("span", { class: "soft" }, detail))));
const events = (list) => lines((list ?? []).map(({ text, at }) => [text, hour(at)]));

const SHOWS = {
  Summary: (one) => [
    fact("Why it stopped", one.stopReason),
    fact("Builder", one.summary),
    ...one.steps.filter((step) => step.detail && step.detail !== one.summary && step.detail !== one.stopReason && (step.bad || ["Builder", "Checker"].includes(step.who)))
      .map((step) => fact(step.who, step.detail)),
    !one.steps.some((step) => step.who === "Checker" && step.detail) && fact("Checker", one.remarks),
  ],
  Request: (one) => one.text?.trim() && make("p", { class: "words" }, one.text),
  History: (one, status) => [
    nowBox(one, status),
    one.steps.map((step) => make("div", { class: "step" }, dot(step.bad ? "red" : ""), make("div", {}, step.what.startsWith("Stopped:") ? "Stopped" : step.what, make("div", { class: "soft" }, dots(step.who, step.from, day(step.at), step.ms && minutes(step.ms)))))),
  ],
  Checks: (one) => [
    fact("GitHub", atGithub(one).replace(/^GitHub: /, "")),
    one.verdict && fact("Checker", one.verdict === "PASS" ? "It works" : "Sent it back"),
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
  if (!state.owner) return needsYou(one) && make("p", { class: "soft" }, LOOK_ONLY);
  const to = (what) => ({ act: "change", id: one.id, what });
  const open = ["queued", "working", "github"].includes(one.status);
  if (!open && !["idea", "stopped"].includes(one.status)) return false;
  return make("div", { class: "buttons" },
    one.status === "idea" && press("Yes, build it", to("yes"), "main"),
    one.status === "stopped" && press("Try again", to("again"), "main"),
    open && (one.paused ? press("Go on", to("resume"), "main") : press("Pause", to("pause"))),
    sure(one.status === "idea" ? "No" : "Drop it", "Yes, drop it", () => to("drop")));
}

function openRequest(one, again) {
  const project = projectOf(one.project);
  const status = ticketState(one, state);
  const panel = (name) => [SHOWS[name](one, status)].flat(3).filter((part) => part instanceof Node);
  const panels = Object.fromEntries(Object.keys(SHOWS).map((name) => [name, panel(name)]).filter(([, nodes]) => nodes.length));
  const selectedTab = again && Object.hasOwn(panels, tab) ? tab : Object.keys(panels)[0];
  const { worked, since, step, pausedAt } = workClock(one);
  const tldr = ticketTldr(one);
  const words = one.status === "queued" ? status.what : status.words;
  const head = make("div", { class: "ticket-head", "data-view": JSON.stringify([one.title, tldr, project.name, status.at, words, status.colour, state.owner, one.status, one.paused, worked, since, step, pausedAt, one.see]) },
    make("div", { class: "top" }, make("h2", { id: "title", tabIndex: -1, autofocus: true }, one.title), closeButton()),
    tldr && make("p", { class: "ticket-tldr" }, tldr),
    make("div", { class: "soft ticket-id" }, dots(one.id, project.name), label(words, status.colour),
      (status.at > 0 || worked > 0) && make("span", {}, "Total ", clock(since, worked, false, pausedAt)),
      step && make("span", {}, "This step ", clock(step, 0, false, pausedAt))),
    decisions(one),
    one.see && make("a", { class: "see-it", href: one.see, target: "_blank", rel: "noreferrer" }, "See it"),
    stage(status.at, one.status === "stopped"));
  if (!again || !dialog.open) {
    dialog.className = "ticket";
    dialog.replaceChildren(head, make("p", { class: "said bad", role: "alert" }), make("div", { class: "tabs", role: "group", "aria-label": "Ticket details" }), make("div", { class: "ticket-panel" }));
  } else if (dialog.querySelector(".ticket-head").dataset.view !== head.dataset.view) {
    const focusable = "#title, button";
    const focus = [...dialog.querySelector(".ticket-head").querySelectorAll(focusable)].indexOf(document.activeElement);
    dialog.querySelector(".ticket-head").replaceWith(head);
    if (focus !== -1) head.querySelectorAll(focusable)[focus]?.focus({ preventScroll: true });
  }
  const tabs = dialog.querySelector(".tabs");
  const body = dialog.querySelector(".ticket-panel");
  const scroll = again && selectedTab === tab ? body.scrollTop : 0;
  const choose = (name) => {
    const changed = tab !== name;
    tab = name;
    for (const button of tabs.children) {
      const selected = button.textContent === tab;
      if (selected && button.getAttribute("aria-pressed") !== "true" && dialog.open) button.scrollIntoView({ block: "nearest", inline: "nearest" });
      button.setAttribute("aria-pressed", String(selected));
    }
    const content = panels[name] ?? [];
    if (changed || body.childNodes.length !== content.length || content.some((node, i) => !node.isEqualNode(body.childNodes[i]))) body.replaceChildren(...content);
    if (changed) body.scrollTop = 0;
  };
  if (Object.keys(panels).join("|") !== [...tabs.children].map((button) => button.textContent).join("|")) {
    const focused = tabs.contains(document.activeElement);
    tabs.replaceChildren(...Object.keys(panels).map((name) => make("button", {}, name)));
    if (focused) [...tabs.children].find((button) => button.textContent === selectedTab)?.focus({ preventScroll: true });
  }
  for (const button of tabs.children) button.onclick = () => choose(button.textContent);
  tabs.hidden = !tabs.children.length;
  choose(selectedTab);
  if (again) body.scrollTop = scroll;
  if (!dialog.open) dialog.showModal();
  else if (!again) head.querySelector("#title").focus();
}

const route = () => location.hash || "#/";
const ticketId = () => /^#\/request\/(.+)$/.exec(route())?.[1];

function draw(force = false) {
  if (!state) return;
  const request = ticketId();
  const page = request ? (main.dataset.page ?? "#/") : route();
  const cards = state.requests.map(({ now, tested, ...one }) => [one, now?.phase, tested?.state]);
  const text = JSON.stringify([state.owner, state.achentic, state.settings, state.queue, cards, state.projects, state.numbers, state.settingsDetails, state.joining, state.computers.map(({ seen, ...one }) => one), page, Math.floor(state.now / 60_000)]);
  if (force || page !== main.dataset.page || text !== shown) {
    const active = document.activeElement;
    const scroll = [scrollX, scrollY];
    const onProjects = page === "#/projects" || page.startsWith("#/projects/");
    const children = [onProjects ? projects(page, state, { make, press, label, releaseButton, releaseGroups, releaseItem, draw })
      : ({ "#/tickets": tickets, "#/releases": releases, "#/settings": () => settings(state, { make, press, sure, label, dots, day, money, draw }) }[page] ?? home)()].flat(3).filter(Boolean);
    const filter = page === main.dataset.page && main.querySelector(".filter");
    if (filter && page === "#/tickets") {
      const [heading, nextFilter, results] = children;
      const projects = filter.querySelector(".pills");
      const nextProjects = nextFilter.querySelector(".pills");
      if (projects && nextProjects) projects.replaceWith(nextProjects);
      else if (projects) projects.remove();
      else if (nextProjects) filter.append(nextProjects);
      main.firstElementChild.replaceWith(heading);
      filter.nextElementSibling.replaceWith(results);
    } else {
      main.replaceChildren(...children);
    }
    shown = text;
    main.dataset.page = page;
    const held = active.id && document.getElementById(active.id);
    if (held && held !== active) held.focus({ preventScroll: true });
    const waits = waiting().length;
    const isNew = state.projects.some((project) => project.url && Object.values(releaseGroups(project)).some((items) => items.length));
    for (const [index, [name, link]] of PAGES.entries()) {
      const anchor = nav.children[index] ?? nav.appendChild(make("a", { href: link }));
      if (link === page || (onProjects && link === "#/projects")) anchor.setAttribute("aria-current", "page");
      else anchor.removeAttribute("aria-current");
      const next = make("a", {}, name, name === "Releases" && isNew && dot("green"), name === "Home" && waits > 0 && make("small", { class: "count" }, waits));
      if (anchor.innerHTML !== next.innerHTML) anchor.replaceChildren(...next.childNodes);
    }
    if (scrollX !== scroll[0] || scrollY !== scroll[1]) scrollTo(...scroll);
  }
  if (request && state.ticket?.id === request) {
    const again = opened === request && dialog.open;
    opened = request;
    openRequest({ ...state.requests.find((one) => one.id === request), ...state.ticket }, again);
  } else if (opened && request !== opened) {
    opened = undefined;
    dialog.close();
  }
}

function showConnection(where, words, colour) {
  if (where.dataset.message === words) return;
  where.dataset.message = words;
  where.hidden = !words;
  where.replaceChildren(...[words && label(words, colour), signIn && make("button", { onclick: () => location.reload() }, "Sign in again")].filter(Boolean));
}

function tick() {
  const late = performance.now() - (heardAt ?? startedAt) >= QUIET_MS;
  const since = day(performance.timeOrigin + (heardAt ?? startedAt));
  const words = signIn ? "Your sign-in has run out." : late ? `No update since ${since}. Trying again…` : heardAt === undefined ? "Connecting…" : "Live";
  const colour = signIn || late ? "amber" : heardAt === undefined ? "" : "green";
  showConnection(connection, words, colour);
  if (dialog.open) {
    let status = dialog.querySelector(".connection");
    if (!status) {
      status = make("div", { class: "connection", role: "status", hidden: true });
      dialog.firstElementChild.after(status);
    }
    showConnection(status, signIn || late ? words : "", colour);
  }
  for (const part of document.querySelectorAll("[data-worked]")) {
    const text = elapsed(Number(part.dataset.since), Number(part.dataset.worked), part.dataset.relative === "true");
    if (part.textContent !== text) part.textContent = text;
  }
  if (!signIn && state?.pageVersion && pageVersion !== state.pageVersion
      && !document.activeElement?.matches("input, textarea, select, [contenteditable]:not([contenteditable=false])")) location.reload();
}

async function refresh(force) {
  const path = route();
  const requested = ticketId();
  const id = ++refreshId;
  const query = new URLSearchParams();
  if (requested) query.set("ticket", requested);
  const page = requested ? main.dataset.page : path;
  if (page === "#/settings") query.set("settings", "");
  const project = /^#\/projects\/([^/]+)$/.exec(page)?.[1];
  if (project) {
    try { query.set("numbers", decodeURIComponent(project)); } catch {}
  }
  let answer;
  try {
    answer = await ask("/state?" + query);
  } catch (error) {
    if (id < answeredId || path !== route()) return;
    if (error.cause === "sign-in") {
      answeredId = id;
      signIn = true;
    }
    return tick();
  }
  if (id < answeredId || path !== route()) return;
  answeredId = id;
  heardAt = performance.now();
  signIn = false;
  state = answer;
  say(requested && !state.ticket ? "There is no ticket " + requested : undefined);
  draw(force);
  tick();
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
addEventListener("hashchange", () => {
  for (const timeout of confirmations.values()) clearTimeout(timeout);
  confirmations.clear();
  draw(true);
  refresh();
});
setInterval(refresh, EVERY_MS);
setInterval(tick, 1000);
document.addEventListener("visibilitychange", () => document.hidden || refresh());
tick();
refresh();
