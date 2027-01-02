import { appCharts, appHealth } from "./charts.mjs";

const ROOT = "#/projects";
const VIEWS = [["Overview", ""], ["Features", "/features"], ["Hive", "/hive"]];
const PERIODS = ["7 days", "Month", "All time"];
const COLOUR = { Live: "green", "Ready for release": "amber", Building: "blue", Planned: "" };
const number = new Intl.NumberFormat();
let period = 0;
let selection;

export function projects(page, state, { make, label, press, releaseButton, releaseGroups, releaseItem, draw }) {
  const projectPath = (id) => ROOT + "/" + encodeURIComponent(id);
  const project = state.projects.find((item) => VIEWS.some(([, path]) => page === projectPath(item.id) + path));
  const values = (one) => {
    const span = one.spans[period];
    const pending = Object.values(releaseGroups(one)).reduce((count, items) => count + items.length, 0);
    const cost = [span.cost && `$${span.cost.toFixed(2)}`, span.tokens && `${number.format(span.tokens)} tokens`].filter(Boolean).join(" + ");
    return { pending, cost: cost || "No usage recorded", added: span.added };
  };
  const times = () => make("div", { class: "pills project-period", role: "group", "aria-label": "Time period" },
    PERIODS.map((name, index) => make("button", {
      id: `project-period-${index}`, "aria-pressed": String(period === index),
      onclick: () => { period = index; draw(true); },
    }, name)));
  const facts = (pairs) => make("dl", { class: "project-facts" }, pairs.map(([key, value]) =>
    make("div", {}, make("dt", {}, key), make("dd", { class: "soft" }, String(value)))));
  const forProject = (one) => state.requests.filter((ticket) => ticket.project === one.id && !ticket.job);
  const building = (ticket) => ticket.status === "working" || ticket.status === "github";

  if (!project) {
    return [make("div", { class: "project-tools" }, make("h1", {}, "Projects"), times()),
      state.projects.length ? make("div", { class: "columns project-cards" }, state.projects.map((one) => {
        const { pending, cost, added } = values(one);
        const count = forProject(one).filter(building).length;
        return make("section", { class: "release project-card" },
          make("h2", {}, make("a", { id: `project-${one.id}`, href: projectPath(one.id) }, one.name)),
          make("p", { class: "soft" }, `${count || "Nothing"} being built`),
          facts([["Live version", one.live ?? "None recorded"], ["New since then", pending], ["Features", one.features.length], ["Features added", added], ["Cost", cost]]));
      })) : make("p", { class: "soft" }, "No projects yet.")];
  }

  const path = projectPath(project.id);
  const status = (item) => label(item.state, COLOUR[item.state]);
  const points = (item) => item.points.length ? make("ul", { class: "feature-points soft" }, item.points.map((point) => make("li", {}, point))) : undefined;
  const links = (item) => make("div", { class: "feature-tickets soft" }, item.tickets.length ?
    ["Tickets", make("ul", { "aria-label": "Tickets" }, item.tickets.map((id) =>
      make("li", {}, make("a", { id: `feature-${project.features.indexOf(item)}-${id}`, href: "#/request/" + id }, id))))] : "No linked tickets");
  const find = [
    project.finder?.status ? make("p", { role: "status" }, project.finder.status)
      : project.finder?.canFind && state.owner && press("Find the features", { act: "features", project: project.id }, "main"),
    project.finder?.problem && make("p", { class: "bad", role: "alert" }, project.finder.problem),
  ].filter(Boolean);
  const features = () => make("div", { class: "columns project-cards feature-list" }, project.features.map((item) =>
    make("section", { class: "release" }, make("div", { class: "top" }, make("h2", {}, item.name), status(item)), points(item), links(item))));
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
    const { pending, cost, added } = values(project);
    const groups = releaseGroups(project);
    const section = (name, empty, items) => make("section", {},
      make("h2", {}, name), items.length ? make("ul", { class: "release-items" }, items.map((item) => releaseItem(item, true)))
        : make("p", { class: "soft" }, empty));
    const numbers = state.numbers?.project === project.id ? state.numbers : undefined;
    return [make("div", { class: "project-tools" }, appHealth(numbers, state.now, make), times()),
      numbers?.history && appCharts(numbers.history.days, state.now, period, make),
      make("div", { class: "columns" },
        make("section", {}, make("div", { class: "top" }, make("h2", {}, "Now"), releaseButton(project, groups, pending)),
          label(project.live ? `Version ${project.live} is live` : "No live version recorded", project.live ? "green" : ""),
          project.busy && make("p", { class: "soft" }, project.busy),
          project.notice && make("p", { class: "bad" }, project.notice),
          facts([["New since live", pending], ["Features added", added], ["Cost", cost]])),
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
      find.length ? make("div", { class: "feature-finder" }, find) : undefined,
      project.features.length ? (page.endsWith("/hive") ? hive() : features())
        : !project.finder?.status && make("p", { class: "soft" }, "No features found yet."),
    ],
  ];
}
