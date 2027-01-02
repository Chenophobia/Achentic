import { withoutComputerPaths } from "./paths.mjs";
import { leaveHive, projects } from "./projects.mjs";
import { isReleaseKind, RELEASE_KINDS, versionDetails } from "./releases.mjs";
import { holdWords, settings, shortOnRoom } from "./settings.mjs";
import { board, finishedTickets, minutes, needsYou, openTicket, ticketState, ticketSummary, ticketTitle, workClock } from "./tickets.mjs";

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
let search = "";
let onlyProject = "";

function makeTechnical(tag, props = {}, ...children) {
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

function make(tag, props = {}, ...children) {
  const { title, href, ...rest } = props;
  const link = href?.startsWith("#") ? href : withoutComputerPaths(href);
  return makeTechnical(tag, { ...rest, ...(title && { title: withoutComputerPaths(title) }), ...(link && { href: link }) },
    children.flat().map(withoutComputerPaths));
}

const dot = (colour) => make("span", { class: `dot ${colour}` });
const label = (text, colour) => make("span", { class: `state ${colour}` }, dot(colour), text);
const dots = (...parts) => parts.filter(Boolean).join(" · ");
const hour = (at) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = (at) => new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const projectOf = (id) => state.projects.find((one) => one.id === id) ?? { id, name: id };

async function ask(path, input, background = false) {
  const response = await fetch(path, {
    redirect: "manual", cache: "no-store",
    ...(input ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) }
      : { signal: AbortSignal.timeout(4000), ...(background && { headers: { "x-achentic-refresh": "1" } }) }),
  });
  if (response.type === "opaqueredirect" || response.status === 401 || (!input && response.status === 403)) {
    throw new Error("Your sign-in has run out.", { cause: "sign-in" });
  }
  const said = await response.json().catch(() => undefined);
  if (!response.ok || !said) throw new Error(said?.error ?? "Mission control gave no answer.");
  return said;
}

function say(text) {
  trouble.textContent = withoutComputerPaths(text) ?? "";
  trouble.hidden = !trouble.textContent;
}

async function act(input, button, onAnswer) {
  const focused = document.activeElement === button && button.id;
  if (button) button.disabled = true;
  try {
    const { answer } = await ask("/do", input);
    say();
    onAnswer?.(answer);
    await refresh(true, true);
    return answer ?? {};
  } catch (error) {
    const message = dialog.open && dialog.querySelector(".said");
    const words = input.act === "change" ? "The ticket could not be updated. Please try again." : error.message;
    if (message) message.textContent = withoutComputerPaths(words);
    else say(words);
    return undefined;
  } finally {
    if (button) button.disabled = false;
    if (focused && document.activeElement === document.body) document.getElementById(focused)?.focus();
  }
}

const press = (text, input, kind = "") => state.owner && make("button", { class: kind, onclick: (event) => act(typeof input === "function" ? input() : input, event.currentTarget) }, text);

function sure(text, question, input, onAnswer) {
  if (!state.owner) return false;
  const key = onAnswer ? undefined : JSON.stringify([input(), question]);
  const armed = confirmations.has(key);
  const button = make("button", { class: armed ? "sure" : "", ...(key && { "data-confirm": key }) }, armed ? question : text);
  let timer;
  const reset = () => {
    clearTimeout(key ? confirmations.get(key) : timer);
    if (key) confirmations.delete(key);
    for (const control of key ? document.querySelectorAll("button[data-confirm].sure") : [button]) {
      if (key && control.dataset.confirm !== key) continue;
      control.classList.remove("sure");
      control.textContent = text;
    }
  };
  button.addEventListener("click", () => {
    if (button.classList.contains("sure")) {
      reset();
      return act(input(), button, onAnswer);
    }
    timer = setTimeout(reset, 5000);
    if (key) confirmations.set(key, timer);
    button.classList.add("sure");
    button.textContent = question;
  });
  return button;
}

