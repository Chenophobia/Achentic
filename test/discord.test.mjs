import assert from "node:assert/strict";
import test from "node:test";
import { createAlerts } from "../src/alerts.mjs";
import { createDiscordBot } from "../src/discord.mjs";
import { until, workshop } from "./support.mjs";

async function discord(t) {
  const shop = workshop(t);
  const sent = [], sockets = [], logs = [];
  let denyPost = false, lostBotReplies = 0, offline = false, duplicate = false, lostWebhook = false, webhookStatus = 200;
  const botCards = [], webhookCards = [];
  let routing;
  const response = (data, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => data });
  const fetcher = async (url, { method, body, signal }, generation) => {
    const data = body && JSON.parse(body);
    sent.push({ url, method, data, generation });
    if (url.endsWith("/gateway/bot")) return response({ url: "wss://gateway.discord.gg", session_start_limit: { remaining: 100 } });
    if (url === "local webhook") {
      if (routing === "held" && method === "GET") return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
      if (routing === "offline" || (routing === "lookup timeout" && method === "GET")) {
        if (method === "POST") {
          routing = undefined;
          throw new Error("Could not connect", { cause: { code: "ECONNREFUSED" } });
        }
        throw new DOMException("Timed out", "TimeoutError");
      }
      if (method === "POST") {
        if (webhookStatus !== 200) return response({}, webhookStatus);
        webhookCards.push(data);
        if (lostWebhook) {
          const held = lostWebhook === "held";
          lostWebhook = false;
          if (held) return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
          throw new DOMException("Reply lost", "TimeoutError");
        }
      }
      return response({ channel_id: "22", id: "55" });
    }
    if (url.endsWith("/channels/22/messages") && method === "POST") {
      if (offline) throw new DOMException("Timed out", "TimeoutError");
      if (denyPost) return response({}, 403);
      const existing = !duplicate && botCards.find(({ nonce }) => nonce === data.nonce);
      const card = existing || { ...data, id: String(88 + botCards.length), author: { id: "33" } };
      if (!existing) botCards.push(card);
      if (lostBotReplies > 0) {
        lostBotReplies -= 1;
        throw new DOMException("Reply lost", "TimeoutError");
      }
      return response(card);
    }
    if (url.endsWith("?wait=true")) return response({ id: "77" });
    return response({});
  };
  class Socket extends EventTarget {
    readyState = 1;
    frames = [];
    constructor(url) {
      super();
      this.url = url;
      sockets.push(this);
    }
    send(frame) { this.frames.push(JSON.parse(frame)); }
    close() {
      this.readyState = 3;
      this.dispatchEvent(new Event("close"));
    }
    receive(op, d, t) {
      this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ op, d, t, s: 7 }) }));
    }
  }
  let hub, bot;
  const env = { ACHENTIC_DISCORD_WEBHOOK_URL_APP: "local webhook", ACHENTIC_DISCORD_BOT_TOKEN: ["stand", "in"].join("-"), ACHENTIC_DISCORD_OWNER_ID: "11" };
  const alerts = createAlerts({ env, fetcher, viaBot: (...args) => bot.send(...args) });
  function start() {
    const generation = sockets.length;
    hub = shop.open({ alerts, onChange: () => bot.update() });
    bot = createDiscordBot({
      env, hub, log: (line) => logs.push(line), fetcher: (url, options) => fetcher(url, options, generation), Socket,
    });
  }
  t.after(() => bot.stop());
  start();
  const hello = (socket) => socket.receive(10, { heartbeat_interval: 60_000 });
  const ready = (socket) => socket.receive(0, { session_id: "session", resume_gateway_url: "wss://resume.discord.gg", user: { id: "33" } }, "READY");
  await until(() => sockets[0]);
  hello(sockets[0]);
  ready(sockets[0]);
  const card = (one) => until(() => one.discord?.find((item) => item.message));
  let eventId = 0;
  async function press(card, id, { person = "11", author = "33", message = card.message, components } = {}) {
    const pressId = String(++eventId);
    sockets.at(-1).receive(0, {
      id: pressId, token: "interaction", application_id: "33", channel_id: card.channel, type: 3,
      member: { user: { id: person } }, message: { id: message, author: { id: author }, components },
      data: { component_type: 2, custom_id: id },
    }, "INTERACTION_CREATE");
    return (await until(() => sent.find(({ url }) => url.endsWith(`/interactions/${pressId}/interaction/callback`)))).data;
  }
  return {
    get hub() { return hub; }, shop, sent, sockets, hello, ready, card, press, botCards, webhookCards, logs,
    restart() { bot.stop(); start(); },
    refused() { denyPost = true; },
    lostAnswer(extraCopy = false, replies = 1) { lostBotReplies = replies; duplicate = extraCopy; },
    loseWebhookReply(held) { lostWebhook = held ? "held" : true; },
    offline(value) { offline = value; },
    routing(value) { routing = value; },
    webhookStatus(value) { webhookStatus = value; },
  };
}

