import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { sendWebhook } from "./alerts.mjs";

const API = "https://discord.com/api/v10";
const MINUTE = 60_000;
const IDENTIFY_MS = 90_000;
const NOT_CONNECTED = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"]);
const snowflake = (id) => typeof id === "string" && /^\d{1,20}$/.test(id);
const row = (buttons) => [{ type: 1, components: buttons.map(({ id, label, style }) => ({ type: 2, custom_id: id, label, style })) }];
const button = (action, label, style) => ({ id: randomUUID(), action, label, style });
const decided = ({ label, at }) => `**${label}** · <t:${Math.floor(at / 1000)}:F>`;
const messagePath = (channel, id) => `/channels/${channel}/messages${id ? `/${id}` : ""}`;

function gatewayURL(address) {
  const url = new URL(address);
  if (url.protocol !== "wss:" || !url.hostname.endsWith(".discord.gg") || url.username || url.password) throw new Error("Invalid Discord Gateway address");
  url.search = "?v=10&encoding=json";
  return url.href;
}

function gateway({ api, token, Socket, ready, disconnected, interaction, log }) {
  let socket, reconnect, heartbeat, handshake, session, seq, nextIdentify = 0, failures = 0, closed = false;

  function retry(delay = 0) {
    if (closed) return;
    const backoff = Math.min(5 * MINUTE, 1000 * 2 ** Math.min(failures++, 9));
    reconnect = setTimeout(connect, Math.max(delay, backoff)).unref();
  }

  async function connect() {
    let url = session?.url;
    try {
      if (!url) {
        if (nextIdentify > Date.now()) return retry(nextIdentify - Date.now());
        const info = await (await api("/gateway/bot"))?.json();
        if (!info?.session_start_limit) return retry();
        const { remaining, reset_after } = info.session_start_limit;
        if (remaining < 2) return retry(reset_after);
        url = gatewayURL(info.url);
      }
      if (closed) return;
      socket = new Socket(url);
    } catch {
      return retry();
    }

    const here = socket;
    let acknowledged = true;
    let hello = false;
    const send = (op, d) => { if (here.readyState === 1) here.send(JSON.stringify({ op, d })); };
    const renew = () => { if (here.readyState < 2) here.close(4000); };
    const beat = () => {
      acknowledged = false;
      send(1, seq ?? null);
    };
    handshake = setTimeout(renew, 30_000).unref();
    here.addEventListener("message", ({ data }) => {
      if (closed || socket !== here) return;
      try {
        const { op, t, s, d } = JSON.parse(data);
        if (op === 10 && !hello) {
          hello = true;
          heartbeat = setTimeout(() => {
            beat();
            heartbeat = setInterval(() => acknowledged ? beat() : renew(), d.heartbeat_interval).unref();
          }, d.heartbeat_interval * Math.random()).unref();
          if (session) send(6, { token, session_id: session.id, seq });
          else {
            nextIdentify = Date.now() + IDENTIFY_MS;
            send(2, { token, intents: 0, properties: { os: process.platform, browser: "Achentic", device: "Achentic" } });
          }
        }
        if (op === 1) beat();
        if (op === 11) acknowledged = true;
        if (op === 7 || op === 9) {
          if (op === 9 && !d) session = undefined;
          renew();
        }
        if (op !== 0) return;
        seq = s;
        if (t === "READY") session = { id: d.session_id, url: gatewayURL(d.resume_gateway_url), user: d.user.id };
        if ((t === "READY" || t === "RESUMED") && session) {
          clearTimeout(handshake);
          failures = 0;
          ready(session.user);
        }
        if (t === "INTERACTION_CREATE" && session) interaction(d, session.user);
      } catch {
        renew();
      }
    });
    here.addEventListener("error", renew);
    here.addEventListener("close", ({ code }) => {
      clearTimeout(handshake);
      clearTimeout(heartbeat);
      disconnected();
      if (code === 4007 || code === 4009) session = undefined;
      if ([4004, 4010, 4011, 4012, 4013, 4014].includes(code)) {
        log(`Discord Gateway closed (${code})`);
        return;
      }
      retry();
    });
  }

  void connect();
  return () => {
    closed = true;
    clearTimeout(reconnect);
    clearTimeout(handshake);
    clearTimeout(heartbeat);
    socket?.close();
  };
}