function elapsed(since, worked, relative) {
  const now = state.now + performance.now() - heardAt;
  const ms = worked + (since ? Math.max(0, now - since) : 0);
  if (relative) return minutes(ms) + " of work";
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

const opens = (one) => () => (location.hash = `#/request/${one.id}`);

function card(one, { at, colour, what, detail, waitSince }, side) {
  const { worked, since, pausedAt } = workClock(one);
  const moving = colour === "blue" || colour === "violet";
  return make("div", { class: `row ${colour}${moving ? " moving" : ""}${one.version ? " released" : ""}` },
    make("button", { class: "open", onclick: opens(one) }, make("span", { class: "number" }, one.id), make("span", { class: "name" }, ticketTitle(one)),
      make("span", { class: "doing" }, dot(colour), what, at > 0 && (waitSince ? clock(waitSince) : clock(since, worked, false, pausedAt))),
      detail && make("span", { class: "soft ticket-short" }, detail)), side);
}

const column = (title, colour, rows, empty) => make("section", { class: colour ?? "" }, make("h2", {}, colour !== undefined && dot(colour), title, rows.length > 0 && make("small", {}, rows.length)), rows.length > 0 ? rows : make("p", { class: "soft empty" }, empty));

function waiting() {
  const line = (name, why, button) => make("li", {}, make("span", {}, make("span", { class: "name" }, name), make("span", { class: "soft" }, why)), button);
  const asks = state.requests.filter(needsYou);
  return [
    ...state.computers.filter(shortOnRoom).map((one) => line(one.name, dots(shortOnRoom(one), holdWords(one, state.now, day)))),
    ...state.joining.map((one) => line(`${one.name} wants to help build`, `Code ${one.code}`, press("Allow", { act: "allow computer", id: one.id, code: one.code }, "main"))),
    ...asks.map((one) => line(ticketTitle(one), dots(one.id, one.status === "stopped" ? "Stuck" : one.by === "error" ? "Found in the live app" : "Idea"), make("button", { onclick: opens(one) }, state.owner ? "Decide" : "Open"))),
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
  return [banner(), paused, byProject(), make("div", { class: "columns board" }, column("Queue", "", queue, "Nothing waits."), column("Building", "blue", cards(groups.Building), "Nothing is being built."), column("Checking", "violet", cards(groups.Checking), "Nothing is being checked."), column("Merged", "green", cards(groups.Merged.filter((one) => one.releasable && !one.version)), "Everything is live."))];
}

function dayName(at, format = { weekday: "long" }, locale) {
  const date = new Date(at);
  const days = Math.round((new Date(state.now).setHours(0, 0, 0, 0) - date.setHours(0, 0, 0, 0)) / 86_400_000);
  return ["Today", "Yesterday"][days] ?? date.toLocaleDateString(locale, { day: "numeric", month: "long", ...format });
}

function tickets() {
  const find = make("input", { type: "search", id: "search", placeholder: "Search", "aria-label": "Search", value: search, oninput: (event) => { search = event.target.value; draw(true); } });
  return finishedTickets(state, { make, label, dayName, projectOf, byProject, onlyProject, search, find });
}

const GROUPS = [...RELEASE_KINDS, ["also", "Also in it", ""], ["held", "Taken back", ""]];
const LEVELS = [["new", "Normal"], ["fix", "Small fix"], ["big", "Big one"]];
function releaseDate(at, month = "long") {
  const date = new Date(at);
  const now = new Date(state.now);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1);
  const recent = date.getFullYear() === now.getFullYear()
    || (date.getFullYear() === lastMonth.getFullYear() && date.getMonth() === lastMonth.getMonth());
  return dayName(at, { month, ...(!recent && { year: "numeric" }) }, "en-GB");
}
const closeButton = () => make("button", { class: "close plain", "aria-label": "Close", onclick: () => dialog.close() }, "×");

function releaseGroups(project) {
  const groups = Object.fromEntries(GROUPS.map(([key]) => [key, key === "also" && project.releasable ? [...project.also] : []]));
  for (const one of state.requests) {
    if (!project.releasable || one.project !== project.id || one.status !== "merged" || one.version || one.job) continue;
    const kind = one.held ? "held" : isReleaseKind(one.kind) ? one.kind : "also";
    groups[kind].push(one);
  }
  return groups;
}

function releaseItem(item, linked = false) {
  const tldr = item.id ? ticketSummary(item) : item.builtTldr ?? item.tldr;
  const title = item.id ? ticketTitle(item) : item.title ?? item;
  const link = linked && item.id ? make("a", { href: "#/request/" + item.id }, title) : title;
  return make("li", {}, link, tldr && tldr !== title && make("p", { class: "soft ticket-short" }, tldr));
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
    title.textContent = withoutComputerPaths("Release " + project.name + " " + project.next[level] + "?");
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

const releaseButton = (project, groups, pending) => project.releasable && state.owner && !project.busy && pending &&
  make("button", { id: "release-" + project.id, class: "main", disabled: !project.next, onclick: (event) => confirmRelease(project, groups, event.currentTarget) }, "Release");

function pastVersions(project) {
  const history = project.releases.toReversed();
  if (!history.length) return false;
  const current = history.find((one) => one.status === "live");
  const previous = current && history.slice(history.indexOf(current) + 1).find((one) => one.status === "live");
  const stateLabel = (one) => one === current ? label("Live", "green") :
    one.status === "failed" ? label("Did not start", "red") :
    one.status === "starting" ? label("Starting", "blue") :
    one.status === "taken back" && label("Taken back", "");
  const goBack = (one, onAnswer) => one === previous && project.url && !project.busy &&
    sure("Go back", "Go back to " + one.version + "?", () => ({ act: "back", project: project.id, expected: one.version }), onAnswer);

  function show(title, trigger, ...content) {
    const heading = make("h2", { id: "title", tabIndex: -1 }, title);
    dialog.className = "ticket version-dialog";
    dialog.replaceChildren(make("div", { class: "top" }, heading, closeButton()), ...content.filter(Boolean));
    if (!dialog.open) {
      dialog.addEventListener("close", () => document.getElementById(trigger.id)?.focus(), { once: true });
      dialog.showModal();
    }
    heading.focus();
    dialog.scrollTop = 0;
  }

  function openVersion(one, trigger, fromList) {
    const listScroll = dialog.scrollTop;
    const { entries, empty } = versionDetails(one, state.requests.filter((ticket) => ticket.project === project.id));
    const back = goBack(one, () => dialog.close());
    show(project.name + " " + one.version, trigger,
      make("p", { class: "ticket-id soft" }, releaseDate(one.at), stateLabel(one)),
      fromList && make("button", { class: "plain version-back", "aria-label": "Back to all versions", onclick: () => {
        openList();
        document.getElementById(trigger.id)?.focus({ preventScroll: true });
        dialog.scrollTop = listScroll;
      } }, "‹ Back"),
      one.status === "failed" && make("p", { class: "release-note" }, "This version did not start. ",
        one.previousRestarted === true ? "The previous version restarted." :
          one.previousRestarted === false ? "The previous version did not restart either." :
            "There’s no confirmed restart of the previous version."),
      ...entries.map(([key, items]) => {
        const group = RELEASE_KINDS.find(([kind]) => kind === key);
        return make("section", { class: "release-group" },
          group && make("h3", {}, dot(group[2]), group[1]),
          make("ul", { class: "release-items" + (group ? "" : " ungrouped") }, items.map((item) => releaseItem({ title: item.title, tldr: item.summary }))));
      }),
      empty && make("p", { class: "release-note soft" }, empty),
      back && make("p", { class: "said bad", role: "alert" }),
      back && make("div", { class: "buttons" }, back));
  }

  const rows = (items, fromList = false) => make("ul", { class: "version-list" }, items.map((one) => make("li", {},
    make("button", { id: `version-${fromList ? "all-" : ""}${project.id}-${one.version}`, class: "version-row",
      onclick: (event) => openVersion(one, event.currentTarget, fromList) },
    make("span", { class: "version" }, one.version), make("span", { class: "soft version-date" }, releaseDate(one.at, "short")), stateLabel(one)),
    goBack(one, fromList ? () => dialog.close() : undefined))));
  const all = make("button", { id: "versions-" + project.id, class: "plain all-versions", onclick: () => openList() }, `All ${history.length} versions`);
  function openList() {
    show(project.name + " versions", all, rows(history, true), make("p", { class: "said bad", role: "alert" }));
  }
  return make("div", { class: "versions" }, make("h3", {}, "Versions"), rows(history.slice(0, 5)), history.length > 5 && all);
}

function releases() {
  return [make("h1", {}, "Releases"), make("div", { class: "columns releases" }, state.projects.filter((project) => project.releasable).map((project) => {
    const groups = releaseGroups(project);
    const pending = Object.values(groups).some((items) => items.length);
    const removed = [...groups.removed, ...Object.values(groups).flat().filter((one) => one.removed && one.kind !== "removed")
      .map((one) => ({ ...one, tldr: one.removed, builtTldr: one.removed }))];
    return make("section", { class: "release" },
      make("div", { class: "top" }, make("div", {}, make("h2", {}, project.name),
        project.live ? label(project.live + " is live", "green") : make("p", { class: "soft" }, project.url ? "No version recorded" : "No live app set up")),
        releaseButton(project, groups, pending)),
      (project.waitingForStep || project.busy) && make("p", { class: "release-note" }, label(project.waitingForStep ? `Waits for ${project.waitingForStep} to finish its step` : project.busy, "blue")),
      project.notice && make("p", { class: "release-note bad words" }, project.notice),
      project.copy && (project.copy.up ? make("a", { class: "release-note soft", href: project.copy.url, target: "_blank", rel: "noreferrer" }, "Open the test copy") : make("p", { class: "release-note soft" }, "The test copy is not running")),
      pending ? GROUPS.map(([key, title, colour]) => {
        const items = key === "removed" ? removed : groups[key];
        return items.length > 0 && make("div", { class: "release-group" },
          make("h3", {}, dot(colour), title), make("ul", { class: "release-items" }, items.map((item) => releaseItem(item, true))));
      })
        : project.live && make("p", { class: "release-note soft" }, "Everything is live."),
      pastVersions(project),
    );
  }))];
}

let undoTimer;

function dropped(id) {
  if (ticketId() === id) dialog.close();
  clearTimeout(undoTimer);
  document.querySelector(".ticket-toast")?.remove();
  const toast = make("div", { class: "ticket-toast" }, make("span", { role: "status" }, "Dropped. You find it under Tickets."),
    make("button", { onclick: async (event) => {
      const answer = await act({ act: "change", id, what: "bring" }, event.currentTarget);
      if (answer && toast.isConnected) {
        clearTimeout(undoTimer);
        toast.replaceChildren(make("span", { role: "status" }, "Back in the queue."));
        undoTimer = setTimeout(() => toast.remove(), 3000);
      }
    } }, "Undo"));
  document.body.append(toast);
  undoTimer = setTimeout(() => toast.remove(), 6000);
}

const route = () => location.hash || "#/";
const ticketId = () => /^#\/request\/(.+)$/.exec(route())?.[1];
const pageWord = (path) => path === "#/" ? "home"
  : path.startsWith("#/projects/") ? "projects"
  : PAGES.some(([, link]) => link === path) ? path.slice(2) : "other";
const firstPage = pageWord(route());

function pageNumber(page, kind, seconds) {
  fetch("/page-number", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ page, kind, seconds }), keepalive: true, redirect: "error",
  }).catch(() => {});
}

