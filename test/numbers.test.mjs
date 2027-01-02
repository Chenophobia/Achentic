import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openStore } from "../src/store.mjs";
import { createWatch } from "../src/watch.mjs";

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
