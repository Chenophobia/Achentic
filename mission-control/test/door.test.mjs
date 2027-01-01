import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, generateKeyPairSync, sign } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createDoor } from "../lib/door.mjs";
import { askTailscale } from "../lib/tailscale.mjs";
import { createMissionControl } from "../server.mjs";
import { buildDemoHome } from "./support/demo-home.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

const AUD = "the-application-tag";
const ISSUER = "https://crew.cloudflareaccess.com";
const ours = generateKeyPairSync("rsa", { modulusLength: 2048 });
const theirs = generateKeyPairSync("rsa", { modulusLength: 2048 });
const KEYS = [{ ...ours.publicKey.export({ format: "jwk" }), kid: "k1" }];
const HOME_ONLY = { en0: [{ address: "192.168.1.10" }], lo0: [{ address: "127.0.0.1" }] };
const WITH_PRIVATE = { ...HOME_ONLY, utun4: [{ address: "100.101.102.103" }, { address: "fd7a:115c:a1e0::1" }] };

const connected = (addresses = WITH_PRIVATE.utun4.map((one) => one.address), state = "Running") => ({ BackendState: state, Self: { TailscaleIPs: addresses } });
const up = async () => connected();
const stopped = async () => connected(undefined, "Stopped");
const signedOut = async () => ({ BackendState: "NeedsLogin" });
const absent = async () => undefined;
const silent = async () => {
  throw new Error("no answer");
};

const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

function token(claims = {}, { key = ours.privateKey, header = {} } = {}) {
  const head = part({ alg: "RS256", kid: "k1", ...header });
  const body = part({ iss: ISSUER, aud: [AUD], exp: Math.floor(Date.now() / 1000) + 600, ...claims });
  return `${head}.${body}.${sign("RSA-SHA256", Buffer.from(`${head}.${body}`), key).toString("base64url")}`;
}

const home = { remote: "192.168.1.20", local: "192.168.1.10", headers: { host: "192.168.1.10:4400" } };
const here = { remote: "127.0.0.1", local: "127.0.0.1", headers: { host: "localhost:4400" } };
const straight = { remote: "100.64.0.7", local: "100.101.102.103", headers: { host: "100.101.102.103:4400" } };
const forwarder = { "x-forwarded-for": "100.64.0.7", "x-forwarded-proto": "https", "tailscale-user-login": "owner@example.com" };
const tailnetName = ["box", "a-tailnet", "ts", "net"].join(".");
const served = { remote: "127.0.0.1", local: "127.0.0.1", headers: { host: `${tailnetName}:8443`, ...forwarder } };
const tunnel = { "cf-connecting-ip": "203.0.113.5", "cf-ray": "abc", "x-forwarded-for": "203.0.113.5" };
const publicly = (jwt) => ({ remote: "127.0.0.1", local: "127.0.0.1", headers: { host: "control.example.com", ...tunnel, "cf-access-jwt-assertion": jwt } });
const plus = (way, headers) => ({ ...way, headers: { ...way.headers, ...headers } });
const without = (way, name) => ({ ...way, headers: Object.fromEntries(Object.entries(way.headers).filter(([key]) => key !== name)) });
const arriving = (way) => ({ headers: way.headers, socket: { remoteAddress: way.remote, localAddress: way.local } });
const settled = () => new Promise(setImmediate);

const open = [];

after(() => {
  for (const server of open) server.close();
});

async function control({ interfaces = WITH_PRIVATE, tailscale = up, access = { team: "crew", aud: AUD, readKeys: async () => KEYS }, word = "" } = {}) {
  const world = buildDemoHome(tempDir("mc-door-"));
  const said = [];
  const door = createDoor({ access, interfaces: () => interfaces, tailscale, say: (line) => said.push(line) });
  const server = createMissionControl({ home: world.home, claudeHome: world.claudeHome, token: word, door, applyDecisions: false, minFreeGb: 0.001 });
  let from = here;
  server.prependListener("connection", (socket) => Object.defineProperties(socket, { remoteAddress: { value: from.remote }, localAddress: { value: from.local } }));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  open.push(server);
  const ask = (way, path = "/api/overview", body) => {
    from = way;
    const headers = body === undefined ? way.headers : { ...way.headers, "content-type": "application/json" };
    return new Promise((resolve, reject) => {
      const sent = request({ host: "127.0.0.1", port: server.address().port, method: body === undefined ? "GET" : "POST", path, headers, agent: false }, (answer) => {
        let text = "";
        answer.on("data", (chunk) => (text += chunk));
        answer.on("end", () => resolve({ status: answer.statusCode, type: answer.headers["content-type"], text }));
      });
      sent.on("error", reject);
      sent.end(body === undefined ? undefined : JSON.stringify(body));
    });
  };
  return { world, said, door, ask };
}