for (const event of ["error", "unhandledrejection"]) {
  addEventListener(event, () => pageNumber(pageWord(route()), "error", 0));
}

function draw(force = false) {
  if (!state) return;
  const request = ticketId();
  const page = request ? (main.dataset.page ?? "#/") : route();
  const cards = state.requests.map(({ now, tested, ...one }) => [one, now?.phase, tested?.state]);
  const text = JSON.stringify([state.owner, state.achentic, state.settings, state.queue, cards, state.projects, state.numbers, state.joining, state.computers.map(({ seen, ...one }) => one), page, Math.floor(state.now / 60_000)]);
  if (force || page !== main.dataset.page || text !== shown) {
    const active = document.activeElement;
    const scroll = [scrollX, scrollY];
    const onProjects = page === "#/projects" || page.startsWith("#/projects/");
    const children = [onProjects ? projects(page, state, {
      make, press, label, clock, day, releaseButton, releaseGroups, releaseItem, draw, dialog, closeButton, samePage: page === main.dataset.page,
    })
      : ({ "#/tickets": tickets, "#/releases": releases, "#/settings": () => settings(state, { make, act, dialog, day }) }[page] ?? home)()].flat(3).filter(Boolean);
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
      const hive = children.at(-1);
      if (!hive?.matches(".hive")) leaveHive();
      if (hive?.parentNode === main && hive.matches(".hive")) {
        const before = children.slice(0, -1);
        for (const [i, child] of before.entries()) {
          const previous = main.children[i];
          if (previous === hive) hive.before(child);
          else if (!previous.isEqualNode(child)) previous.replaceWith(child);
        }
        while (main.children[before.length] !== hive) main.children[before.length].remove();
      } else {
        main.replaceChildren(...children);
      }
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
    openTicket({ ...state.requests.find((one) => one.id === request), ...state.ticket }, state, dialog, again,
      { make, makeTechnical, dot, dots, label, clock, closeButton, projectOf, act, dropped, hour, day, dayName });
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

async function refresh(force = false, background = false) {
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
    answer = await ask("/state?" + query, undefined, background);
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
  const first = !state;
  state = answer;
  say(requested && !state.ticket ? "There is no ticket " + requested : undefined);
  draw(force);
  if (first) requestAnimationFrame(() => requestAnimationFrame(() => pageNumber(firstPage, "page", performance.now() / 1000)));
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
setInterval(() => refresh(false, true), EVERY_MS);
setInterval(tick, 1000);
document.addEventListener("visibilitychange", () => document.hidden || refresh(false, true));
tick();
refresh();