for (const status of [500, 502]) {
  test(`a webhook returning ${status} is retried after restart`, async (t) => {
    const fake = await discord(t);
    const posts = () => fake.sent.filter(({ url, method }) => url === "local webhook" && method === "POST");
    fake.routing("lookup timeout");
    fake.webhookStatus(status);
    fake.hub.add({ project: "app", text: "an idea", idea: true });
    const pending = await until(() => Object.values(fake.hub.store.discord.value).find(({ next }) => next), "a scheduled retry", 3500);
    assert.equal(posts().length, 3);
    assert.equal(fake.webhookCards.length, 0);
    fake.restart();
    const socket = await until(() => fake.sockets[1]);
    fake.webhookStatus(200);
    fake.hello(socket);
    fake.ready(socket);
    assert.equal(Object.values(fake.hub.store.discord.value)[0].next, pending.next);
    await until(() => !Object.keys(fake.hub.store.discord.value).length, "the webhook confirms delivery", 7500);
    assert.equal(posts().length, 4);
    assert.equal(fake.webhookCards.length, 1);
  });
}

test("a permanent webhook refusal and a day-old alert finish with a log entry", async (t) => {
  const fake = await discord(t);
  fake.routing("lookup timeout");
  fake.webhookStatus(403);
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  await until(() => fake.logs.some((line) => line.includes(idea.id) && line.includes("403")));
  const count = fake.sent.filter(({ method }) => method === "POST").length;
  assert.equal(count, 1);
  const outbox = fake.hub.store.discord;
  const stamp = new Date(Date.now() - 86_400_001).toISOString();
  outbox.value[stamp] = { stamp, setting: "ACHENTIC_DISCORD_WEBHOOK_URL_APP", payload: {} };
  outbox.save();
  fake.restart();
  const socket = await until(() => fake.sockets[1]);
  fake.hello(socket);
  fake.ready(socket);
  await until(() => fake.logs.some((line) => line.includes(stamp) && line.includes("expired")));
  assert.deepEqual(fake.hub.store.discord.value, {});
  assert.equal(fake.sent.filter(({ method }) => method === "POST").length, count);
});