export function createDiscordBot({ env, hub, log = () => {}, fetcher = fetch, Socket = WebSocket }) {
  const token = env.ACHENTIC_DISCORD_BOT_TOKEN;
  const owner = env.ACHENTIC_DISCORD_OWNER_ID;
  if (!token || !snowflake(owner)) return;

  const lifetime = new AbortController();
  const { discord: outbox } = hub.store;
  const inFlight = new Set();
  const confirmations = new Map();
  let user, updating, updateTimer;
  let lastStamp = Math.max(0, ...Object.values(outbox.value).map(({ stamp }) => Date.parse(stamp)));
  const logFailure = () => log("Discord could not finish that operation");
  const stopped = () => lifetime.signal.aborted;
  const save = (one) => hub.store.save(one);
  const forget = (one, card) => {
    one.discord = one.discord.filter((other) => other !== card);
    if (!one.discord.length) delete one.discord;
    save(one);
  };

  function call(url, { method = "GET", data, auth = false, timeout = 4000 } = {}) {
    const headers = {};
    if (auth) headers.authorization = `Bot ${token}`;
    if (data) headers["content-type"] = "application/json";
    return fetcher(url, { method, headers, body: data && JSON.stringify(data), redirect: "error", signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(timeout)]) })
      .catch((error) => NOT_CONNECTED.has(error.cause?.code) ? { ok: false, status: 503, notSent: true } : undefined);
  }
  const api = (path, options) => call(API + path, { ...options, auth: true });

  async function findMessage(channel, author, stamp, webhookId) {
    const after = BigInt(Date.parse(stamp) - 1420070400000 - 1000) << 22n;
    const response = await api(`${messagePath(channel)}?after=${after}&limit=100`);
    if (!response?.ok) return;
    const messages = await response.json().catch(() => undefined);
    if (!Array.isArray(messages)) return;
    const found = messages.find((message) => (message.webhook_id ? message.webhook_id === webhookId : message.author?.id === author) &&
      message.embeds?.some((embed) => Date.parse(embed.timestamp) === Date.parse(stamp)));
    if (snowflake(found?.id)) return found.webhook_id ? false : found.id;
    if (messages.length < 100) return null;
  }

  async function post(channel, data) {
    const path = messagePath(channel);
    let uncertain = false;
    for (let attempt = 0; attempt < 2 && !stopped(); attempt += 1) {
      const response = await api(path, { method: "POST", data });
      if (response?.ok) {
        const message = await response.json().catch(() => undefined);
        if (snowflake(message?.id)) return message.id;
      } else if (response && (response.notSent || response.status < 500) && !uncertain) return null;
      uncertain = true;
      if (attempt === 0) await wait(1000, undefined, { signal: lifetime.signal });
    }
  }

  async function settle(delivery, message) {
    if (stopped() || message === undefined) return false;
    const { stamp, request, setting, payload } = delivery;
    const one = hub.store.requests.get(request);
    const card = one?.discord?.find((item) => item.stamp === stamp);
    if (message === null || message === false) {
      if (message === null) {
        const webhook = env[setting];
        if (!webhook) return false;
        if (!delivery.webhookTried) {
          delivery.webhookTried = true;
          outbox.save();
        }
        await sendWebhook(webhook, payload, fetcher, lifetime.signal);
        if (stopped()) return false;
      }
      if (card) forget(one, card);
    } else if (card && !card.message) {
      card.message = message;
      save(one);
    }
    delete outbox.value[stamp];
    outbox.save();
    return true;
  }

  async function recover(delivery) {
    const { request, stamp, author, setting } = delivery;
    const one = hub.store.requests.get(request);
    const card = one?.discord?.find((item) => item.stamp === stamp);
    if (!delivery.channel) {
      if (!env[setting]) return false;
      const route = await call(env[setting]);
      const webhook = route?.ok && await route.json().catch(() => undefined);
      if (stopped()) return false;
      if (!snowflake(webhook?.channel_id)) return delivery.webhookTried ? false : settle(delivery, null);
      delivery.channel = webhook.channel_id;
      delivery.webhookId = snowflake(webhook.id) ? webhook.id : undefined;
      if (card) {
        card.channel = delivery.channel;
        save(one);
      }
      outbox.save();
      if (!delivery.webhookTried) {
        const message = await post(delivery.channel, {
          ...delivery.payload,
          ...(card && (card.answer ? { content: decided(card.answer) } : { components: row(card.buttons) })),
          nonce: randomUUID().slice(0, 25), enforce_nonce: true,
        });
        if (stopped()) return false;
        if (message !== undefined) return settle(delivery, message);
      }
    }
    return settle(delivery, card?.message ?? await findMessage(delivery.channel, author, stamp, delivery.webhookId));
  }

  async function send(setting, payload, id, status) {
    const author = user;
    if (!author) return false;
    const one = status && hub.request(id);
    const stamp = new Date(lastStamp = Math.max(Date.now(), lastStamp + 1)).toISOString();
    const card = one && one.status === status && {
      status, author, stamp,
      buttons: status === "idea" ? [button("yes", "Yes", 3), button("drop", "No", 4)] : [button("again", "Try again", 3), button("drop", "Drop it", 4)],
    };
    inFlight.add(stamp);
    if (card) {
      (one.discord ??= []).push(card);
      save(one);
    }
    const delivery = {
      stamp, author, request: one ? id : undefined, setting,
      payload: { ...payload, embeds: [{ ...payload.embeds[0], timestamp: stamp }] },
    };
    outbox.value[stamp] = delivery;
    outbox.save();
    try {
      await recover(delivery);
    } catch {
      if (!stopped()) logFailure();
    } finally {
      inFlight.delete(stamp);
      schedule();
    }
    return true;
  }

  function schedule(delay = 0) {
    if (stopped() || !user || updating) return;
    clearTimeout(updateTimer);
    updateTimer = setTimeout(() => {
      updating = sync().catch(() => { logFailure(); return true; }).then((retry) => {
        updating = undefined;
        if (retry || Object.values(outbox.value).some(({ stamp, author }) => author === user && !inFlight.has(stamp)) ||
            hub.store.all().some((one) => one.discord?.some((card) => card.author === user && card.answer && !inFlight.has(card.stamp)))) schedule(5000);
      });
    }, delay).unref();
  }

  async function sync() {
    let retry = false;
    for (const delivery of Object.values(outbox.value)) {
      if (delivery.author !== user || inFlight.has(delivery.stamp) || stopped()) continue;
      if (!await recover(delivery).catch(() => { logFailure(); return false; })) retry = true;
    }
    for (const one of hub.store.all()) {
      for (const card of one.discord ?? []) {
        if (card.author !== user || inFlight.has(card.stamp) || outbox.value[card.stamp] || stopped()) continue;
        if (!card.channel) {
          forget(one, card);
          continue;
        }
        if (!card.message) {
          const found = await findMessage(card.channel, card.author, card.stamp);
          if (found === null) {
            forget(one, card);
            continue;
          }
          if (!found) {
            retry = true;
            continue;
          }
          card.message = found;
          save(one);
        }
        if (!card.answer) continue;
        const edited = await api(messagePath(card.channel, card.message), {
          method: "PATCH", data: { content: decided(card.answer), components: [], allowed_mentions: { parse: [] } },
        });
        if (edited?.ok || edited?.status === 404) forget(one, card);
        else retry = true;
      }
    }
    return retry;
  }

  function findPress(channel, message, pressed) {
    if (message.webhook_id || !snowflake(message.id) || !snowflake(channel)) return;
    for (const one of hub.store.all()) {
      const card = one.discord?.find((item) => item.author === message.author.id && item.channel === channel && item.message === message.id);
      const choice = card?.buttons.find((item) => item.id === pressed);
      if (choice) return { one, card, choice };
    }
  }

  async function handle(event, author) {
    if (event.type !== 3 || event.data?.component_type !== 2) return;
    const secret = encodeURIComponent(event.token);
    const callback = `${API}/interactions/${encodeURIComponent(event.id)}/${secret}/callback`;
    const reply = (type, data) => call(callback, { method: "POST", data: { type, ...(data && { data }) }, timeout: 2400 });
    const quietly = (content) => reply(4, { content, flags: 64 });
    if ((event.member?.user?.id ?? event.user?.id) !== owner) return quietly("Only Achentic’s owner can decide.");
    if (event.message?.author?.id !== author) return quietly("This is not an Achentic decision.");

    const pressed = event.data.custom_id;
    const channel = event.channel_id ?? event.channel?.id;
    const followup = `${API}/webhooks/${encodeURIComponent(event.application_id)}/${secret}`;
    const confirm = confirmations.get(pressed);
    const parts = confirm ?? findPress(channel, event.message, pressed);
    if (!parts || (confirm && (confirm.message !== event.message.id || confirm.card.channel !== channel || confirm.until <= Date.now()))) return quietly("This decision is no longer available.");
    const { one, card, choice } = parts;
    const open = () => !card.answer && card.status === one.status && one.discord?.includes(card);
    if (!open()) return quietly("This has already been answered.");
    const needsConfirmation = choice.label === "Drop it" && !confirm;
    if (needsConfirmation && [...confirmations.values()].some((pending) => pending.card === card && pending.until > Date.now())) {
      return quietly("Use the private confirmation to drop it.");
    }
    if (!(await reply(6))?.ok || !open()) return;

    if (needsConfirmation) {
      for (const [id, pending] of confirmations) if (pending.until <= Date.now() || pending.card.answer) confirmations.delete(id);
      if ([...confirmations.values()].some((pending) => pending.card === card)) return;
      const yes = button("drop", "Yes, drop it", 4);
      const pending = { one, card, choice, until: Date.now() + 5 * MINUTE };
      confirmations.set(yes.id, pending);
      const response = await call(`${followup}?wait=true`, { method: "POST", data: { content: `Drop ${one.id}?`, flags: 64, components: row([yes]) } });
      const message = response?.ok && (await response.json().catch(() => undefined))?.id;
      if (snowflake(message) && open()) pending.message = message;
      else confirmations.delete(yes.id);
      return;
    }
    hub.change(one.id, choice.action);
    if (confirm) {
      confirmations.delete(pressed);
      await call(`${followup}/messages/@original`, { method: "PATCH", data: { content: decided(card.answer), components: [] } });
    }
  }

  const close = gateway({
    api, token, Socket, log,
    ready(id) { user = id; schedule(); },
    disconnected() { user = undefined; clearTimeout(updateTimer); },
    interaction(event, author) { void handle(event, author).catch(logFailure); },
  });
  return { send, update: schedule, stop() { lifetime.abort(); clearTimeout(updateTimer); close(); } };
}
