const ROLES = [
  { id: "dev", name: "Development" },
  { id: "research", name: "Research" },
  { id: "design", name: "Design" },
  { id: "frontend", name: "Front end" },
  { id: "backend", name: "Back end" },
  { id: "qa", name: "QA" },
  { id: "review", name: "Review" },
  { id: "docs", name: "Documentation" },
  { id: "gates", name: "Auto check" },
  { id: "logistics", name: "Logistics" },
  { id: "sensors", name: "Sensors" },
];
const CREW_ROLES = new Set(["dev", "research", "design", "frontend", "backend", "qa", "review", "docs"]);
const SENSOR_KINDS = ["uptime", "errors"];
const NOT_AGENTS = new Set(["gates", "logistics", "sensors"]);

export function sensorKinds(settings) {
  if (!settings?.found || settings.broken) return [];
  return SENSOR_KINDS.filter((kind) => settings[kind] !== null && typeof settings[kind] === "object" && Boolean(settings[kind].url));
}

function roleOf(member) {
  if (member.auto === true) return "gates";
  return CREW_ROLES.has(member.role) ? member.role : "dev";
}

function byHand(machines) {
  const busy = (machines ?? []).filter((machine) => machine.online && machine.working > 0).map((machine) => ({ name: machine.name, working: machine.working, helpers: machine.helpers ?? 0 }));
  return { working: busy.reduce((sum, machine) => sum + machine.working, 0), helpers: busy.reduce((sum, machine) => sum + machine.helpers, 0), machines: busy };
}

function waits(ticket) {
  if (ticket.status === "paused") return true;
  if (ticket.status === "queued") return Boolean(ticket.held);
  const crew = ticket.status === "building" ? (ticket.crew ?? []) : [];
  return crew.some((member) => member.state === "next") && !crew.some((member) => member.state === "working");
}

const onlyWaits = (tickets) => tickets.some(waits) && !tickets.some((ticket) => ["building", "merging"].includes(ticket.status) && !waits(ticket));

export function headcount(apps, machines = []) {
  const found = Object.fromEntries(ROLES.map((role) => [role.id, { working: 0, tickets: [] }]));
  const on = (role, app, id) => {
    if (!found[role].tickets.some((ticket) => ticket.app === app && ticket.id === id)) found[role].tickets.push({ app, id });
  };
  for (const app of apps ?? []) {
    for (const ticket of app.tickets ?? []) {
      for (const member of ticket.crew ?? []) {
        if (member.state !== "working") continue;
        const role = roleOf(member);
        found[role].working += 1;
        on(role, app.name, ticket.id);
      }
      if (app.running && ticket.status === "building" && !waits(ticket)) on("logistics", app.name, ticket.id);
    }
    if (app.running && !onlyWaits(app.tickets ?? [])) found.logistics.working += 1;
    found.sensors.working += (app.sensors ?? []).length;
  }
  const roles = ROLES.map((role) => ({ ...role, ...found[role.id] }));
  return { roles, total: roles.reduce((sum, role) => sum + (NOT_AGENTS.has(role.id) ? 0 : role.working), 0), byHand: byHand(machines) };
}

export function createHistory({ everyMs = 30_000, keep = 120 } = {}) {
  const samples = [];

  function record(count, now = Date.now()) {
    const last = samples.at(-1);
    if (last !== undefined && now - Date.parse(last.at) < everyMs) return false;
    samples.push({ at: new Date(now).toISOString(), total: count.total, roles: Object.fromEntries(count.roles.map((role) => [role.id, role.working])) });
    if (samples.length > keep) samples.splice(0, samples.length - keep);
    return true;
  }

  return { record, list: () => [...samples] };
}
