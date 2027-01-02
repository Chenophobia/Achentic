import { randomUUID } from "node:crypto";
import { refusedWebhook, sendWebhook, trySending } from "./alerts.mjs";

const API = "https://discord.com/api/v10";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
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

export function createDiscordBot({ env, hub, log = () => {}, fetcher = fetch, Socket = WebSocket, active = true }) {
  const token = env.ACHENTIC_DISCORD_BOT_TOKEN;
  const owner = env.ACHENTIC_DISCORD_OWNER_ID;
  const enabled = token && snowflake(owner);

  const lifetime = new AbortController();
  const { discord: outbox } = hub.store;
  const confirmations = new Map();
  let user, updating, updateTimer, editing, editTimer, editAgain, close, started;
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
      .catch(() => undefined);
  }
  const api = (path, options) => call(API + path, { ...options, auth: true });

  const hasButton = (message, id) => message.components?.some((group) => group.components?.some((button) => button.custom_id === id));

  function finish(delivery, one, card, reason) {
    if (reason) log(`Discord alert ${delivery.request ?? delivery.stamp}: ${reason}`);
    if (card && !card.channel) forget(one, card);
    delete outbox.value[delivery.stamp];
    outbox.save();
    if (card?.answer) update();
  }

  async function deliver(delivery) {
    const { request, stamp, setting, payload } = delivery;
    const one = hub.store.requests.get(request);
    let card = one?.discord?.find((item) => item.stamp === stamp);
    if (Date.now() >= Date.parse(stamp) + DAY) return finish(delivery, one, card, "expired after one day");
    const url = env[setting];
    if (!card && user && one && delivery.question?.status === one.status) {
      card = { ...delivery.question };
      (one.discord ??= []).push(card);
      save(one);
    }
    let response;
    if (url && user && !delivery.webhookTried && (!delivery.author || delivery.author === user)) {
      const author = user;
      const route = delivery.channel ? undefined : await call(url);
      const webhook = route?.ok && await route.json().catch(() => undefined);
      const channel = delivery.channel ?? webhook?.channel_id;
      if (!stopped() && snowflake(channel) && user === author) {
        Object.assign(delivery, { channel, author, nonce: delivery.nonce ?? randomUUID().slice(0, 25) });
        if (card) {
          Object.assign(card, { channel, author });
          save(one);
        }
        outbox.save();
        response = await trySending(() => api(messagePath(channel), { method: "POST", data: {
          ...payload, ...(card && (card.answer ? { content: decided(card.answer) } : { components: row(card.buttons) })),
          nonce: delivery.nonce, enforce_nonce: true,
        } }), lifetime.signal);
        if (card && response?.ok) {
          const message = await response.json().catch(() => undefined);
          if (!stopped() && snowflake(message?.id)) {
            card.message = message.id;
            save(one);
          }
        }
      }
    }
    if (stopped()) return;
    if (response?.ok) return finish(delivery, one, card);
    if (url) {
      delivery.webhookTried = true;
      outbox.save();
      response = await sendWebhook(url, payload, fetcher, lifetime.signal);
    }
    if (stopped()) return;
    if (response?.ok) return finish(delivery, one, card);
    if (refusedWebhook(response)) return finish(delivery, one, card, `webhook refused delivery (${response.status})`);
    delivery.pause = Math.min(10 * MINUTE, (delivery.pause ?? 2500) * 2);
    delivery.next = Date.now() + delivery.pause;
    outbox.save();
  }

  function send(setting, payload, id, status) {
    const one = status && hub.request(id);
    const stamp = new Date(lastStamp = Math.max(Date.now(), lastStamp + 1)).toISOString();
    const question = enabled && one && one.status === status ? {
      status, stamp,
      buttons: status === "idea" ? [button("yes", "Yes", 3), button("drop", "No", 4)] : [button("again", "Try again", 3), button("drop", "Drop it", 4)],
    } : undefined;
    const delivery = {
      stamp, request: one ? id : undefined, setting, question,
      payload: { ...payload, embeds: [{ ...payload.embeds[0], timestamp: stamp }] },
    };
    outbox.value[stamp] = delivery;
    outbox.save();
    schedule();
    return true;
  }

  function schedule(delay = 0) {
    if (!started || stopped() || updating) return;
    clearTimeout(updateTimer);
    updateTimer = setTimeout(() => {
      updating = sync().then(() => {
        updating = undefined;
        const next = Object.values(outbox.value).reduce((time, delivery) =>
          Math.min(time, delivery.next ?? 0, Date.parse(delivery.stamp) + DAY), Infinity);
        if (Number.isFinite(next)) schedule(Math.max(0, next - Date.now()));
      }, () => {
        updating = undefined;
        if (!stopped()) logFailure();
        schedule(5000);
      });
    }, delay).unref();
  }

  async function sync() {
    for (const delivery of Object.values(outbox.value)) {
      if (stopped()) return;
      if ((delivery.next ?? 0) <= Date.now() || Date.parse(delivery.stamp) + DAY <= Date.now()) await deliver(delivery);
    }
  }

  function update(delay = 0) {
    if (!started || stopped() || !user) return;
    if (editing) {
      editAgain = true;
      return;
    }
    clearTimeout(editTimer);
    editTimer = setTimeout(() => {
      editing = editCards().catch(() => {
        if (!stopped()) logFailure();
        return true;
      }).then((retry) => {
        editing = undefined;
        const again = editAgain;
        editAgain = false;
        if (again || retry) update(again ? 0 : 5000);
      });
    }, delay).unref();
  }

  async function editCards() {
    let retry = false;
    for (const one of hub.store.all()) {
      for (const card of one.discord ?? []) {
        if (!user || card.author !== user || !card.answer || stopped()) continue;
        const messages = [...new Set([card.message, ...(card.copies ?? [])].filter(Boolean))];
        const edits = await Promise.all(messages.map((id) =>
          api(messagePath(card.channel, id), {
            method: "PATCH", data: { content: decided(card.answer), components: [], allowed_mentions: { parse: [] } },
          })));
        if (stopped()) return false;
        const edited = new Set(messages.filter((_, index) => edits[index]?.ok || edits[index]?.status === 404));
        if (edited.has(card.message)) delete card.message;
        if (card.copies) card.copies = card.copies.filter((id) => !edited.has(id));
        if (!outbox.value[card.stamp] && !card.message && !card.copies?.length) forget(one, card);
        else if (edited.size) save(one);
        if (edited.size < messages.length) retry = true;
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
    if (!parts) return quietly("This has already been answered.");
    if (confirm && (confirm.message !== event.message.id || confirm.card.channel !== channel || confirm.until <= Date.now())) return quietly("This confirmation is no longer available.");
    const { one, card, choice } = parts;
    const open = () => !card.answer && card.status === one.status && one.discord?.includes(card);
    if (!open()) return quietly("This has already been answered.");
    const needsConfirmation = choice.label === "Drop it" && !confirm;
    if (needsConfirmation && [...confirmations.values()].some((pending) => pending.card === card && pending.until > Date.now())) {
      return quietly("Use the private confirmation to drop it.");
    }
    if (!(await reply(6))?.ok || !open()) return;
    if (!confirm && card.message !== event.message.id && !card.copies?.includes(event.message.id)) {
      (card.copies ??= []).push(event.message.id);
      save(one);
    }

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

  function start() {
    if (started || stopped()) return;
    started = true;
    if (enabled) close = gateway({
      api, token, Socket, log,
      ready(id) { user = id; schedule(); update(); },
      disconnected() { user = undefined; },
      interaction(event, author) { void handle(event, author).catch(logFailure); },
    });
    if (Object.keys(outbox.value).length) schedule(enabled ? 5000 : 0);
  }
  if (active) start();
  return { send, start, update, stop() { lifetime.abort(); clearTimeout(updateTimer); clearTimeout(editTimer); close?.(); } };
}
