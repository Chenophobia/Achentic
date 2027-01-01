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
let newKey;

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
const label = (text, colour) => make("span", { class: "state" }, dot(colour), text);
const dots = (...parts) => parts.filter(Boolean).join(" · ");
const minutes = (ms) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : `${Math.floor(ms / 3_600_000)} h ${Math.round((ms % 3_600_000) / 60_000)} min`);
const day = (at) => new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const money = (cost) => (cost ? `$${cost.toFixed(2)}` : "");
const projectOf = (id) => state.projects.find((one) => one.id === id) ?? { id, name: id };

function look(one) {
  if (one.paused && ["queued", "working", "github"].includes(one.status)) return ["Paused", "amber"];
  if (one.status === "working") return one.note === "Checking" ? ["Checking", "violet"] : [["Merging", "Quick checks"].includes(one.note) ? one.note : "Building", "blue"];
  if (one.status === "github") return ["Testing at GitHub", "violet"];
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

function row(one, side, extra) {
  const time = one.status === "working" && one.since && minutes(state.now - one.since);
  return make("div", { class: "row" }, make("button", { class: "open", onclick: () => (location.hash = `#/request/${one.id}`) }, make("span", { class: "name" }, one.title), make("span", { class: "soft" }, dots(one.job ? "Before a release" : one.id, projectOf(one.project).name, time, extra))), side);
}

const column = (title, rows, empty) => make("section", {}, make("h2", {}, title, make("small", {}, rows.length || "")), rows.length > 0 ? rows : make("p", { class: "soft" }, empty));

function home() {
  const list = state.requests;
  const needs = list.filter((one) => ["idea", "stopped"].includes(one.status) && !one.job).map((one) => row(one, state.owner && make("button", { onclick: () => (location.hash = `#/request/${one.id}`) }, "Decide"), one.status === "stopped" ? "Stuck" : one.by === "error" ? "Found in the live app" : "Claude's idea"));
  for (const one of state.computers.filter((computer) => computer.hold?.until > state.now)) needs.push(make("div", { class: "row" }, make("div", {}, make("span", { class: "name" }, `${one.name} waits`), make("span", { class: "soft" }, one.hold.why))));
  const now = list.filter((one) => ["working", "github"].includes(one.status)).map((one) => row(one, label(...look(one))));
  const queue = state.queue.map((id) => list.find((one) => one.id === id)).map((one, place) => row(one, one.paused ? label("Paused", "amber") : place > 0 && press("Move up", { act: "change", id: one.id, what: "up" }, "plain"), one.after?.length > 0 && `After ${one.after.join(", ")}`));
  const paused = state.settings.paused && make("p", { class: "buttons" }, label("Everything is paused", "amber"), press("Go on", { act: "set", paused: false }, "main"));
  return [paused, make("div", { class: "columns" }, column("Needs you", needs, "Nothing. Everything runs by itself."), column("Building now", now, "Nothing is being built."), column("Queue", queue, "Nothing waits."))];
}

function tickets() {
  const list = state.requests.filter((one) => ["merged", "dropped"].includes(one.status) && !one.job && (!onlyProject || one.project === onlyProject) && `${one.id} ${one.title}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => (b.mergedAt ?? b.created) - (a.mergedAt ?? a.created));
  const choose = make("select", { "aria-label": "Project", onchange: (event) => { onlyProject = event.target.value; draw(true); } }, make("option", { value: "" }, "All projects"), state.projects.map((one) => make("option", { value: one.id, selected: one.id === onlyProject }, one.name)));
  const find = make("input", { type: "search", id: "search", placeholder: "Search", "aria-label": "Search", value: search, oninput: (event) => { search = event.target.value; draw(true); } });
  return [make("h1", {}, "Tickets"), make("div", { class: "filter" }, choose, find), list.length > 0 ? list.slice(0, 200).map((one) => row(one, label(...look(one)), one.mergedAt && day(one.mergedAt))) : make("p", { class: "soft" }, "No finished ticket.")];
}

function releases() {
  return [make("h1", {}, "Releases"), make("div", { class: "columns" }, state.projects.map((project) => {
    const waiting = state.requests.filter((one) => one.project === project.id && one.status === "merged" && !one.version && !one.job);
    const held = waiting.filter((one) => one.held);
    const fresh = waiting.filter((one) => !one.held);
    const live = project.releases.filter((one) => one.status === "live");
    const choice = make("select", { "aria-label": "Size" }, make("option", { value: "new" }, "Normal"), make("option", { value: "fix" }, "Small fix"), make("option", { value: "big" }, "Big one"));
    return make("section", {},
      make("h2", {}, project.name),
      make("p", { class: "soft" }, project.url ? dots(project.live ? `${project.live} is live` : "Live", fresh.length > 0 ? `${fresh.length} new` : "nothing new") : "No live app is set up here."),
      project.copy && make("p", { class: "soft" }, project.copy.up ? make("a", { href: project.copy.url, target: "_blank", rel: "noreferrer" }, "Open the test copy") : "The test copy is not running", project.copy.note ? `: ${project.copy.note.split("\n")[0]}` : ""),
      project.busy && make("p", {}, label(project.busy, "blue")),
      project.notice && make("p", { class: "bad words" }, project.notice),
      fresh.length > 0 && [make("h3", {}, "New since then"), ...fresh.map((one) => row(one, make("span")))],
      held.length > 0 && [make("h3", {}, "Taken back"), ...held.map((one) => row(one, make("span")))],
      project.url && !project.busy && state.owner && make("div", { class: "buttons" }, fresh.length > 0 && choice, fresh.length > 0 && press("Release", () => ({ act: "release", project: project.id, level: choice.value }), "main"), held.length > 0 && sure("Release with what was taken back", "Yes, everything", () => ({ act: "release", project: project.id, level: choice.value, withHeld: true })), live.length > 1 && sure("Go back", `Go back to ${live.at(-2).version}?`, () => ({ act: "back", project: project.id }))),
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
  const name = make("input", { placeholder: "Name, such as Windows PC", "aria-label": "Name of the computer", id: "computer" });
  const add = async (event) => {
    newKey = (await act({ act: "add computer", name: name.value }, event.currentTarget)) ?? newKey;
    draw(true);
  };
  return [make("h1", {}, "Settings"), make("div", { class: "columns" },
    make("section", {}, make("h2", {}, "Work"),
      make("div", { class: "row" }, make("div", {}, "Everything"), paused ? press("Go on", { act: "set", paused: false }, "main") : press("Pause", { act: "set", paused: true })),
      state.projects.map((project) => make("div", { class: "row" }, make("div", {}, project.name), pausedProjects.includes(project.id) ? press("Go on", { act: "set", project: project.id, pausedProject: false }, "main") : press("Pause", { act: "set", project: project.id, pausedProject: true }))),
      make("div", { class: "row" }, make("div", {}, "At the same time"), make("span", {}, press("−", { act: "set", most: most - 1 }, "plain"), ` ${most} `, press("+", { act: "set", most: most + 1 }, "plain")))),
    make("section", {}, make("h2", {}, "Computers"),
      state.computers.map((one) => make("div", { class: "row" }, make("div", {}, make("span", { class: "name" }, one.name), make("span", { class: "soft" }, dots(AIS[one.ai], one.disk !== undefined && `${one.disk} GB free`, one.slots && `up to ${one.slots} at once`, one.hold?.until > state.now && one.hold.why))), room(one), one.helper && sure("Remove", "Remove it?", () => ({ act: "remove computer", id: one.id })))),
      state.owner && [make("h3", {}, "Add a computer"), name, make("div", { class: "buttons" }, make("button", { onclick: add }, "Add"))],
      newKey && make("div", {}, make("p", { class: "soft" }, "Put these two lines into the file .achentic/env on that computer. The key is shown only now."), make("code", { class: "words" }, `ACHENTIC_HUB_URL=${location.protocol === "http:" ? location.origin : "http://<address of the Mac mini in Tailscale>:4410"}\nACHENTIC_HUB_KEY=${newKey.key}`))),
    make("section", {}, make("h2", {}, "Who may build"),
      state.projects.map((project) => make("div", { class: "row" }, make("div", {}, project.name), make("span", {}, Object.entries(AIS).map(([ai, words]) => press(words, () => ({ act: "set", project: project.id, ais: project.ais.includes(ai) ? project.ais.filter((one) => one !== ai) : [...project.ais, ai] }), project.ais.includes(ai) ? "main" : "plain")))))),
  )];
}

function stage(one) {
  const at = one.version ? 4 : one.status === "merged" ? 3 : one.status === "github" || one.note === "Checking" ? 2 : one.status === "working" || one.steps.length > 1 ? 1 : 0;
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
  if (!state.owner) return make("p", { class: "soft" }, "Sign in to decide.");
  const words = make("textarea", { placeholder: one.status === "stopped" ? "Say what to do differently (optional)" : "Add something", "aria-label": "Your words" });
  const to = (what) => () => ({ act: "change", id: one.id, what, note: words.value });
  const clear = (what, kind) => make("button", { class: kind, onclick: async (event) => { const input = to(what)(); words.value = ""; if (!(await act(input, event.currentTarget))) words.value = input.note; } }, { yes: "Yes, build it", again: "Try again", note: "Add" }[what]);
  const open = ["queued", "working", "github"].includes(one.status);
  if (!open && !["idea", "stopped"].includes(one.status)) return "";
  return [words, make("div", { class: "buttons" },
    one.status === "idea" && clear("yes", "main"),
    one.status === "stopped" && clear("again", "main"),
    one.status !== "stopped" && clear("note"),
    open && (one.paused ? press("Go on", to("resume")) : press("Pause", to("pause"))),
    open && one.lane !== "full" && !one.always && press("Full check", to("check")),
    one.status === "stopped" && state.computers.length > 1 && press("Another computer", to("over")),
    sure(one.status === "idea" ? "No" : "Drop it", "Yes, drop it", to("drop")))];
}

async function openRequest(id, again = false) {
  const one = await ask(`/request/${encodeURIComponent(id)}`);
  if (opened !== id) return;
  const typed = dialog.querySelector("textarea");
  if (again && (typed?.value || typed === document.activeElement || dialog.querySelector(".sure"))) return;
  const text = JSON.stringify(one);
  if (again && dialog.dataset.shown === text) return;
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
    make("div", { class: "top" }, make("div", {}, make("h2", { id: "title" }, one.title), make("p", { class: "soft" }, dots(one.id, project.name, one.machine), " \u00a0", label(words, colour)), one.pull && project.repo && make("a", { class: "soft", href: `https://github.com/${project.repo}/pull/${one.pull}`, target: "_blank", rel: "noreferrer" }, `Pull request ${one.pull}`)), make("button", { class: "plain", "aria-label": "Close", onclick: () => dialog.close() }, "✕")),
    stage(one), tabs, body, ...[decisions(one)].flat().filter(Boolean), make("p", { class: "said bad", role: "alert" }),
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
  const text = JSON.stringify([state.owner, state.settings, state.queue, state.requests, state.projects, state.computers.map(({ seen, ...one }) => one), page, newKey, Math.floor(state.now / 60_000)]);
  const busy = main.contains(document.activeElement) && ["INPUT", "SELECT"].includes(document.activeElement.tagName);
  if (force || (text !== shown && !busy && !main.querySelector(".sure"))) {
    const held = document.activeElement?.id;
    const typed = document.querySelector("#computer")?.value;
    shown = text;
    main.dataset.page = page;
    main.replaceChildren(...[({ "#/tickets": tickets, "#/releases": releases, "#/settings": settings }[page] ?? home)()].flat(3).filter(Boolean));
    if (typed && document.querySelector("#computer")) document.querySelector("#computer").value = typed;
    if (held && held !== "title") document.getElementById(held)?.focus();
    const isNew = state.requests.some((one) => one.status === "merged" && !one.version && !one.held && projectOf(one.project).url);
    document.querySelector("nav").replaceChildren(...PAGES.map(([name, link]) => make("a", { href: link, ...(link === page ? { "aria-current": "page" } : {}) }, name, name === "Releases" && isNew && dot("green"))));
  }
  const again = opened === request;
  opened = request;
  if (request) openRequest(request, again).catch((error) => say(error.message));
  else if (dialog.open) dialog.close();
}

async function refresh(force) {
  try {
    state = await ask("/state");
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
