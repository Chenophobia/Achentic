import { withoutComputerPaths } from "./paths.mjs";

export const AIS = { claude: "Claude", codex: "ChatGPT", grok: "Grok" };
export const shortOnRoom = (one) => one.on && one.shortage && `Not enough ${one.shortage}`;
export const holdWords = (one, now, day) => one.hold?.until > now && (one.hold.plan || one.hold.why?.includes("is used up")
  ? `The ${AIS[one.ai] ?? "AI"} plan is used up. It goes on ${day(one.hold.until)}.`
  : one.hold.why);

let notice;
let timer;

export function settings(state, { make, act, dialog, day }) {
  const { paused, pausedProjects } = state.settings;
  const computers = [...state.computers].sort((a, b) => Number(b.on) - Number(a.on) || Number(a.helper) - Number(b.helper));
  const online = computers.filter((one) => one.on);
  const choices = Object.keys(AIS).filter((ai) => state.computers.some((one) => one.ai === ai));
  const active = state.requests.filter(({ status }) => status === "working");
  const waiting = state.requests.filter(({ status }) => status === "queued");
  const byComputer = Map.groupBy(active, (one) => one.machine);
  const byProject = Map.groupBy(active, (one) => one.project);
  const waitsByProject = Map.groupBy(waiting, (one) => one.project);
  const sumPlaces = (computers) => computers.reduce((sum, one) => sum + one.slots, 0);
  const busy = (count, places) => `${count} of ${places} ${places === 1 ? "place" : "places"} busy`;
  const waits = (count) => `${count} ${count === 1 ? "ticket waits" : "tickets wait"}`;
  const finishing = (places) => `After that it takes ${places} at once.`;
  const soft = (text) => text && make("p", { class: "soft" }, text);
  const line = (left, right, divided = false) => make("div", { class: divided ? "control-line divided" : "control-line" }, left, right);
  const card = (name, detail, action, ...body) => make("article", { class: "control-card" },
    line(make("div", {}, make("h3", {}, name), soft(detail)), action), ...body);
  const part = (title, items, empty) => make("section", {}, make("h2", {}, title), items.length ? items : soft(empty));

  function say(message, undo) {
    clearTimeout(timer);
    notice ??= document.body.appendChild(make("div", { class: "settings-notice", hidden: true },
      make("span", { role: "status", "aria-live": "polite" })));
    notice.querySelector("button")?.remove();
    notice.hidden = false;
    notice.firstChild.textContent = withoutComputerPaths(message);
    if (undo) notice.append(make("button", { class: "plain", onclick: async (event) => {
      const result = await act({ act: "undo setting", id: undo }, event.currentTarget);
      if (result) say(result.message);
    } }, "Undo"));
    timer = setTimeout(() => { notice.hidden = true; notice.firstChild.textContent = ""; }, 6000);
  }

  async function change(input, button) {
    return act(input, button, (result) => {
      if (result?.message) say(result.message, result.undo);
    });
  }

  const button = (text, id, input, props = {}) => state.owner && make("button", {
    id, onclick: (event) => change({ act: "set", ...input }, event.currentTarget), ...props,
  }, text);

  function pause(name, id, off, input) {
    const words = off ? "Go on" : "Pause";
    return button(words, id, input, { class: off ? "main" : "", "aria-label": `${words}: ${name}` });
  }

  function dial(name, id, current, less, more, input) {
    const step = (text, adjust, enabled, words) => button(text, `${id}-${adjust < 0 ? "minus" : "plus"}`,
      { ...input, adjust }, { class: "plain", disabled: !enabled, "aria-label": `${words} places for ${name}` });
    return make("span", { class: "worker-count", role: "group", "aria-label": `Places for ${name}` },
      step("−", -1, less, "Fewer"), make("span", {}, current), step("+", 1, more, "More"));
  }

  function confirmAI(name, ai, input, trigger) {
    dialog.className = "release-question settings-question";
    dialog.replaceChildren(
      make("h2", { id: "title" }, `Let ${AIS[ai]} build ${name}?`),
      make("p", {}, `${AIS[ai]} then reads the code of ${name}.`),
      make("p", { class: "said bad", role: "alert" }),
      make("div", { class: "buttons" },
        make("button", { class: "main", onclick: async (event) => {
          if (await change({ act: "set", ...input }, event.currentTarget)) dialog.close();
        } }, "Yes, allow it"),
        make("button", { onclick: () => dialog.close(), autofocus: true }, "Cancel")));
    dialog.addEventListener("close", () => document.getElementById(trigger.id)?.focus(), { once: true });
    dialog.showModal();
  }

  function spaceMeter(name, free, total) {
    const known = Number.isFinite(free);
    const used = known && Number.isFinite(total) && total > 0
      ? Math.round(Math.max(0, Math.min(1, 1 - free / total)) * 100) : undefined;
    const words = `${used === undefined ? "" : `${used}% · `}${known ? `${free} GB free` : "Free space unknown"}`;
    return meter(name, used, words);
  }

  function meter(name, used, words) {
    const colour = used >= 90 ? "red" : used >= 75 ? "amber" : "green";
    return make("div", { class: name === "CPU" ? "cpu-meter" : "" },
      line(make("span", {}, name), make("span", { class: "soft" }, words)),
      used !== undefined && make("meter", { class: colour, min: 0, max: 100, value: used, "aria-label": `${name} used` }));
  }

  function computer(one) {
    const id = `${one.id}-computer`;
    if (!one.on) return card(one.name, one.seen ? `Switched off since ${day(one.seen)}` : "Switched off",
      one.helper && button("Remove", `${id}-remove`, {}, {
        "aria-label": `Remove ${one.name}`,
        onclick: (event) => change({ act: "remove computer", id: one.id }, event.currentTarget),
      }));
    const count = byComputer.get(one.id)?.length ?? 0;
    const behind = state.achentic && (one.installed?.commit
      ? one.installed.commit !== state.achentic.commit
      : one.version && one.version !== state.achentic.version);
    const short = shortOnRoom(one);
    const note = count > one.slots ? finishing(one.slots) : undefined;
    return card(one.name, AIS[one.ai] && `${AIS[one.ai]} builds here`,
      pause(one.name, `${id}-pause`, one.paused, { computer: one.id, pausedComputer: !one.paused }),
      behind && soft("Gets the newest version when it is free"),
      make("div", { class: "computer-meters" }, Number.isFinite(one.cpu) && meter("CPU", one.cpu, `${one.cpu}%`),
        spaceMeter("Memory", one.memory, one.totalMemory), spaceMeter("Disk", one.disk, one.totalDisk)),
      line(make("div", {}, make("strong", {}, count > one.slots ? `${count} being finished.` : busy(count, one.slots)),
        soft(note), one.paused && soft("Takes no new tickets."), one.slots >= one.maximum && Number.isFinite(one.totalMemory) &&
          soft("This is the most it handles well.")),
      dial(one.name, id, one.slots, one.slots > 1, one.slots < one.maximum, { computer: one.id }), true),
      short && soft(`${short}. It takes no new tickets.`),
      soft(holdWords(one, state.now, day)));
  }

  function project(one) {
    const { id, name, ais, workers } = one;
    const off = pausedProjects.includes(id);
    const count = byProject.get(id)?.length ?? 0;
    const eligible = online.filter((computer) => ais.includes(computer.ai));
    const places = sumPlaces(eligible);
    const all = workers === null || (places > 0 && workers >= places);
    const where = new Intl.ListFormat("en").format(eligible.map((computer) => `the ${computer.name}`));
    const limit = all ? places ? `All ${places} ${places === 1 ? "place" : "places"} of ${where}.` : undefined
      : `Never more than ${workers}, so the others get a place.`;
    const selectedAIs = choices.filter((ai) => ais.includes(ai));
    const builtBy = choices.map((ai) => {
      const selected = selectedAIs.includes(ai);
      const input = { project: id, ai, allow: !selected };
      return button(AIS[ai], `${id}-ai-${ai}`, input, {
        "aria-pressed": String(selected),
        onclick: (event) => {
          if (!selected) return confirmAI(name, ai, input, event.currentTarget);
          if (selectedAIs.length === 1) return say(`${name} needs at least one AI. To stop it, press Pause.`);
          return change({ act: "set", ...input }, event.currentTarget);
        },
      });
    });
    const waiting = waitsByProject.get(id)?.length ?? 0;
    const details = [count && `${count} being built`, waiting && waits(waiting)].filter(Boolean).join(", ") || "Nothing is being built";
    return card(name, details, pause(name, `${id}-project-pause`, off, { project: id, pausedProject: !off }),
      off && soft("Paused. Nothing new starts."),
      line(make("span", {}, "Built by"), make("div", { class: "settings-ais", role: "group", "aria-label": `Built by for ${name}` },
        state.owner ? builtBy : selectedAIs.map((ai) => AIS[ai]).join(", ")), true),
      line(make("div", {}, "At once", soft(limit), !places && soft("No computers are on for these AIs."),
        !all && count > workers && soft(`${count} being finished. ${finishing(workers)}`)),
        dial(name, `${id}-workers`, all ? "All" : workers, places > 1 && (all || workers > 1), !all && workers < places, { project: id })));
  }

  const total = sumPlaces(online.filter((one) => !one.paused));
  const summary = make("div", { class: "settings-summary" },
    make("div", {}, make("strong", {}, busy(active.filter((one) => online.some(({ id }) => id === one.machine)).length, total)),
      soft(paused ? `${waits(waiting.length)}. Everything is paused.` : waits(waiting.length))),
    button(paused ? "Go on" : "Pause everything", "pause-everything", { paused: !paused }, { class: paused ? "main" : "" }));
  return [make("h1", {}, "Settings"), summary, make("div", { class: "columns settings" },
    part("Computers", computers.map(computer), "No computers yet."), part("Projects", state.projects.map(project), "No projects yet."))];
}
