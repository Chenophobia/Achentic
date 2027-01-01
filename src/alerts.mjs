const COLOURS = { red: 0xe5484d, amber: 0xd97706, green: 0x30a46c, blue: 0x0090ff };
const field = (name, value, inline) => ({ name, value: String(value).slice(0, 1000), inline });
const wide = (value) => field("\u200b", value, false);

export const settingOf = (project) => `ACHENTIC_DISCORD_WEBHOOK_URL_${(project.repo?.split("/").at(-1) ?? project.id).toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;

export async function sendWebhook(url, card, fetcher, stop) {
  for (let again = 0; ; again += 1) {
    const timeout = AbortSignal.timeout(15_000);
    const signal = stop ? AbortSignal.any([stop, timeout]) : timeout;
    const response = await fetcher(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "Achentic", ...card }), signal }).catch(() => { throw new Error("Discord webhook did not answer"); });
    if (response.ok) return true;
    if (again === 2 || ![429, 500, 502, 503].includes(response.status)) throw new Error(`Discord answered ${response.status}`);
    await new Promise((resolve) => setTimeout(resolve, Math.min(10, Number(response.headers.get("retry-after")) || 2) * 1000));
    stop?.throwIfAborted();
  }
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
    return sendWebhook(url, card, fetcher);
  }
  return { send };
}