test("only the owner's press on a bot card counts, and a decision counts once", async (t) => {
  const fake = await discord(t);
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  const card = await fake.card(idea);
  const yes = card.buttons[0].id;
  const cardPost = fake.sent.find(({ url, method }) => url.endsWith("/channels/22/messages") && method === "POST");
  assert.equal(cardPost.data.embeds[0].title, "Waits for your yes: an idea");
  assert.deepEqual(cardPost.data.components[0].components.map(({ label }) => label), ["Yes", "No"]);
  for (const press of [{ person: "99" }, { author: "99" }, { message: "99" }]) {
    const answer = await fake.press(card, yes, press);
    assert.equal(answer.type, 4);
    assert.equal(answer.data.flags, 64);
    assert.equal(idea.status, "idea");
  }
  assert.equal((await fake.press(card, yes)).type, 6);
  await fake.press(card, yes);
  const edit = await until(() => fake.sent.find(({ method }) => method === "PATCH"));
  assert.deepEqual(edit.data.components, []);
  assert.match(edit.data.content, /\*\*Yes\*\* · <t:\d+:F>/);
  assert.equal(idea.status, "queued");
  assert.deepEqual(idea.steps.filter(({ what }) => what === "Said yes").map(({ from }) => from), ["Discord"]);
});

test("a stopped request needs confirmation to drop and old cards expire across restarts", async (t) => {
  const fake = await discord(t);
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  const old = await fake.card(idea);
  const one = fake.hub.add({ project: "app", text: "a request" });
  const { request } = fake.hub.claim("mac-mini", { ai: "claude" });
  assert.equal(request.id, one.id);
  await fake.hub.report("mac-mini", { request: one.id, claim: request.claim, kind: "stuck", reason: "a problem" });
  const card = await fake.card(one);
  const drop = card.buttons[1].id;
  assert.equal((await fake.press(card, drop)).type, 6);
  const prompt = await until(() => fake.sent.find(({ url }) => url.endsWith("?wait=true")));
  const confirm = prompt.data.components[0].components[0].custom_id;
  assert.equal(prompt.data.flags, 64);
  assert.equal(one.status, "stopped");
  assert.equal((await fake.press(card, confirm, { person: "99", message: "77" })).type, 4);
  assert.equal(one.status, "stopped");
  assert.equal((await fake.press(card, confirm, { message: "77" })).type, 6);
  await until(() => one.status === "dropped");
  fake.shop.open().change(idea.id, "yes");
  fake.restart();
  const socket = await until(() => fake.sockets[1]);
  fake.hello(socket);
  fake.ready(socket);
  await until(() => fake.sent.find(({ url, method }) => method === "PATCH" && url.endsWith(`/messages/${old.message}`)));
  assert.equal((await fake.press(old, old.buttons[1].id)).type, 4);
  assert.equal(fake.hub.request(idea.id).status, "queued");
});

test("a refused bot send falls back once and a lost Gateway connection resumes", async (t) => {
  const fake = await discord(t);
  fake.refused();
  fake.hub.add({ project: "app", text: "an idea", idea: true });
  await until(() => fake.sent.find(({ url, method }) => url === "local webhook" && method === "POST"));
  assert.equal(fake.sent.filter(({ url, method }) => url.endsWith("/channels/22/messages") && method === "POST").length, 3);
  assert.equal(fake.webhookCards[0].embeds[0].title, "Waits for your yes: an idea");
  fake.sockets[0].close();
  const socket = await until(() => fake.sockets[1]);
  fake.hello(socket);
  assert.equal(socket.url, "wss://resume.discord.gg/?v=10&encoding=json");
  assert.deepEqual(socket.frames.map(({ op }) => op), [6]);
  assert.equal(socket.frames[0].d.seq, 7);
});

test("a bot message whose first two replies were lost is kept without sending a webhook copy", async (t) => {
  const fake = await discord(t);
  fake.lostAnswer(false, 2);
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  assert.equal((await fake.card(idea)).message, "88");
  const posts = fake.sent.filter(({ url, method }) => url.endsWith("/channels/22/messages") && method === "POST");
  assert.equal(posts.length, 3);
  assert.ok(posts.every(({ data }) => data.enforce_nonce && data.nonce === posts[0].data.nonce));
  assert.equal(fake.botCards.length, 1);
  assert.equal(fake.sent.filter(({ url, method }) => url === "local webhook" && method === "POST").length, 0);
});

