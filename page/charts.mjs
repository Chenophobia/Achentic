const DAY = 86_400_000;
const SLOT = 26;
const HEIGHT = 96;
const dateKey = (at) => new Date(at).toISOString().slice(0, 10);
const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeZone: "UTC" });
const counts = new Intl.NumberFormat();
const seconds = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const average = (report) => report?.answers ? report.seconds / report.answers : undefined;
const metrics = [["requests", "Requests"], ["errors", "Errors"], ["seconds", "Answer time"], ["pages", "Pages opened"]];

export function appHealth(numbers, now, make) {
  if (!numbers) return;
  if (numbers.unavailable) return make("p", { class: "soft" }, "App numbers are unavailable.");
  if (!numbers.history) return make("p", { class: "soft" }, "This project hasn’t reported any numbers.");
  const { at, days } = numbers.history;
  const today = days[dateKey(now)];
  const time = average(today);
  const errors = today?.errors;
  const running = now - at < 3 * 60_000;
  const status = numbers.down ? "Down" : running ? "Up" : "No recent report";
  const tone = numbers.down || errors ? "red" : running ? "green" : "";
  const errorText = errors === undefined ? "no error count today"
    : errors === 0 ? "no errors today" : `${counts.format(errors)} ${errors === 1 ? "error" : "errors"} today`;
  const timeText = time === undefined ? "" : `, answers in ${seconds.format(time)} ${time === 1 ? "second" : "seconds"}`;
  return make("p", { class: "app-health" }, make("span", { class: `dot ${tone}`, "aria-hidden": "true" }), `${status}, ${errorText}${timeText}.`);
}

function svg(tag, attributes) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function chart([kind, title], days, summary, all, make) {
  const line = kind === "seconds";
  const heading = make("span", { class: "soft" }, title);
  const value = make("strong", {}, summary);
  const when = summary === "No reports" ? " " : line ? "On average" : "In total";
  const label = make("span", { class: "soft" }, when);
  const caption = make("figcaption", {}, heading, make("div", { "aria-live": "polite", "aria-atomic": "true" }, value, label));
  const width = days.length * SLOT;
  const fits = days.length <= 30;
  const first = all ? fullDate.format(days[0].date) : shortDate.format(days[0].date);
  const height = fits ? HEIGHT : HEIGHT + 20;
  const plot = svg("svg", {
    width: fits ? "100%" : width, height,
    viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: "none", "aria-hidden": "true",
  });
  const targets = [];
  const pointIndices = new Map();
  const top = days.reduce((max, { number }) => Math.max(max, number ?? 0), 0) || 1;
  const dates = fits && make("div", { class: "app-chart-dates soft", "aria-hidden": "true" }, first, make("span", {}, "Today"));
  if (!fits) {
    plot.append(svg("line", { x1: 0, x2: width, y1: HEIGHT, y2: HEIGHT, class: "app-axis" }));
    for (const [x, anchor, text] of [[0, "start", first], [width, "end", "Today"]]) {
      const date = svg("text", { x, y: HEIGHT + 15, "text-anchor": anchor, class: "app-axis-date" });
      date.textContent = text;
      plot.append(date);
    }
  }
  const scroll = make("div", {
    id: `app-chart-${kind}`, class: `app-plot ${fits ? "app-plot-fit" : ""} ${kind === "errors" ? "red" : "blue"}`,
    role: "group", tabIndex: days.some(({ number }) => number !== undefined) ? 0 : -1,
    "aria-label": `${title}. Use the left and right arrow keys to read each day.`,
  }, plot, dates);
  let selected = -1;
  function show(index, keyboard = false) {
    if (index === selected) return;
    targets[selected]?.mark.classList.remove("selected");
    selected = index;
    const target = targets[index];
    value.textContent = target?.text ?? summary;
    label.textContent = target?.date ?? when;
    if (!target) return;
    target.mark.classList.add("selected");
    if (keyboard) {
      const bounds = scroll.getBoundingClientRect();
      const hit = target.hit.getBoundingClientRect();
      scroll.scrollLeft += Math.min(0, hit.left - bounds.left) + Math.max(0, hit.right - bounds.right);
    }
  }
  let path = "";
  let previous = false;
  const trace = svg("path", { class: "app-trace", "vector-effect": "non-scaling-stroke" });
  if (line) plot.append(trace);
  for (const [index, { number, date, text }] of days.entries()) {
    if (number === undefined) {
      previous = false;
      continue;
    }
    const x = (index + 0.5) * SLOT;
    const scaled = number / top * (HEIGHT - 8);
    const y = HEIGHT - Math.max(scaled, line ? 5 : 2);
    if (line) path += `${previous ? "L" : "M"}${x} ${y} `;
    previous = true;
    const mark = line ? svg("circle", { cx: x, cy: y, r: 3, class: "app-mark" })
      : svg("rect", { x: x - 6, y, width: 12, height: HEIGHT - y, rx: 1, class: "app-mark" });
    const hit = svg("rect", { x: index * SLOT, y: 0, width: SLOT, height: HEIGHT, fill: "transparent" });
    pointIndices.set(index, targets.push({ mark, hit, date: fullDate.format(date), text }) - 1);
    plot.append(mark, hit);
  }
  trace.setAttribute("d", path);
  const readPoint = (event) => {
    const bounds = plot.getBoundingClientRect();
    const index = Math.floor((event.clientX - bounds.left) / bounds.width * days.length);
    const inPlot = event.clientY - bounds.top < bounds.height * HEIGHT / height;
    show(inPlot ? pointIndices.get(index) ?? -1 : -1);
  };
  plot.addEventListener("pointerdown", readPoint);
  plot.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse" || (fits && event.pointerType === "touch" && event.buttons === 1)) readPoint(event);
  });
  scroll.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") show(-1);
  });
  scroll.addEventListener("blur", () => show(-1));
  scroll.addEventListener("keydown", (event) => {
    if (!targets.length || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    show(selected < 0 && step < 0 ? targets.length - 1 : Math.max(0, Math.min(targets.length - 1, selected + step)), true);
  });
  return make("figure", { class: "app-chart" }, caption, scroll);
}