const READS = ["/", "/icon.svg", "/api/overview", "/api/workforce", "/api/recent", "/api/agents", "/api/memory", "/api/limits", "/api/queue", "/api/apps/learn-japanese/tickets", "/api/apps/learn-japanese/tickets/LJA-5"];
const BUTTONS = [
  ["/login", { token: "open-sesame" }],
  ["/api/apps/learn-japanese/tickets/LJA-5/decision", { action: "restart", note: "again" }],
  ["/api/apps/learn-japanese/tickets/LJA-5/preview", {}],
  ["/api/apps/learn-japanese/preview/stop", {}],
  ["/api/limits", { name: "total", value: 0 }],
  ["/api/queue/pause", { names: ["all"] }],
  ["/api/queue/resume", { names: ["all"] }],
  ["/api/queue/up", { project: "learn-japanese", ticket: "LJA-2" }],
];

test("over the home network nothing is read and no button works", async () => {
  const { world, ask } = await control({ word: "open-sesame" });
  const word = plus(home, { authorization: "Bearer open-sesame", cookie: "mc=open-sesame" });
  for (const path of READS) assert.equal((await ask(word, path)).status, 403, path);
  for (const [path, body] of BUTTONS) assert.equal((await ask(word, path, body)).status, 403, path);
  assert.equal(existsSync(join(world.home, "learn-japanese", "decisions", "LJA-5.json")), false);
  assert.equal(existsSync(join(world.home, "workers", "limits.json")), false);
  assert.equal(existsSync(join(world.home, "workers", "queue.json")), false);
  const page = await ask(home, "/");
  assert.match(page.type, /text\/html/);
  assert.match(page.text, /does not open this way.*private network.*public address.*setup\/SETUP\.md/);
});

test("the private network, straight or over its HTTPS address, opens the page and works the buttons", async () => {
  const { world, ask } = await control({ access: {} });
  const six = { remote: "fd7a:115c:a1e0::7", local: "fd7a:115c:a1e0::1", headers: { host: "[fd7a:115c:a1e0::1]:4400" } };
  const mapped = { ...straight, remote: "::ffff:100.64.0.7", local: "::ffff:100.101.102.103" };
  for (const way of [straight, six, mapped, plus(straight, { host: "box:4400" }), plus(straight, { host: `${tailnetName}:4400` }), served]) {
    for (const path of ["/", "/api/overview"]) assert.equal((await ask(way, path)).status, 200, `${way.headers.host} ${path}`);
  }
  assert.equal((await ask(served, "/api/apps/learn-japanese/tickets/LJA-5/decision", { action: "restart" })).status, 202);
  assert.equal(existsSync(join(world.home, "learn-japanese", "decisions", "LJA-5.json")), true);
});

test("the public address opens only with a sign-in the team signed, for this application and still valid", async () => {
  const { ask, said } = await control();
  assert.equal((await ask(publicly(token()), "/")).status, 200);
  assert.equal((await ask(publicly(token({ aud: AUD })))).status, 200);

  const [head, , signature] = token().split(".");
  const unsigned = `${part({ alg: "none", kid: "k1" })}.${token().split(".")[1]}.`;
  const shared = `${part({ alg: "HS256", kid: "k1" })}.${token().split(".")[1]}`;
  const refused = {
    "made up": "made.up.token",
    empty: "",
    unsigned,
    "signed with the public key as a password": `${shared}.${createHmac("sha256", ours.publicKey.export({ type: "spki", format: "pem" })).update(shared).digest("base64url")}`,
    "signed by somebody else": token({}, { key: theirs.privateKey }),
    "changed after signing": `${head}.${part({ iss: ISSUER, aud: [AUD], exp: 4_000_000_000 })}.${signature}`,
    "for another application": token({ aud: ["another"] }),
    "from another team": token({ iss: "https://others.cloudflareaccess.com" }),
    "run out": token({ exp: Math.floor(Date.now() / 1000) - 1 }),
    "without an end": token({ exp: undefined }),
    "with an unknown key": token({}, { header: { kid: "k9" } }),
  };
  for (const [name, jwt] of Object.entries(refused)) assert.equal((await ask(publicly(jwt))).status, 403, name);
  assert.equal(said.length, new Set(said).size, "each reason is said once, however often it happens");
  assert.ok(said.length > 0 && said.every((line) => line.startsWith("mission control refused a sign-in at the public address: ")));
  assert.equal((await ask(without(publicly(token()), "cf-access-jwt-assertion"))).status, 403, "the tunnel without a sign-in");
});

