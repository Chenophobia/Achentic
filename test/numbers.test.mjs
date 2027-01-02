import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startHub } from "../src/main.mjs";
import { hubNumbers } from "../src/numbers.mjs";
import { openStore } from "../src/store.mjs";
import { createWatch } from "../src/watch.mjs";

test("the hub records only fixed words and leaves background traffic out", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "achentic-own-numbers-"));
  const app = await startHub({
    home, env: {}, workers: false, smoke: true, host: "127.0.0.1",
    port: Number(process.env.PORT) || 0,
    self: { installed: { version: "1.2.3" } },
    door: { admits: async () => "owner" },
  });
  let stopped = false;
  t.after(async () => {
    if (!stopped) await app.stop();
    rmSync(home, { recursive: true, force: true });
  });
  const origin = `http://127.0.0.1:${app.port}`;
  const get = async (path, headers) => {
    const response = await fetch(origin + path, { headers });
    await response.arrayBuffer();
    return response.status;
  };
  const post = (path, input, headers) => new Promise((resolve, reject) => {
    const sent = request(origin + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
    }, (response) => {
      response.on("error", reject).on("end", () => resolve(response.statusCode)).resume();
    });
    sent.on("error", reject).end(JSON.stringify(input));
  });
  const headers = { origin, "sec-fetch-site": "same-origin" };
  const tailscale = { host: `hub.example.ts.net:${app.port}`, origin: `http://hub.example.ts.net:${app.port}` };
  const event = { page: "projects", kind: "page", seconds: 0.125 };
  const report = (change = {}, source = headers) => post("/page-number", { ...event, ...change }, source);
  const privateName = "SamplePrivateProject";
  const { hub } = app;
  hub.store.projects.value.achentic.name = privateName;
  const ticket = hub.add({ project: "achentic", text: "Sample private ticket" });
  assert.equal(await report({}, tailscale), 204);
  for (const change of [{ page: "made-up" }, { page: ticket.id }, { page: privateName }, { kind: "made-up" },
    { extra: privateName }, { seconds: -1 }, { seconds: 61 }]) {
    assert.equal(await report(change), 400);
  }
  assert.equal(await report({}, { ...headers, origin: "http://example.test" }), 403);
  assert.equal(await report({}, { ...tailscale, origin: "http://other.example.ts.net" }), 403);
  assert.equal(await report({}, { ...tailscale, origin: tailscale.origin.replace("http:", "https:") }), 403);
  assert.equal(await report({}, { ...tailscale, "sec-fetch-site": "cross-site" }), 403);
  assert.equal(await report({}, {}), 403);
  assert.equal(await report({ kind: "error", seconds: 0 }, tailscale), 204);
  for (let count = 9; count < 30; count++) assert.equal(await report(), 204);
  assert.equal(await report(), 429);

  assert.equal(await get("/"), 200);
  assert.equal(await get("/app.js"), 200);
  assert.equal(await get(`/state?ticket=${ticket.id}`), 200);
  assert.equal(await get("/state", { "x-achentic-refresh": "1" }), 200);
  assert.equal(await get("/", { "x-achentic-refresh": "1" }), 200);
  assert.equal(await get(`/request/${ticket.id}`), 200);
  assert.equal(await post("/do", { act: "list" }, headers), 200);
  assert.equal(await post("/worker/claim", {}), 401);
  hub.machineOf = () => "helper";
  hub.store.machines.value.helper = { name: privateName, address: "127.0.0.1" };
  assert.equal(await post("/worker/show", { id: ticket.id }), 200);
  assert.equal(await post("/worker/keep", {}), 200);
  hub.claim = () => { throw new Error("Sample private fault"); };
  assert.equal(await post("/worker/claim", {}), 500);
  hub.order = hub.claim;
  assert.equal(await get("/state", { "x-achentic-refresh": "1" }), 500);
  assert.equal(await get("/metrics"), 404);
  await app.stop();
  stopped = true;

  const history = readFileSync(join(home, "numbers", "project-achentic.json"), "utf8");
  assert.doesNotMatch(history, new RegExp(`made-up|${ticket.id}|${privateName}|Sample private`));
  const { days, counters } = JSON.parse(history);
  assert.deepEqual(new Set(Object.keys(counters).map((series) => series.split(",")[1])),
    new Set(["page", "state", "action", "command", "other", "home", "tickets", "releases", "projects", "settings"]));
  const [day] = Object.values(days);
  assert.deepEqual({ ...day, seconds: undefined }, { requests: 8, errors: 3, seconds: undefined, answers: 8, pages: 22 });
  assert.ok(day.seconds > 0);
});