test("three lost bot replies fall back and the bot copy can still decide", async (t) => {
  const fake = await discord(t);
  fake.lostAnswer(false, 3);
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  await until(() => fake.webhookCards.length === 1);
  const [copy] = fake.botCards;
  const [card] = idea.discord;
  const press = { message: copy.id, components: copy.components };
  assert.equal((await fake.press(card, card.buttons[0].id, press)).type, 6);
  assert.equal((await fake.press(card, card.buttons[1].id, press)).type, 4);
  await until(() => fake.sent.some(({ url, method }) => method === "PATCH" && url.endsWith(`/messages/${copy.id}`)));
  assert.equal(idea.status, "queued");
});

test("mission control removes known buttons while another alert is still sending", async (t) => {
  const fake = await discord(t);
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  const { message } = await fake.card(idea);
  fake.routing("lookup timeout");
  fake.loseWebhookReply(true);
  const blocked = fake.hub.add({ project: "app", text: "another idea", idea: true });
  await until(() => fake.webhookCards.length === 1);
  fake.hub.change(idea.id, "yes");
  const edit = await until(() => fake.sent.find(({ method, url }) => method === "PATCH" && url.endsWith(`/messages/${message}`)), "the answered card is updated", 1000);
  assert.deepEqual(edit.data.components, []);
  assert.ok(Object.values(fake.hub.store.discord.value).some(({ request }) => request === blocked.id));
});

test("a delayed card cannot decide a later stop of the same request", async (t) => {
  const fake = await discord(t);
  fake.routing("lookup timeout");
  fake.loseWebhookReply(true);
  fake.hub.add({ project: "app", text: "an unrelated idea", idea: true });
  await until(() => fake.webhookCards.length === 1);
  fake.routing(undefined);

  const one = fake.hub.add({ project: "app", text: "a request" });
  const stop = async (reason) => {
    const { request } = fake.hub.claim("mac-mini", { ai: "claude" });
    await fake.hub.report("mac-mini", { request: one.id, claim: request.claim, kind: "stuck", reason });
  };
  await stop("first stop");
  const old = one.discord?.[0];
  fake.hub.change(one.id, "again");
  await stop("second stop");

  fake.restart();
  const socket = await until(() => fake.sockets[1]);
  fake.hello(socket);
  fake.ready(socket);
  await until(() => fake.botCards.length === 2, "both stop cards are sent", 3500);
  const [first, second] = fake.botCards;
  assert.equal(first.components, undefined);
  assert.match(first.content, /Try again/);
  assert.deepEqual(second.components[0].components.map(({ label }) => label), ["Try again", "Drop it"]);
  const current = fake.hub.request(one.id);
  const active = await until(() => current.discord?.find(({ message }) => message === second.id), "the second card is recorded");
  const denied = await fake.press(active, old.buttons[1].id, { message: first.id });
  assert.equal(denied.type, 4);
  assert.match(denied.data.content, /already been answered/);
  assert.equal(current.status, "stopped");
  assert.equal(current.stopReason, "second stop");
  assert.equal((await fake.press(active, active.buttons[0].id)).type, 6);
  await until(() => current.status === "queued");
});

test("a bot copy with no delivery reply reports a decision made in mission control", async (t) => {
  const fake = await discord(t);
  fake.lostAnswer(false, 3);
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  await until(() => fake.webhookCards.length === 1);
  const [copy] = fake.botCards;
  const [card] = idea.discord;
  fake.hub.change(idea.id, "yes");
  const answer = await fake.press(card, card.buttons[1].id, { message: copy.id, components: copy.components });
  assert.equal(answer.type, 4);
  assert.equal(answer.data.flags, 64);
  assert.match(answer.data.content, /already been answered/);
  assert.equal(idea.status, "queued");
});