test("a request that only claims a way in is refused", async () => {
  const { ask } = await control();
  const claims = {
    "home network claiming the HTTPS forwarder": plus(home, forwarder),
    "home network claiming a sign-in": plus(home, { "cf-access-jwt-assertion": token({}, { key: theirs.privateKey }) }),
    "a real sign-in sent straight to the port": plus(home, { "cf-access-jwt-assertion": token() }),
    "an address that only begins like this machine's": { ...here, remote: "::1:203:405" },
    "the public tunnel naming a private source": plus(served, { "cf-ray": "abc" }),
    "home network claiming to be this machine": plus(home, { host: "localhost:4400", "x-forwarded-for": "127.0.0.1" }),
    "home network reaching for the private address": { remote: "192.168.1.20", local: "100.101.102.103", headers: straight.headers },
    "private-looking addresses on the home network's own card": { remote: "100.64.0.7", local: "192.168.1.10", headers: straight.headers },
    "another forwarder on the private network": plus(straight, { "x-forwarded-for": "203.0.113.5" }),
    "the public side of the HTTPS forwarder": plus(served, { "tailscale-funnel-request": "?1" }),
    "a forwarder on this machine that names nobody": without(served, "tailscale-user-login"),
    "a forwarder on this machine that names no source": without(served, "x-forwarded-for"),
    "a forwarder on this machine that adds a home network source": plus(served, { "x-forwarded-for": "100.64.0.7, 192.168.1.20" }),
    "the public tunnel claiming the HTTPS forwarder": plus(served, tunnel),
    "a web page that points its own name at this machine": plus(here, { host: "evil.example:4400" }),
    "a web page that points its own name at the private address": plus(straight, { host: "evil.example:4400" }),
    "such a page writing the HTTPS forwarder's headers itself": plus(served, { host: "evil.example:4400" }),
  };
  for (const [name, way] of Object.entries(claims)) assert.equal((await ask(way)).status, 403, name);
});

test("a home network that uses the private network's addresses gets no way in with them", async () => {
  const { ask } = await control({ interfaces: { ...WITH_PRIVATE, en0: [{ address: "100.70.0.2" }] }, access: {} });
  assert.equal((await ask({ ...straight, remote: "100.70.0.9" })).status, 403);
  assert.equal((await ask(served)).status, 200, "the HTTPS address still opens");
});

test("this machine's own programs reach it, by name or number", async () => {
  const { ask } = await control({ interfaces: HOME_ONLY, access: {} });
  for (const host of ["localhost:4400", "127.0.0.1:4400", "[::1]:4400"]) assert.equal((await ask(plus(here, { host }))).status, 200, host);
  assert.equal((await ask({ remote: "::1", local: "::1", headers: { host: "[::1]:4400" } })).status, 200);
});

test("with neither way set up the start says what to do, and nothing opens to everybody", async () => {
  const { ask, door } = await control({ interfaces: HOME_ONLY, tailscale: signedOut, access: {} });
  assert.match(await door.words(), /on this machine only\..*Tailscale.*ACHENTIC_MC_ACCESS_TEAM and ACHENTIC_MC_ACCESS_AUD.*setup\/SETUP\.md/);
  for (const way of [home, straight, served, publicly(token())]) assert.equal((await ask(way)).status, 403, way.headers.host);
});