export function appCharts(history, now, period, make) {
  const today = Date.parse(dateKey(now));
  const all = period === 2;
  const start = all ? Date.parse(Object.keys(history).sort()[0]) : today - ([7, 30][period] - 1) * DAY;
  const days = [];
  for (let date = start; date <= today; date += DAY) days.push({ date, report: history[dateKey(date)] });
  if (!days.length) return;
  const values = metrics.map(([kind]) => {
    const line = kind === "seconds";
    const format = (number) => number === undefined ? "No report" : line ? `${seconds.format(number)} s` : counts.format(number);
    const daily = days.map(({ date, report }) => {
      const number = line ? average(report) : report?.[kind];
      return { date, number, text: format(number) };
    });
    const sum = (field) => days.reduce((total, { report }) => total + (report?.[field] ?? 0), 0);
    const total = line ? average({ answers: sum("answers"), seconds: sum("seconds") }) : sum(kind);
    return { daily, summary: daily.some(({ number }) => number !== undefined) ? format(total) : "No reports" };
  });
  return [
    make("div", { class: "app-charts" }, metrics.map((metric, i) => chart(metric, values[i].daily, values[i].summary, all, make))),
    make("div", { class: "app-chart-table" }, make("table", {}, make("caption", {}, "Daily app numbers (UTC)"),
      make("thead", {}, make("tr", {}, ["Date", ...metrics.map(([, title]) => title)].map((title) => make("th", { scope: "col" }, title)))),
      make("tbody", {}, days.map(({ date }, i) => make("tr", {}, make("th", { scope: "row" }, fullDate.format(date)),
        values.map(({ daily }) => make("td", {}, daily[i].text))))))),
  ];
}
