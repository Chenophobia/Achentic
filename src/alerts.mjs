import { setTimeout as wait } from "node:timers/promises";

const COLOURS = { red: 0xe5484d, amber: 0xd97706, green: 0x30a46c, blue: 0x0090ff };
const field = (name, value, inline) => ({ name, value: String(value).slice(0, 1000), inline });
const wide = (value) => field("\u200b", value, false);

export const settingOf = (project) => `ACHENTIC_DISCORD_WEBHOOK_URL_${(project.repo?.split("/").at(-1) ?? project.id).toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;

export const refusedWebhook = (response) => response?.status >= 400 && response.status < 500 && response.status !== 429;

export async function trySending(send, stop, refused = () => false) {
  let response;
  for (let attempt = 0; attempt < 3 && !stop?.aborted; attempt += 1) {
    response = await send().catch(() => undefined);
    if (response?.ok || refused(response) || attempt === 2 || stop?.aborted) break;
    await wait(Math.min(10, Number(response?.headers?.get("retry-after")) || 1) * 1000, undefined, { signal: stop });
  }
  return response;
}

export function sendWebhook(url, card, fetcher, stop) {
  const endpoint = URL.canParse(url) ? new URL(url) : undefined;
  endpoint?.searchParams.set("wait", "true");
  return trySending(() => {
    const timeout = AbortSignal.timeout(15_000);
    const signal = stop ? AbortSignal.any([stop, timeout]) : timeout;
    return fetcher(endpoint?.href ?? url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "Achentic", ...card }), signal });
  }, stop, refusedWebhook);
}

export function createAlerts({ env = process.env, page, fetcher = fetch, viaBot } = {}) {
  async function send(project, { title, text, colour = "green", id, facts = {}, links = {}, decision }) {
    const own = project && settingOf(project);
    const setting = own && env[own] ? own : "ACHENTIC_DISCORD_WEBHOOK_URL";
    const url = env[setting];
    if (!url) return false;
    const inline = Object.entries({ Project: project?.name, Ticket: id, ...facts }).filter(([, value]) => value);
    const open = Object.entries({ "Open ticket": page && id && `${page}/#/request/${id}`, ...links }).filter(([, link]) => link);
    const fields = [...inline.map(([name, value]) => field(name, value, true)), ...(text ? [wide(text)] : []), ...(open.length > 0 ? [wide(open.map(([name, link]) => `[${name}](${link})`).join(" · "))] : [])];
    const embed = { title: title.slice(0, 250), fields, color: COLOURS[colour], timestamp: new Date().toISOString() };
    const card = { content: "", embeds: [embed], allowed_mentions: { parse: [] } };
    if (await viaBot?.(setting, card, id, decision)) return true;
    const response = await sendWebhook(url, card, fetcher);
    if (!response?.ok) throw new Error(response ? `Discord answered ${response.status}` : "Discord webhook did not answer");
    return true;
  }
  return { send };
}
