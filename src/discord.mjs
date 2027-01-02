import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { didNotConnect, sendWebhook, WebhookDeliveryUnknown } from "./alerts.mjs";

const API = "https://discord.com/api/v10";
const MINUTE = 60_000;
const IDENTIFY_MS = 90_000;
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
  const enabled = token && snowflake(owner);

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
      .catch((error) => didNotConnect(error) ? { ok: false, status: 503, notSent: true } : undefined);
  }
  const api = (path, options) => call(API + path, { ...options, auth: true });

  const hasButton = (message, id) => message.components?.some((group) => group.components?.some((button) => button.custom_id === id));

  async function copiesOf(card) {
    const after = BigInt(Date.parse(card.stamp) - 1420070400000 - 1000) << 22n;
    const copies = [];
    let before;
    for (;;) {
      const response = await api(`${messagePath(card.channel)}?limit=100${before ? `&before=${before}` : ""}`);
      if (!response?.ok) return;
      const messages = await response.json().catch(() => undefined);
      if (!Array.isArray(messages)) return;
      for (const message of messages) {
        if (!message.webhook_id && message.author?.id === card.author && snowflake(message.id) &&
          (card.buttons ? card.buttons.some(({ id }) => hasButton(message, id)) :
            message.embeds?.some(({ timestamp }) => Date.parse(timestamp) === Date.parse(card.stamp)))) copies.push(message.id);
      }
      const oldest = messages.at(-1)?.id;
      if (messages.length < 100 || (snowflake(oldest) && BigInt(oldest) <= after)) return copies;
      if (!snowflake(oldest) || oldest === before) return;
      before = oldest;
    }
  }

  async function post(channel, data, uncertain, mayHaveSent) {
    const path = messagePath(channel);
    for (let attempt = 0; attempt < 2 && !stopped(); attempt += 1) {
      const response = await api(path, { method: "POST", data });
      if (response?.ok) {
        const message = await response.json().catch(() => undefined);
        if (snowflake(message?.id)) return message.id;
      } else if (response && (response.notSent || response.status < 500) && !uncertain) return null;
      if (!uncertain) mayHaveSent();
      uncertain = true;
      if (attempt === 0) await wait(1000, undefined, { signal: lifetime.signal });
    }
  }

  async function recover(delivery) {
    const { request, stamp, setting, payload } = delivery;
    const url = env[setting];
    if (stopped() || delivery.held || delivery.webhookPending || (delivery.webhookTried && delivery.webhookPending === undefined)) return true;
    if (!url) return false;
    const one = hub.store.requests.get(request);
    let card = one?.discord?.find((item) => item.stamp === stamp);
    if (!card && !delivery.webhookTried && one && delivery.question?.status === one.status) {
      card = { ...delivery.question };
      (one.discord ??= []).push(card);
      save(one);
    }
    let message = card?.message;
    if (!message && !delivery.webhookTried && delivery.channel && Date.now() >= (delivery.botAttemptedAt ?? Date.parse(stamp)) + MINUTE) {
      if (user !== delivery.author) return false;
      const copies = await copiesOf(card ?? delivery);
      if (!copies || stopped()) return false;
      [message] = copies;
      if (!message) {
        delivery.held = true;
        outbox.save();
        log(`Discord bot delivery is unconfirmed for ${request ?? stamp}. Alert kept pending.`);
        return true;
      }
    }
    if (!message && !delivery.webhookTried && user && (!delivery.author || delivery.author === user)) {
      const author = user;
      const route = delivery.channel ? undefined : await call(url);
      const webhook = route?.ok && await route.json().catch(() => undefined);
      if (stopped()) return false;
      const channel = delivery.channel ?? webhook?.channel_id;
      if (snowflake(channel) && user === author) {
        const attempted = Boolean(delivery.channel);
        Object.assign(delivery, { channel, author, nonce: delivery.nonce ?? randomUUID().slice(0, 25), botAttemptedAt: delivery.botAttemptedAt ?? Date.now() });
        if (card) {
          Object.assign(card, { channel, author });
          if (attempted) card.uncertain = true;
          save(one);
        }
        outbox.save();
        message = await post(channel, {
          ...payload,
          ...(card && (card.answer ? { content: decided(card.answer) } : { components: row(card.buttons) })),
          nonce: delivery.nonce, enforce_nonce: true,
        }, attempted, () => {
          if (card && !stopped()) {
            card.uncertain = true;
            save(one);
          }
        });
        if (stopped()) return false;
        if (message === undefined) return false;
        if (message === null && card) forget(one, card);
      }
    }
    if (!message && !delivery.webhookTried && delivery.channel && message !== null) return false;
    if (!message) {
      delivery.webhookTried = true;
      delivery.webhookPending = true;
      outbox.save();
      try {
        await sendWebhook(url, payload, fetcher, lifetime.signal);
      } catch (error) {
        if (stopped()) return false;
        if (error instanceof WebhookDeliveryUnknown) {
          log(`Discord webhook delivery is unconfirmed for ${request ?? stamp}. Alert kept pending.`);
          return true;
        }
        delivery.webhookPending = false;
        outbox.save();
        throw error;
      }
      if (stopped()) return false;
      if (card && !card.channel) forget(one, card);
    } else if (card && !card.message) {
      card.message = message;
      save(one);
    }
    delete outbox.value[stamp];
    outbox.save();
    return true;
  }

  async function send(setting, payload, id, status) {
    const one = status && hub.request(id);
    const stamp = new Date(lastStamp = Math.max(Date.now(), lastStamp + 1)).toISOString();
    const question = enabled && one && one.status === status ? {
      status, stamp,
      buttons: status === "idea" ? [button("yes", "Yes", 3), button("drop", "No", 4)] : [button("again", "Try again", 3), button("drop", "Drop it", 4)],
    } : undefined;
    inFlight.add(stamp);
    const delivery = {
      stamp, request: one ? id : undefined, setting, question,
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
    if (stopped() || updating) return;
    clearTimeout(updateTimer);
    updateTimer = setTimeout(() => {
      updating = sync().catch(() => { logFailure(); return true; }).then((retry) => {
        updating = undefined;
        if (retry || Object.values(outbox.value).some(({ stamp, held, webhookPending, webhookTried }) =>
          !held && (!webhookTried || webhookPending === false) && !inFlight.has(stamp)) ||
            hub.store.all().some((one) => one.discord?.some((card) => card.author === user && card.answer && !inFlight.has(card.stamp)))) schedule(5000);
      });
    }, delay).unref();
  }

  async function sync() {
    let retry = false;
    for (const delivery of Object.values(outbox.value)) {
      if (inFlight.has(delivery.stamp) || stopped()) continue;
      if (!await recover(delivery).catch(() => { logFailure(); return false; })) retry = true;
    }
    for (const one of hub.store.all()) {
      for (const card of one.discord ?? []) {
        if (!user || card.author !== user || inFlight.has(card.stamp) || outbox.value[card.stamp] || stopped()) continue;
        if (!card.channel) {
          forget(one, card);
          continue;
        }
        if (!card.answer) continue;
        const copies = card.uncertain || !card.message ? await copiesOf(card) : [];
        const edits = await Promise.all([...new Set([card.message, ...(copies ?? [])].filter(Boolean))].map((id) =>
          api(messagePath(card.channel, id), {
            method: "PATCH", data: { content: decided(card.answer), components: [], allowed_mentions: { parse: [] } },
          })));
        if (copies && edits.every((edited) => edited?.ok || edited?.status === 404)) forget(one, card);
        else retry = true;
      }
    }
    return retry;
  }

  function findPress(channel, message, pressed) {
    if (message.webhook_id || !snowflake(message.id) || !snowflake(channel)) return;
    for (const one of hub.store.all()) {
      const card = one.discord?.find((item) => item.author === message.author.id && item.channel === channel &&
        item.buttons.some(({ id }) => id === pressed) && (item.message === message.id || hasButton(message, pressed)));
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

  const close = enabled && gateway({
    api, token, Socket, log,
    ready(id) { user = id; schedule(); },
    disconnected() { user = undefined; },
    interaction(event, author) { void handle(event, author).catch(logFailure); },
  });
  if (Object.keys(outbox.value).length) schedule(enabled ? 5000 : 0);
  return { send, update: schedule, stop() { lifetime.abort(); clearTimeout(updateTimer); if (close) close(); } };
}
