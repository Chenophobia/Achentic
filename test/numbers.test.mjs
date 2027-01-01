import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { createWatch } from "../src/watch.mjs";

test("only numbers and labels from the guideline reach Grafana", async (t) => {
  let count = 4;
  const read = [];
  const server = createServer((request, response) => {
    read.push(request.url);
    response.end(`
# TYPE app_requests_total counter
app_requests_total{result="ok", part="study"} ${count}
app_info{version="v1.2.3"} 1
app_memory_bytes 64
app_requests_total{part="study",result="ok",person="alice"} 100
app_requests_total{part="study",result="alice"} 100
app_request_seconds_total{part="alice@example.test"} 100
app_pages_total{page="private words"} 100
app_page_seconds_total{page="study"} NaN
app_browser_errors_total 100
app_info{version="alice"} 1
private_number{page="study"} 100
`);
  });
  server.listen(4728, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const projects = {
    allowed: { id: "allowed", name: "Study app", live: { numbers: "http://127.0.0.1:4728/metrics" } },
    wrongPath: { id: "wrongPath", name: "Wrong path", live: { numbers: "http://127.0.0.1:4728/private" } },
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
  const counters = sent.map(({ resourceMetrics }) => {
    assert.equal(resourceMetrics.length, 1);
    const [{ resource, scopeMetrics }] = resourceMetrics;
    assert.deepEqual(resource.attributes, [{ key: "service.name", value: { stringValue: "Study app" } }]);
    const [{ metrics }] = scopeMetrics;
    assert.deepEqual(metrics.map(({ name }) => name), ["app_requests_total", "app_info", "app_memory_bytes"]);
    assert.deepEqual(metrics[1].gauge.dataPoints.map(({ attributes, asDouble }) => [attributes, asDouble]), [
      [[{ key: "version", value: { stringValue: "v1.2.3" } }], 1],
    ]);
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
