import { get as httpGet } from "node:http";
import { get as httpsGet } from "node:https";

const SCHEMA = new Map([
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

function metricsOf(text, state, timeUnixNano) {
  const samples = [...samplesOf(text)];
  const versions = new Set(samples.filter(({ name }) => name === "app_info").map(({ labels }) => labels[0]));
  const version = versions.size === 1 ? versions.values().next().value : state.version;
  const allowed = state.words && version === state.version ? state.words : new Map([["page", new Set()], ["part", new Set()]]);
  const metrics = new Map();
  const starts = new Map();
  for (const { name, spec, labels, asDouble } of samples) {
    const words = allowed.get(spec.labels[0]);
    if (words && !words.has(labels[0]) && words.size >= MAX_WORDS) continue;
    words?.add(labels[0]);
    const series = [name, ...labels].join(",");
    const point = { attributes: spec.labels.map((key, index) => attribute(key, labels[index])), timeUnixNano, asDouble };
    if (spec.counter) {
      const last = state.starts?.get(series);
      point.startTimeUnixNano = last && asDouble >= last.asDouble ? last.startTimeUnixNano : timeUnixNano;
      starts.set(series, { asDouble, startTimeUnixNano: point.startTimeUnixNano });
    }
    if (!metrics.has(name)) metrics.set(name, new Map());
    metrics.get(name).set(series, point);
  }
  return {
    state: { address: state.address, version, words: allowed, starts },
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

export function collectNumbers({ hub, env, fetcher }) {
  const { ACHENTIC_GRAFANA_SEND_URL: send, ACHENTIC_GRAFANA_SEND_USER: user, ACHENTIC_GRAFANA_SEND_TOKEN: token } = env;
  const url = send && URL.parse(send);
  if (!url || !user || !token || !["http:", "https:"].includes(url.protocol) || !url.pathname.endsWith("/otlp") || url.username || url.password || url.search || url.hash) return async () => {};
  url.pathname += "/v1/metrics";
  const authorization = `Basic ${Buffer.from(`${user}:${token}`).toString("base64")}`;
  const projects = new Map();

  return async () => {
    const ids = Object.keys(hub.store.projects.value);
    for (const id of projects.keys()) {
      if (!ids.includes(id)) projects.delete(id);
    }
    const batch = await Promise.all(ids.map(async (id) => {
      try {
        const project = hub.project(id);
        const address = project.live?.numbers;
        const previous = projects.get(id);
        if (previous?.address !== address) projects.delete(id);
        if (typeof address !== "string") return;
        const text = await readLocal(address);
        if (!text) return;
        const timeUnixNano = (BigInt(Date.now()) * 1_000_000n).toString();
        const { metrics, state } = metricsOf(text, previous?.address === address ? previous : { address }, timeUnixNano);
        if (metrics.length === 0) return;
        projects.set(id, state);
        return { resource: { attributes: [attribute("service.name", project.name)] }, scopeMetrics: [{ metrics }] };
      } catch {}
    }));
    const resourceMetrics = batch.filter(Boolean);
    if (resourceMetrics.length === 0) return;
    try {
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