test("a bot alert retries with the same nonce after restart during delivery", async (t) => {
  const fake = await discord(t);
  const botPost = (instance) => fake.sent.find(({ url, method, generation }) => generation === instance && method === "POST" && url.endsWith("/channels/22/messages"));
  const webhookPosts = () => fake.sent.filter(({ url, method }) => url === "local webhook" && method === "POST");
  fake.offline(true);
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  await until(() => botPost(0));
  assert.equal(webhookPosts().length, 0);
  fake.restart();
  const socket = await until(() => fake.sockets[1]);
  fake.hello(socket);
  fake.ready(socket);
  await until(() => botPost(1));
  fake.offline(false);
  await fake.card(fake.hub.request(idea.id));
  assert.equal(webhookPosts().length, 0);
  assert.equal(fake.hub.request(idea.id).status, "idea");
  assert.equal(botPost(0).data.nonce, botPost(1).data.nonce);
});

test("either bot copy can decide once after a lost reply and both copies are updated", async (t) => {
  const fake = await discord(t);
  fake.lostAnswer(true);
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  const card = await fake.card(idea);
  const [first, second] = fake.botCards;
  assert.equal(first.nonce, second.nonce);
  assert.equal((await fake.press(card, card.buttons[0].id, { message: first.id, components: first.components })).type, 6);
  assert.equal((await fake.press(card, card.buttons[1].id, { message: second.id, components: second.components })).type, 4);
  for (const { id } of fake.botCards) {
    const edit = await until(() => fake.sent.find(({ url, method }) => method === "PATCH" && url.endsWith(`/messages/${id}`)));
    assert.deepEqual(edit.data.components, []);
    assert.match(edit.data.content, /Yes/);
  }
  assert.equal(idea.status, "queued");
  assert.equal(idea.steps.filter(({ what }) => what === "Said yes").length, 1);
});

for (const restart of [false, true]) {
  test(`a lost webhook reply is retried ${restart ? "after restart" : "while running"}`, async (t) => {
    const fake = await discord(t);
    fake.routing("lookup timeout");
    fake.loseWebhookReply(restart);
    fake.hub.add({ project: "app", text: "an idea", idea: true });
    await until(() => fake.webhookCards.length >= 1, "the first webhook delivery", 3000);
    fake.routing(undefined);
    if (restart) {
      fake.restart();
      const socket = await until(() => fake.sockets[1]);
      fake.hello(socket);
      fake.ready(socket);
    }
    await until(() => !Object.keys(fake.hub.store.discord.value).length, "the retry confirms delivery", 3500);
    assert.equal(fake.webhookCards.length, 2);
    assert.equal(fake.botCards.length, 0);
    assert.ok(!fake.sent.some(({ url }) => url.includes("/channels/22/messages?")));
  });
}

test("a restart during channel lookup keeps the card queued for delivery", async (t) => {
  const fake = await discord(t);
  fake.routing("held");
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  await until(() => fake.sent.some(({ url, method }) => url === "local webhook" && method === "GET"));
  fake.restart();
  const socket = await until(() => fake.sockets[1]);
  fake.routing(undefined);
  fake.hello(socket);
  fake.ready(socket);
  const reloaded = fake.hub.request(idea.id);
  await until(() => reloaded.discord?.some(({ message }) => message), "the bot card", 3000);
  assert.equal(reloaded.status, "idea");
  assert.equal(fake.sent.filter(({ method }) => method === "POST").length, 1);
});

test("an alert retries after channel lookup times out and webhook cannot connect", async (t) => {
  const fake = await discord(t);
  fake.routing("offline");
  const idea = fake.hub.add({ project: "app", text: "an idea", idea: true });
  const posts = () => fake.sent.filter(({ url, method }) => url === "local webhook" && method === "POST");
  await until(() => posts().length === 2, "the webhook retry", 7000);
  assert.equal(fake.hub.request(idea.id).status, "idea");
  assert.deepEqual(posts()[0].data, posts()[1].data);
  assert.equal(fake.sent.filter(({ method }) => method === "POST").length, 2);
});
