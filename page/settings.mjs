import { minutes } from "./tickets.mjs";

export const AIS = { claude: "Claude", codex: "ChatGPT", grok: "Grok" };
export const shortOnRoom = (one) => one.on && one.shortage && `Not enough ${one.shortage}`;
export const holdWords = (one, now, day) => one.hold?.until > now && (one.hold.plan || one.hold.why?.includes("is used up")
  ? `The ${AIS[one.ai] ?? "AI"} plan is used up. It goes on ${day(one.hold.until)}.`
  : one.hold.why);

let period = 0;
const openRules = new Set();
const running = (count) => `${count} working now`;

export function settings(state, { make, press, sure, label, dots, day, money, draw }) {
  const { paused, pausedProjects, most } = state.settings;
  const active = state.requests.filter(({ status }) => status === "working");
  const byProject = Map.groupBy(active, (one) => one.project);
  const byComputer = Map.groupBy(active, (one) => one.machine);
  const section = (name, ...contents) => make("section", {}, make("h2", {}, name), ...contents);
  const row = (title, detail, ...contents) => make("div", { class: "row" }, make("div", {},
    make("span", { class: "name" }, title), detail && make("span", { class: "soft" }, detail)), ...contents);

  function count(name, key, value, range = {}) {
    const buttons = [[-1, "−", "Fewer", range.min ?? 0], [1, "+", "More", 50]].map(([adjust, text, action, bound]) => {
      const button = press(text, { act: "set", ...range.target, adjust }, "plain");
      if (button) {
        button.id = `${key}-${adjust < 0 ? "minus" : "plus"}`;
        button.ariaLabel = `${action} workers for ${name}`;
        button.disabled = value === bound;
      }
      return button;
    });
    return make("span", { class: "worker-count", role: "group", "aria-label": `Worker limit for ${name}` },
      buttons[0], make("span", {}, value), buttons[1]);
  }

  const work = section("Workers",
    row("Total", running(active.length), count("all projects", "total-workers", most, { min: 1 })),
    state.projects.map(({ id, name, workers }) => row(name,
      dots(running(byProject.get(id)?.length ?? 0), (paused || !workers || pausedProjects.includes(id)) && "Paused"),
      count(name, `${id}-workers`, workers, { target: { project: id } }),
      pausedProjects.includes(id) && press("Go on", { act: "set", project: id, pausedProject: false }, "main"))),
    (state.owner || paused) && make("div", { class: "buttons" }, paused
      ? press("Go on", { act: "set", paused: false }, "main") || label("Everything is paused", "amber")
      : press("Pause all", { act: "set", paused: true })));

  const computers = section("Computers", state.computers.length ? state.computers.map((one) => {
    const jobs = byComputer.get(one.id) ?? [];
    const room = shortOnRoom(one);
    const hold = holdWords(one, state.now, day);
    const status = !one.on ? one.seen ? `Off since ${day(one.seen)}` : "Never seen"
      : jobs.length ? running(jobs.length) : !one.slots ? "Paused" : room || hold ? "Waiting" : "Free";
    const behind = state.achentic && (one.installed?.commit !== state.achentic.commit || one.version !== state.achentic.version);
    const space = (value, units) => Number.isFinite(value) ? `${value} GB ${units} free` : `${units} space unknown`;
    return make("div", { class: "row" }, make("div", {},
      make("span", { class: "name" }, one.name),
      make("p", { class: "soft" }, dots(status, AIS[one.ai], one.version ? `Version ${one.version}` : "Version unknown", behind && "Behind")),
      make("p", { class: "soft" }, dots(space(one.memory, "memory"), space(one.disk, "disk"))),
      room && make("p", {}, label(room, "amber")), hold && make("p", { class: "soft" }, hold)),
    count(one.name, `${one.id}-computer`, one.slots, { target: { computer: one.id } }),
    jobs.length > 0 && make("ul", { class: "settings-jobs" }, jobs.map((job) => make("li", {},
      make("a", { href: "#/request/" + job.id }, `${job.id} ${job.title}`), make("span", { class: "soft" }, job.now?.phase)))),
    one.helper && sure("Remove", "Remove it?", () => ({ act: "remove computer", id: one.id })));
  }) : make("p", { class: "soft" }, "No computers yet."));

  const allowed = section("Who may build", state.projects.map((project) => row(project.name,
    !state.owner && (project.ais.map((ai) => AIS[ai]).join(", ") || "No AI may build"),
    state.owner && make("span", { class: "settings-ais" }, Object.entries(AIS).map(([ai, words]) => {
      const allowed = project.ais.includes(ai);
      const button = press(words, { act: "set", project: project.id, ais: allowed ? project.ais.filter((one) => one !== ai) : [...project.ais, ai] }, allowed ? "main" : "plain");
      if (button) button.setAttribute("aria-pressed", String(allowed));
      return button;
    })))));

  const details = state.settingsDetails;
  if (!details) return [make("h1", {}, "Settings"), make("div", { class: "columns" }, work, computers, allowed)];

  const figures = details.figures[period];
  const figuresRow = (name, { finished, typical, usage }) => row(name,
    dots(`${finished} finished`, typical !== undefined && `${minutes(typical)} from asked to merged`),
    make("ul", { class: "settings-jobs soft" }, Object.entries(usage).map(([ai, { cost, tokens }]) => make("li", {},
      `${AIS[ai] ?? "Unknown AI"} · ${dots(cost === 0 ? "$0.00" : money(cost), tokens !== undefined && `${tokens.toLocaleString()} tokens`)}`))));
  const time = section("Time and cost", make("div", { class: "pills", role: "group", "aria-label": "Time period" },
    details.figures.map(({ name }, index) => make("button", { id: `time-${index}`, "aria-pressed": String(period === index),
      onclick: () => { period = index; draw(true); } }, name))),
    figuresRow("Total", figures.total), state.projects.map(({ id, name }) => figuresRow(name, figures.projects[id])));

  const agents = section("Agents and rules",
    Object.entries(details.agents).map(([ai, { builder, checker, effort }]) => row(AIS[ai],
      make("span", { class: "settings-models" }, make("span", {}, dots("Builder", builder ?? "AI default model", effort.builder, `${effort.hard} for harder work`)),
        make("span", {}, dots("Checker", checker ?? "AI default model", effort.checker, `${effort.deep} for deeper checks`))))),
    [["builder", "What the builder is told"], ["checker", "What the checker is told"], ["rules", "Rules that always hold"]].map(([key, title]) =>
      make("details", { open: openRules.has(key), ontoggle: (event) => {
        if (event.currentTarget.open) openRules.add(key);
        else openRules.delete(key);
      } }, make("summary", { id: `rules-${key}` }, title), make("div", { class: "words soft" }, details.instructions[key]))));

  const recent = section("Recent", details.recent.length ? details.recent.map(({ id, project, title, what, who, at }) =>
    row(make("a", { href: "#/request/" + id }, `${id} ${title}`),
      make("span", { class: "settings-models" }, make("span", {}, dots(state.projects.find((one) => one.id === project)?.name ?? project, day(at))),
        make("span", {}, dots(who, what))))) : make("p", { class: "soft" }, "Nothing yet."));
  return [make("h1", {}, "Settings"), make("div", { class: "columns settings" }, work, computers, allowed, time, agents, recent)];
}
