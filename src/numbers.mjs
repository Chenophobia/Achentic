import { get as httpGet } from "node:http";
import { get as httpsGet } from "node:https";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { readJson, writeWhole } from "./files.mjs";

const PROCESS_START = "process_start_time_seconds";
const SCHEMA = new Map([
  [PROCESS_START, { labels: [] }],
  ["app_info", { labels: ["version"] }],
  ["app_memory_bytes", { labels: [] }],
  ["app_requests_total", { labels: ["part", "result"], counter: true }],
  ["app_request_seconds_total", { labels: ["part"], counter: true }],
  ["app_slow_requests_total", { labels: ["part"], counter: true }],
  ["app_pages_total", { labels: ["page"], counter: true }],
  ["app_page_seconds_total", { labels: ["page"], counter: true }],
  ["app_browser_errors_total", { labels: ["page"], counter: true }],
]);
const WORD = /^[a-z][a-z0-9_-]{0,31}$/i;
const COMMIT = /^(?:[a-f0-9]{7,40}|[a-f0-9]{64})$/i;
const VERSION = /^v?(?:\d+|\d+(?:\.\d+)+(?:-[a-z0-9-]+(?:\.[a-z0-9-]+)*)?(?:\+[a-z0-9-]+(?:\.[a-z0-9-]+)*)?)$/i;
const MAX_WORDS = 15;
const SAMPLE = /^([a-z_][a-z0-9_]*)(?:\{([^}]*)\})?[ \t]+([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(?:[ \t]+-?\d+)?$/i;
const LOOPBACK = /^(?:127(?:\.\d+){3}|\[::1\]|localhost)$/;
const MAX_BYTES = 64 * 1024;
const attribute = (key, stringValue) => ({ key, value: { stringValue } });

export function hubNumbers(id, version) {
  const started = Date.now() / 1000;
  const requests = new Map(["page", "state", "action", "command", "other"].map((part) =>
    [part, { ok: 0, refused: 0, failed: 0, seconds: 0, slow: 0 }]));
  const pages = new Map(["home", "tickets", "releases", "projects", "settings", "other"].map((page) =>
    [page, { count: 0, seconds: 0, errors: 0 }]));
  const limited = new Map();
  const minute = 60_000;
  let swept = 0;
  return {
    id,
    request(part, status, seconds) {
      const count = requests.get(part);
      count[status >= 500 ? "failed" : status >= 400 ? "refused" : "ok"]++;
      count.seconds += seconds;
      if (seconds > 1) count.slow++;
    },
    allows(device) {
      const now = performance.now();
      const cutoff = now - minute;
      if (now - swept >= minute) {
        for (const [address, times] of limited) if (times.at(-1) <= cutoff) limited.delete(address);
        swept = now;
      }
      const times = (limited.get(device) ?? []).filter((time) => time > cutoff);
      if (times.length >= 30) return false;
      times.push(now);
      limited.set(device, times);
      return true;
    },
    browser({ page, kind, seconds, ...extra }) {
      const count = pages.get(page);
      if (!count || !["page", "error"].includes(kind) || !Number.isFinite(seconds) ||
          seconds < 0 || seconds > 60 || Object.keys(extra).length > 0) return false;
      if (kind === "error") count.errors++;
      else {
        count.count++;
        count.seconds += seconds;
      }
      return true;
    },
    read() {
      const lines = [
        `${PROCESS_START} ${started}`,
        `app_memory_bytes ${process.memoryUsage.rss()}`,
      ];
      const release = version && labelValue("version", version);
      if (release) lines.push(`app_info{version="${release}"} 1`);
      for (const [part, { ok, refused, failed, seconds, slow }] of requests) {
        for (const [result, count] of Object.entries({ ok, refused, failed })) {
          lines.push(`app_requests_total{part="${part}",result="${result}"} ${count}`);
        }
        lines.push(`app_request_seconds_total{part="${part}"} ${seconds}`, `app_slow_requests_total{part="${part}"} ${slow}`);
      }
      for (const [page, { count, seconds, errors }] of pages) {
        lines.push(`app_pages_total{page="${page}"} ${count}`, `app_page_seconds_total{page="${page}"} ${seconds}`, `app_browser_errors_total{page="${page}"} ${errors}`);
      }
      return lines.join("\n") + "\n";
    },
  };
}

function labelValue(key, value) {
  if (key === "result") return ["ok", "refused", "failed"].includes(value) ? value : undefined;
  if (key === "version") {
    if (value.startsWith("sha-") && COMMIT.test(value.slice(4))) return value.slice(4);
    return value.length <= 64 && (VERSION.test(value) || COMMIT.test(value)) ? value : undefined;
  }
  return WORD.test(value) ? value : undefined;
}

function labelsOf(raw, expected) {
  const found = new Map();
  for (const pair of raw?.trim() ? raw.replace(/,\s*$/, "").split(",") : []) {
    const label = /^\s*([a-z]+)\s*=\s*"([^"]*)"\s*$/.exec(pair);
    if (!label) return;
    const [, key, rawValue] = label;
    const value = labelValue(key, rawValue);
    if (!expected.includes(key) || found.has(key) || value === undefined) return;
    found.set(key, value);
  }
  if (found.size === expected.length) return expected.map((key) => found.get(key));
}

