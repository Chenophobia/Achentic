import { appCharts, appHealth } from "./charts.mjs";
import { usageNotes } from "./tickets.mjs";

const ROOT = "#/projects";
const VIEWS = [["Overview", ""], ["Features", "/features"], ["Hive", "/hive"]];
const PERIODS = ["7 days", "Month", "All time"];
const COLOUR = { Live: "green", "Ready for release": "amber", Building: "blue", Planned: "" };
function compact(count) {
  if (!Number.isFinite(count)) return "Not recorded";
  for (const [scale, unit] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]]) {
    if (count >= (scale === 1e3 ? scale : scale - scale / 20_000)) return `${(count / scale).toFixed(1)}${unit}`;
  }
  return String(count);
}
let period = 0;
let selection;
let wasFinding = false;
let foundAtSize;

export function projects(page, state, { make, label, press, clock, day, releaseButton, releaseGroups, releaseItem, draw, samePage }) {
  const projectPath = (id) => ROOT + "/" + encodeURIComponent(id);
  const project = state.projects.find((item) => VIEWS.some(([, path]) => page === projectPath(item.id) + path));
  const values = (one) => {
    const span = one.spans[period];
    const pending = Object.values(releaseGroups(one)).reduce((count, items) => count + items.length, 0);
    return { pending, tokens: compact(span.tokens), added: span.added, notes: usageNotes(span) };
  };
  const times = () => make("div", {}, make("div", { class: "pills project-period", role: "group", "aria-label": "Time period" },
    PERIODS.map((name, index) => make("button", {
      id: `project-period-${index}`, "aria-pressed": String(period === index),
      onclick: () => { period = index; draw(true); },
    }, name))), make("p", { class: "soft" }, "Everything the AIs read and write, also what they read again."));
  const facts = (pairs) => make("dl", { class: "project-facts" }, pairs.map(([key, value]) =>
    make("div", {}, make("dt", {}, key), make("dd", { class: "soft" }, String(value)))));
  const forProject = (one) => state.requests.filter((ticket) => ticket.project === one.id && !ticket.job);
  const building = (ticket) => ticket.status === "working" || ticket.status === "github";

  if (!project) {
    return [make("div", { class: "project-tools" }, make("h1", {}, "Projects"), times()),
      state.projects.length ? make("div", { class: "columns project-cards" }, state.projects.map((one) => {
        const { pending, tokens, added, notes } = values(one);
        const count = forProject(one).filter(building).length;
        return make("section", { class: "release project-card" },
          make("h2", {}, make("a", { id: `project-${one.id}`, href: projectPath(one.id) }, one.name)),
          make("p", { class: "soft" }, ["waiting", "working"].includes(one.finder?.state) ? "Finding its features" : `${count ? compact(count) : "Nothing"} being built`),
          facts([...(one.releasable ? [["Live version", one.live ?? "None recorded"], ["New since then", compact(pending)]] : []),
            ["Features", compact(one.features.length)], ["Features added", compact(added ?? 0)], ["Tokens", tokens]]),
          notes.map((note) => make("p", { class: "soft" }, note)));
      })) : make("p", { class: "soft" }, "No projects yet.")];
  }

  const path = projectPath(project.id);
  const status = (item) => label(item.state, COLOUR[item.state]);
  const points = (item) => item.points.length ? make("ul", { class: "feature-points soft" }, item.points.map((point) => make("li", {}, point))) : undefined;
  const links = (item) => make("div", { class: "feature-tickets soft" }, item.tickets.length ?
    ["Tickets", make("ul", { "aria-label": "Tickets" }, item.tickets.map((id) =>
      make("li", {}, make("a", { id: `feature-${project.features.indexOf(item)}-${id}`, href: "#/request/" + id }, id))))] : "No linked tickets");
  const finder = project.finder;
  if (!samePage || finder?.state !== "done" || foundAtSize !== project.features.length) foundAtSize = undefined;
  if (samePage && wasFinding && finder?.state === "done") foundAtSize = project.features.length;
  wasFinding = page !== path && ["waiting", "working"].includes(finder?.state);
  const scan = (words) => state.owner && press(words, { act: "features", project: project.id }, "main");
  function find() {
    if (!finder) return;
    if (finder.canFind) return make("div", { class: "feature-finder" }, scan("Find the features"));
    const box = (title, colour, detail, action, time) => make("section", { class: `ticket-now feature-finder ${colour}` },
      make("div", { role: "status" }, label(title, colour), time && " ", time, detail && make("p", { class: "soft" }, detail)), action);
    if (finder.state === "working") return box(`${finder.ai} reads the code on the ${finder.computer}`, "blue",
      [make("span", { class: "finder-phase" }, finder.reading ? "Reading it and writing the list" : "Getting the code"),
        "This usually takes about a minute. You can leave this page."], undefined, clock(finder.since));
    if (finder.state === "waiting") return box(finder.status, "amber",
      `${finder.until ? `It goes on ${day(finder.until)}. ` : ""}It starts by itself.`);
    if (finder.state === "done") return foundAtSize === project.features.length
      ? box(`Found ${finder.count} ${finder.count === 1 ? "feature" : "features"}`, "green") : undefined;
    if (["empty", "failed"].includes(finder.state)) return box(finder.status, "amber", undefined, scan("Try again"));
    return make("p", { class: "soft feature-finder" }, finder.status);
  }
  const features = () => make("div", { class: "columns project-cards feature-list" }, project.features.map((item) =>
    make("section", { class: "release" }, make("div", { class: "top" }, make("h2", {}, item.name), status(item)), points(item))));
  const hive = () => {
    const item = selection?.project === project.id && project.features.find((one) => one.name === selection.name);
    const connected = item && project.features.filter((one) => one !== item && (
      item.connections.some((name) => name.toLowerCase() === one.name.toLowerCase())
      || one.connections.some((name) => name.toLowerCase() === item.name.toLowerCase())
    ));
    return [make("ul", { class: "hive", "aria-label": "Features in the hive" }, project.features.map((one, index) => make("li", {},
      make("button", {
        id: `hive-cell-${index}`, class: `hive-cell ${COLOUR[one.state]}`,
        "aria-pressed": String(item === one), "aria-controls": "hive-detail",
        onclick: () => {
          selection = { project: project.id, name: one.name };
          draw(true);
          document.getElementById("hive-detail-title").focus();
        },
      }, make("strong", {}, one.name), status(one))))),
    make("section", { id: "hive-detail", class: "hive-detail", hidden: !item, "aria-labelledby": "hive-detail-title" },
      item && [make("h2", { id: "hive-detail-title", tabIndex: -1 }, item.name), status(item), points(item),
        make("h3", {}, "Connected to"),
        connected.length ? make("ul", { class: "feature-points" }, connected.map((one) => make("li", {}, one.name))) : make("p", { class: "soft" }, "No connections recorded."),
        links(item), make("button", { class: "plain hive-back", onclick: () => document.getElementById(`hive-cell-${project.features.indexOf(item)}`).focus() }, "Back to hive")])];
  };
  const overview = () => {
    const tickets = forProject(project);
    const { pending, tokens, added, notes } = values(project);
    const groups = releaseGroups(project);
    const section = (name, empty, items) => make("section", {},
      make("h2", {}, name), items.length ? make("ul", { class: "release-items" }, items.map((item) => releaseItem(item, true)))
        : make("p", { class: "soft" }, empty));
    const numbers = state.numbers?.project === project.id ? state.numbers : undefined;
    return [make("div", { class: "project-tools" }, appHealth(numbers, state.now, make), times()),
      numbers?.history && appCharts(numbers.history.days, state.now, period, make),
      make("div", { class: "columns" },
        make("section", {}, make("div", { class: "top" }, make("h2", {}, "Now"), releaseButton(project, groups, pending)),
          project.releasable && label(project.live ? `Version ${project.live} is live` : "No live version recorded", project.live ? "green" : ""),
          project.busy && make("p", { class: "soft" }, project.busy),
          project.notice && make("p", { class: "bad" }, project.notice),
          facts([...(project.releasable ? [["New since live", compact(pending)]] : []), ["Features added", compact(added ?? 0)], ["Tokens", tokens]]),
          notes.map((note) => make("p", { class: "soft" }, note))),
        section("Being built", "Nothing is being built.", tickets.filter(building)),
        section("Waiting", "Nothing is waiting.", [...groups.new, ...groups.improved, ...groups.fixed, ...groups.also, ...groups.held,
          ...tickets.filter((item) => ["queued", "idea", "stopped"].includes(item.status))]))];
  };
  return [
    make("a", { class: "project-back soft", href: ROOT }, "‹ Projects"),
    make("h1", {}, project.name),
    make("div", { class: "tabs project-tabs", role: "group", "aria-label": "Project views" }, VIEWS.map(([name, view]) =>
      make("a", { id: `project-view-${name}`, href: path + view, ...(page === path + view && { "aria-current": "page" }) }, name))),
    page === path ? overview() : [
      find(),
      project.features.length ? (page.endsWith("/hive") ? hive() : features())
        : !finder?.state && !finder?.status && make("p", { class: "soft" }, "No features found yet."),
    ],
  ];
}