test("the start says which ways are open, and when the public one is only half set up", async () => {
  const words = (access, tailscale = signedOut) => createDoor({ access, tailscale }).words();
  assert.equal(await words({}, up), "mission control opens on this machine, and over the private network (Tailscale).");
  assert.equal(await words({ team: "https://crew.cloudflareaccess.com/", aud: AUD }), "mission control opens on this machine, and over the public address with its sign-in (Cloudflare Access). The private network is closed: Tailscale is not connected.");
  assert.match(await words({ team: "crew" }), /on this machine only\..*not set up yet.*Both are needed/);
  assert.match(await words({ team: "evil.example/x", aud: AUD }), /on this machine only/);
  assert.match(await words({ team: "Crew", aud: AUD }), /over the public address/);
});

test("the team's keys are asked for at its own address, kept, and not again for every unknown key", async () => {
  const asked = [];
  let clock = Date.now();
  let fails = true;
  let published = KEYS;
  const readKeys = async (url) => {
    asked.push(url);
    if (fails) throw new Error("offline");
    return published;
  };
  const door = createDoor({ access: { team: "Crew", aud: AUD, readKeys }, now: () => clock, say: () => {} });
  const admits = (jwt) => door.admits({ headers: publicly(jwt).headers, socket: { remoteAddress: "127.0.0.1" } });
  assert.equal(await admits(token()), false);
  fails = false;
  assert.equal(await admits(token()), false, "not asked again at once");
  clock += 61_000;
  assert.deepEqual(await Promise.all([admits(token()), admits(token()), admits(token())]), [true, true, true]);
  assert.equal(await admits(token({}, { header: { kid: "k9" } })), false);
  assert.deepEqual(asked, Array(2).fill(`${ISSUER}/cdn-cgi/access/certs`));
  published = [];
  clock += 60 * 60_000;
  assert.equal(await admits(token()), false, "a key the team has withdrawn stops working within the hour");
  assert.equal(asked.length, 3);
});

test("a computer that still runs the old reporter is refused, and nothing is written down about it", async () => {
  const { ask, said, world } = await control();
  const report = { platform: "win32", sessions: [] };
  const log = join(world.home, "learn-japanese", "orchestrator.log");
  const before = readFileSync(log, "utf8");
  for (let n = 0; n < 3; n += 1) {
    assert.equal((await ask(home, "/api/machines/pc", report)).status, 403);
    assert.equal((await ask(straight, "/api/machines/pc", report)).status, 404);
  }
  assert.deepEqual(said, []);
  assert.equal(readFileSync(log, "utf8"), before);
});

test("the private network opens only at an address Tailscale itself reports, to a caller from that network", async () => {
  const admits = (tailscale, way = straight) => createDoor({ interfaces: () => HOME_ONLY, tailscale }).admits(arriving(way));
  assert.equal(await admits(up), true);
  assert.equal(await admits(up, { ...straight, remote: home.remote }), false, "from the home network");
  assert.equal(await admits(async () => connected(["100.64.0.99"])), false, "Tailscale reports another address");
  assert.equal(await admits(stopped), false, "Tailscale is not connected");
});

test("a network card counts for what Tailscale says about its address, whatever the card is called", async () => {
  const reported = "100.64.0.1";
  const other = "100.64.0.2";
  const admits = (cards, local) => createDoor({ interfaces: () => cards, tailscale: async () => connected([reported]) }).admits(arriving({ ...straight, local }));
  for (const name of ["utun9", "tailscale0", "en0", "wg0"]) {
    assert.equal(await admits({ [name]: [{ address: reported }] }, reported), true, name);
    assert.equal(await admits({ [name]: [{ address: other }] }, other), false, name);
    assert.equal(await admits({ utun4: [{ address: reported }], [name]: [{ address: other }] }, other), false, name);
  }
});

test("the HTTPS address opens only while Tailscale is connected", async () => {
  for (const [tailscale, status] of [[up, 200], [stopped, 403], [signedOut, 403]]) {
    const { ask } = await control({ tailscale, access: {} });
    assert.equal((await ask(served)).status, status);
  }
});