test("only numbers and labels from the guideline reach Grafana", async (t) => {
  let count = 4;
  const read = [];
  const server = createServer((request, response) => {
    read.push(request.url);
    const extra = Array.from({ length: count === 1 ? 15 : 25 }, (_, index) => {
      const label = `section${index + (count === 6 ? 25 : 0)}`;
      const pageMetric = index % 2 ? "app_pages_total" : "app_page_seconds_total";
      const partMetric = index % 2 ? "app_slow_requests_total" : "app_request_seconds_total";
      const page = count === 1 && index === 14 ? "reports" : label;
      const part = count === 1 && index === 13 ? "reports" : label;
      return [
        `${pageMetric}{page="${page}"} 1`,
        count === 1 && index === 14 ? "" : `${partMetric}{part="${part}"} 1`,
      ].join("\n");
    }).join("\n");
    response.end(`
# TYPE app_requests_total counter
app_requests_total{result="ok", part="study"} ${count}
app_info{version="${count === 1 ? "1.1.0" : "1.0.0"}"} 1
${count === 6 ? 'app_info{version="1.2.3-rc.1+build.4"} 1\napp_info{version="a1b2c3d"} 1' : ""}
${count === 6 ? 'app_info{version="sha-5bacd67"} 1' : ""}
app_memory_bytes 64
process_start_time_seconds 1700000000
app_requests_total{part="study",result="ok",person="alice"} 100
app_requests_total{part="study",result="alice"} 100
app_request_seconds_total{part="alice@example.test"} 100
app_pages_total{page="private words"} 100
app_page_seconds_total{page="study"} NaN
app_browser_errors_total 100
app_info{version="alice"} 1
app_info{version="1-800-555-0100"} 1
app_info{version="1-..."} 1
app_info{version="1.2.3-..."} 1
app_info{version="other-5bacd67"} 1
app_info{version="sha-123456"} 1
private_number{page="study"} 100
${extra}
`);
  });
  server.listen(Number(process.env.PORT) || 0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const url = `http://127.0.0.1:${server.address().port}`;
  const projects = {
    allowed: { id: "allowed", name: "Study app", live: { numbers: `${url}/metrics` } },
    wrongPath: { id: "wrongPath", name: "Wrong path", live: { numbers: `${url}/private` } },
    remote: { id: "remote", name: "Remote app", live: { numbers: "https://example.test/metrics" } },
  };
  const hub = { store: { projects: { value: projects } }, project: (id) => projects[id] };
  const env = {
    ACHENTIC_GRAFANA_SEND_URL: "https://grafana.example.test/otlp",
    ACHENTIC_GRAFANA_SEND_USER: "metrics",
    ACHENTIC_GRAFANA_SEND_TOKEN: String(123),
  };
  const sent = [];
  await createWatch({ hub, env: {} }).numbers();
  assert.deepEqual(read, []);
  const watch = createWatch({ hub, env, fetcher: async (url, options) => {
    assert.equal(String(url), "https://grafana.example.test/otlp/v1/metrics");
    assert.equal(options.method, "POST");
    sent.push(JSON.parse(options.body));
    return new Response();
  } });

  for (const value of [4, 6, 1]) {
    count = value;
    await watch.numbers();
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.deepEqual(read, ["/metrics", "/metrics", "/metrics"]);
  assert.equal(sent.length, 3);
  const counters = sent.map(({ resourceMetrics }, index) => {
    assert.equal(resourceMetrics.length, 1);
    const [{ resource, scopeMetrics }] = resourceMetrics;
    assert.deepEqual(resource.attributes, [{ key: "service.name", value: { stringValue: "Study app" } }]);
    const [{ metrics }] = scopeMetrics;
    for (const [label, first] of [["part", ["study"]], ["page", []]]) {
      const values = new Set(metrics.flatMap(({ sum }) => sum?.dataPoints.flatMap(({ attributes }) =>
        attributes.filter(({ key }) => key === label).map(({ value }) => value.stringValue)) ?? []));
      const fixed = Array.from({ length: index === 1 ? 0 : 15 - first.length }, (_, number) => `section${number}`);
      if (index === 2) fixed[fixed.length - 1] = "reports";
      assert.deepEqual(values, new Set([...first, ...fixed]));
    }
    assert.deepEqual(metrics.map(({ name }) => name), [
      "app_requests_total", "app_info", "app_memory_bytes",
      ...(index === 1 ? [] : ["app_page_seconds_total", "app_request_seconds_total", "app_pages_total", "app_slow_requests_total"]),
    ]);
    const versions = [["1.0.0"], ["1.0.0", "1.2.3-rc.1+build.4", "a1b2c3d", "5bacd67"], ["1.1.0"]][index];
    assert.deepEqual(metrics[1].gauge.dataPoints.map(({ attributes, asDouble }) => [attributes, asDouble]),
      versions.map((stringValue) => [[{ key: "version", value: { stringValue } }], 1]));
    assert.deepEqual(metrics[2].gauge.dataPoints.map(({ attributes, asDouble }) => [attributes, asDouble]), [[[], 64]]);
    const { sum } = metrics[0];
    assert.equal(sum.isMonotonic, true);
    assert.equal(sum.aggregationTemporality, 2);
    assert.equal(sum.dataPoints.length, 1);
    const [point] = sum.dataPoints;
    assert.deepEqual(point.attributes, [
      { key: "part", value: { stringValue: "study" } },
      { key: "result", value: { stringValue: "ok" } },
    ]);
    return point;
  });
  assert.deepEqual(counters.map(({ asDouble }) => asDouble), [4, 6, 1]);
  assert.match(counters[0].startTimeUnixNano, /^\d+$/);
  assert.equal(counters[0].startTimeUnixNano, counters[1].startTimeUnixNano);
  assert.equal(counters[2].startTimeUnixNano, counters[2].timeUnixNano);
  assert.notEqual(counters[2].startTimeUnixNano, counters[1].startTimeUnixNano);

  const ownNumbers = hubNumbers("achentic", "1.2.3");
  ownNumbers.request("command", 200, 0.1);
  const ownProject = { name: "SamplePrivateProject", live: { numbers: `${url}/metrics` } };
  const ownHub = { store: { projects: { value: { achentic: ownProject } } }, project: () => ownProject };
  await createWatch({ hub: ownHub, env, ownNumbers, fetcher: async (_url, options) => {
    sent.push(JSON.parse(options.body));
    return new Response();
  } }).numbers();
  assert.equal(read.length, 3);
  const [{ resource, scopeMetrics }] = sent.at(-1).resourceMetrics;
  assert.deepEqual(resource.attributes, [{ key: "service.name", value: { stringValue: "achentic" } }]);
  const ownMetrics = scopeMetrics[0].metrics;
  assert.equal(ownMetrics.length, 8);
  const requests = ownMetrics.find(({ name }) => name === "app_requests_total").sum.dataPoints;
  assert.equal(requests.reduce((sum, point) => sum + point.asDouble, 0), 1);
});

test("daily numbers survive an app restart and a hub restart", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "achentic-numbers-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  let counters = [1, 1, 1, 0];
  let now = Date.parse("2026-12-29T12:00:00Z");
  let started = now / 1000 - 20;
  const server = createServer((request, response) => {
    const [requests, seconds, pages, errors] = counters;
    response.end(`app_info{version="1.0.0"} 1
process_start_time_seconds ${started}
app_requests_total{part="study",result="ok"} ${requests}
app_request_seconds_total{part="study"} ${seconds}
app_pages_total{page="study"} ${pages}
app_browser_errors_total{page="study"} ${errors}
`);
  });
  server.listen(Number(process.env.PORT) || 0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  t.mock.method(Date, "now", () => now);
  const day = () => new Date(Date.now()).toISOString().slice(0, 10);
  const hub = { store: openStore(home), project: (id) => hub.store.projects.value[id] };
  hub.store.projects.value.study = { live: { numbers: `http://127.0.0.1:${server.address().port}/metrics` } };
  hub.store.projects.save();
  const watch = createWatch({ hub, env: {} });
  await watch.numbers();
  started = now / 1000 + 20;
  now += 60_000;
  counters = [3, 2, 2, 0];
  hub.store = openStore(home);
  const restarted = createWatch({ hub, env: {} });
  await restarted.numbers();
  await restarted.numbers();
  assert.deepEqual(hub.store.numbers.read("study"), {
    at: Date.now(),
    days: { [day()]: { requests: 4, errors: 0, seconds: 3, answers: 4, pages: 3 } },
  });
});