function* samplesOf(text) {
  for (const line of text.split("\n")) {
    const sample = SAMPLE.exec(line.trim());
    if (!sample) continue;
    const [, name, raw, number] = sample;
    const spec = SCHEMA.get(name);
    const asDouble = Number(number);
    if (!spec || !Number.isFinite(asDouble) || asDouble < 0 || (name === "app_info" && asDouble !== 1)) continue;
    const labels = labelsOf(raw, spec.labels);
    if (labels) yield { name, spec, labels, asDouble };
  }
}

function metricsOf(text, state, at) {
  const timeUnixNano = (BigInt(at) * 1_000_000n).toString();
  const samples = [...samplesOf(text)];
  const start = samples.findLast(({ name, asDouble }) => name === PROCESS_START && asDouble > 0 && asDouble * 1000 <= at);
  const started = start && start.asDouble * 1000;
  const versions = new Set(samples.filter(({ name }) => name === "app_info").map(({ labels }) => labels[0]));
  const version = versions.size === 1 ? versions.values().next().value : state.version;
  const allowed = state.words && version === state.version ? state.words : new Map([["page", new Set()], ["part", new Set()]]);
  const metrics = new Map();
  const starts = new Map();
  for (const { name, spec, labels, asDouble } of samples) {
    if (name === PROCESS_START) continue;
    const words = allowed.get(spec.labels[0]);
    if (words && !words.has(labels[0]) && words.size >= MAX_WORDS) continue;
    words?.add(labels[0]);
    const series = [name, ...labels].join(",");
    const point = { attributes: spec.labels.map((key, index) => attribute(key, labels[index])), timeUnixNano, asDouble };
    if (spec.counter) {
      const last = started === state.started && version === state.version ? state.starts?.get(series) : undefined;
      point.startTimeUnixNano = last && asDouble >= last.asDouble ? last.startTimeUnixNano : timeUnixNano;
      starts.set(series, { asDouble, startTimeUnixNano: point.startTimeUnixNano });
    }
    if (!metrics.has(name)) metrics.set(name, new Map());
    metrics.get(name).set(series, point);
  }
  return {
    state: { address: state.address, version, started, words: allowed, starts },
    metrics: [...metrics].map(([name, series]) => {
      const dataPoints = [...series.values()];
      return SCHEMA.get(name).counter
        ? { name, sum: { dataPoints, aggregationTemporality: 2, isMonotonic: true } }
        : { name, gauge: { dataPoints } };
    }),
  };
}

function readLocal(address) {
  const url = URL.parse(address);
  if (!url || !LOOPBACK.test(url.hostname) || url.pathname !== "/metrics" || url.search || url.hash || url.username || url.password) return;
  if (!["http:", "https:"].includes(url.protocol)) return;
  if (url.hostname === "localhost") url.hostname = "127.0.0.1";
  const get = url.protocol === "https:" ? httpsGet : httpGet;
  return new Promise((resolve, reject) => {
    const request = get(url, { agent: false, signal: AbortSignal.timeout(5_000) }, async (response) => {
      try {
        if (response.statusCode !== 200) {
          response.destroy();
          return resolve(undefined);
        }
        const chunks = [];
        let bytes = 0;
        for await (const chunk of response) {
          bytes += chunk.length;
          if (bytes > MAX_BYTES) return resolve(undefined);
          chunks.push(chunk);
        }
        resolve(Buffer.concat(chunks).toString("utf8"));
      } catch {
        resolve(undefined);
      }
    });
    request.on("error", reject);
  });
}