test("without Tailscale's confirmation only the private network closes, it says why once, and it opens again within a minute", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const aMinute = async () => {
    t.mock.timers.tick(60_000);
    await settled();
  };
  for (const [broken, why] of [[absent, "Tailscale is not installed"], [stopped, "Tailscale is not connected"], [silent, "Tailscale gives no answer"]]) {
    let tailscale = broken;
    const said = [];
    const door = createDoor({ access: { team: "crew", aud: AUD, readKeys: async () => KEYS }, interfaces: () => WITH_PRIVATE, tailscale: () => tailscale(), say: (line) => said.push(line) });
    const admitted = () => Promise.all([straight, served, here, publicly(token())].map((way) => door.admits(arriving(way))));
    assert.deepEqual(await admitted(), [false, false, true, true], why);
    assert.equal((await door.words()).split(why).length, 2, why);
    await aMinute();
    assert.deepEqual(said, [], why);
    tailscale = up;
    await aMinute();
    assert.deepEqual(await admitted(), [true, true, true, true], why);
    await aMinute();
    assert.deepEqual(said.splice(0), ["mission control opens over the private network again"]);
    tailscale = broken;
    await aMinute();
    await aMinute();
    assert.deepEqual(await admitted(), [false, false, true, true], why);
    assert.deepEqual(said, [`mission control closed the private network: ${why}`]);
  }
});

test("only the first request over the private network waits for Tailscale", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let asked = 0;
  let answer;
  const tailscale = () => {
    asked += 1;
    return new Promise((resolve) => (answer = resolve));
  };
  const door = createDoor({ access: { team: "crew", aud: AUD, readKeys: async () => KEYS }, interfaces: () => WITH_PRIVATE, tailscale });
  const admits = (way) => door.admits(arriving(way));
  assert.deepEqual([await admits(here), await admits(publicly(token())), await admits(home), asked], [true, true, false, 0]);
  let first;
  const waiting = (async () => (first = await admits(straight)))();
  await settled();
  assert.equal(first, undefined);
  answer(connected());
  await waiting;
  assert.equal(first, true);
  for (let minute = 0; minute < 2; minute += 1) {
    t.mock.timers.tick(60_000);
    await settled();
    assert.deepEqual([await admits(straight), await admits(served), asked], [true, true, 2]);
  }
});

function program(body) {
  const path = join(tempDir("mc-tailscale-"), "tailscale");
  writeFileSync(path, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return path;
}

test("Tailscale's program is looked for in each place until one gives an answer that can be read", async () => {
  const missing = join(tempDir("mc-tailscale-"), "tailscale");
  const wordy = program('echo "Tailscale cannot be used from here."');
  const working = program(`echo "$TAILSCALE_BE_CLI $*" > "$0.asked"\necho '{"BackendState":"Running"}'`);
  assert.equal(await askTailscale([missing]), undefined);
  assert.deepEqual(await askTailscale([missing, wordy, working]), { BackendState: "Running" });
  assert.equal(readFileSync(`${working}.asked`, "utf8"), "1 status --json --peers=false\n");
  await assert.rejects(askTailscale([missing, wordy, program("exit 1")]));
});

test("a Tailscale program that hangs is cut off, and no other place is tried", async () => {
  await assert.rejects(askTailscale([program("exec sleep 30"), program("echo '{}'")], 200), { killed: true });
});

test("the started server says who can open it", async () => {
  const server = fileURLToPath(new URL("../server.mjs", import.meta.url));
  const env = { ...process.env, ACHENTIC_HOME: tempDir("mc-door-start-"), CLAUDE_CONFIG_DIR: tempDir("mc-door-claude-"), ACHENTIC_MC_HOST: "127.0.0.1", ACHENTIC_MC_PORT: "0", ACHENTIC_MC_ACCESS_TEAM: "crew", ACHENTIC_MC_ACCESS_AUD: AUD };
  const child = spawn(process.execPath, [server], { env, stdio: ["ignore", "pipe", "inherit"] });
  try {
    const out = await new Promise((resolve, reject) => {
      let text = "";
      child.stdout.on("data", (chunk) => {
        text += chunk;
        if (text.split("\n").length > 2) resolve(text);
      });
      child.once("exit", () => reject(new Error(`the server stopped: ${text}`)));
    });
    assert.match(out, /\nmission control opens on this machine, and over .*Cloudflare Access/);
  } finally {
    child.kill();
  }
});
