const ONLINE_MS = 20_000;
const FORGET_MS = 24 * 60 * 60_000;
const MAX_MACHINES = 20;
const MAX_SESSIONS = 40;
const MAX_HELPERS = 30;

function text(value, limit) {
  return typeof value === "string" ? value.slice(0, limit) : "";
}

function when(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? new Date(Date.parse(value)).toISOString() : undefined;
}

function action(input) {
  if (input === null || typeof input !== "object") return undefined;
  return { at: when(input.at), tool: text(input.tool, 40), text: text(input.text, 200) };
}

function state(value) {
  return value === "working" ? "working" : "idle";
}

function helper(input) {
  const from = input !== null && typeof input === "object" ? input : {};
  return { description: text(from.description, 200), kind: text(from.kind, 60), state: state(from.state), lastAt: when(from.lastAt), last: action(from.last) };
}

function session(input) {
  const from = input !== null && typeof input === "object" ? input : {};
  return {
    id: text(from.id, 80),
    project: text(from.project, 120),
    title: text(from.title, 200),
    model: text(from.model, 80),
    state: state(from.state),
    lastAt: when(from.lastAt),
    last: action(from.last),
    helpers: (Array.isArray(from.helpers) ? from.helpers : []).slice(0, MAX_HELPERS).map(helper),
  };
}

export function createMachines() {
  const seen = new Map();

  function record(name, input, now = Date.now()) {
    if (!seen.has(name) && seen.size >= MAX_MACHINES) return false;
    const sessions = (Array.isArray(input?.sessions) ? input.sessions : []).slice(0, MAX_SESSIONS).map(session);
    seen.set(name, { platform: text(input?.platform, 20), sessions, at: now });
    return true;
  }

  function list(now = Date.now()) {
    for (const [name, entry] of seen) if (now - entry.at > FORGET_MS) seen.delete(name);
    return [...seen]
      .map(([name, entry]) => {
        const online = now - entry.at < ONLINE_MS;
        const sessions = online ? entry.sessions : [];
        return {
          name,
          platform: entry.platform,
          seenAt: new Date(entry.at).toISOString(),
          online,
          working: sessions.filter((one) => one.state === "working").length,
          helpers: sessions.flatMap((one) => one.helpers).filter((one) => one.state === "working").length,
          sessions,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  return { record, list };
}