export function numberHistory(home) {
  const saved = new Map();
  const file = (id) => join(home, "numbers", `project-${encodeURIComponent(id)}.json`);
  function load(id) {
    if (!saved.has(id)) saved.set(id, readJson(file(id), { days: {} }));
    return saved.get(id);
  }
  return {
    read(id) {
      const { at, days } = load(id);
      if (at !== undefined) return { at, days };
    },
    record(id, at, { version, started, starts }) {
      const before = load(id);
      const last = before.counters ?? {};
      const restart = (started !== undefined && before.started !== undefined && started !== before.started) ||
        (before.version && version && version !== before.version) ||
        [...starts].some(([series, { asDouble }]) => asDouble < last[series]);
      const counters = restart ? {} : { ...last };
      const date = new Date(at).toISOString().slice(0, 10);
      const day = { ...before.days[date] };
      const add = (name, value) => { day[name] = (day[name] ?? 0) + value; };
      let reported = false;
      const requests = new Map();
      const seconds = new Map();
      for (const [series, { asDouble }] of starts) {
        const [name, part, result] = series.split(",");
        const delta = asDouble - (counters[series] ?? 0);
        counters[series] = asDouble;
        if (name === "app_requests_total") {
          requests.set(part, (requests.get(part) ?? 0) + delta);
          add("requests", delta);
          add("errors", result === "failed" ? delta : 0);
          reported = true;
        } else if (name === "app_request_seconds_total") {
          seconds.set(part, delta);
        } else if (name === "app_browser_errors_total" || name === "app_pages_total") {
          add(name === "app_pages_total" ? "pages" : "errors", delta);
          reported = true;
        }
      }
      for (const [part, elapsed] of seconds) {
        const count = requests.get(part);
        if (!count) continue;
        add("seconds", elapsed);
        add("answers", count);
      }
      if (!reported) return;
      const next = { version: version ?? before.version, started: started ?? before.started, counters, at, days: { ...before.days, [date]: day } };
      writeWhole(file(id), JSON.stringify(next) + "\n");
      saved.set(id, next);
    },
  };
}

function grafana(env) {
  const { ACHENTIC_GRAFANA_SEND_URL: send, ACHENTIC_GRAFANA_SEND_USER: user, ACHENTIC_GRAFANA_SEND_TOKEN: token } = env;
  const url = send && URL.parse(send);
  if (!url || !user || !token || !["http:", "https:"].includes(url.protocol) || !url.pathname.endsWith("/otlp") || url.username || url.password || url.search || url.hash) return;
  url.pathname += "/v1/metrics";
  const authorization = `Basic ${Buffer.from(`${user}:${token}`).toString("base64")}`;
  return { url, authorization };
}

export function collectNumbers({ hub, env, fetcher, log, ownNumbers }) {
  const destination = grafana(env);
  const history = hub.store.numbers;
  if (!history && !destination) return async () => {};
  const projects = new Map();

  return async ({ onlyOwn = false } = {}) => {
    const ids = Object.keys(hub.store.projects.value);
    for (const id of projects.keys()) {
      if (!ids.includes(id)) projects.delete(id);
    }
    const batch = await Promise.all(ids.filter((id) => !onlyOwn || id === ownNumbers?.id).map(async (id) => {
      try {
        const project = hub.project(id);
        const own = id === ownNumbers?.id;
        const address = own ? undefined : project.live?.numbers;
        const previous = projects.get(id) ?? { address };
        if (previous.address !== address) projects.delete(id);
        const text = own ? ownNumbers.read() : typeof address === "string" ? await readLocal(address) : undefined;
        if (!text) return;
        const at = Date.now();
        const { metrics, state } = metricsOf(text, previous.address === address ? previous : { address }, at);
        if (metrics.length === 0) return;
        projects.set(id, state);
        try {
          history?.record(id, at, state);
        } catch (error) {
          log(error.message);
        }
        if (destination) return { resource: { attributes: [attribute("service.name", own ? ownNumbers.id : project.name)] }, scopeMetrics: [{ metrics }] };
      } catch {}
    }));
    const resourceMetrics = batch.filter(Boolean);
    if (resourceMetrics.length === 0) return;
    try {
      const { url, authorization } = destination;
      const response = await fetcher(url, {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ resourceMetrics }),
        redirect: "error",
        signal: AbortSignal.timeout(5_000),
      });
      await response.body?.cancel();
    } catch {}
  };
}
