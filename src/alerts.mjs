const COLOURS = { red: 0xdc2626, amber: 0xd97706, green: 0x16a34a };

export const settingOf = (project) => `ACHENTIC_DISCORD_WEBHOOK_URL_${(project.repo?.split("/").at(-1) ?? project.id).toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;

export function createAlerts({ env = process.env, page, fetcher = fetch } = {}) {
  async function send(project, { title, text = "", colour = "green", id }) {
    const url = (project && env[settingOf(project)]) || env.ACHENTIC_DISCORD_WEBHOOK_URL;
    if (!url) return false;
    const embed = { title: `${project ? `${project.name}: ` : ""}${title}`.slice(0, 250), description: text.slice(0, 1500), color: COLOURS[colour], ...(page ? { url: id ? `${page}/#/request/${id}` : page } : {}) };
    for (let again = 0; ; again += 1) {
      const response = await fetcher(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ content: "", embeds: [embed], allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(15_000) });
      if (response.ok) return true;
      if (again === 2 || ![429, 500, 502, 503].includes(response.status)) throw new Error(`Discord answered ${response.status}`);
      await new Promise((resolve) => setTimeout(resolve, Math.min(10, Number(response.headers.get("retry-after")) || 2) * 1000));
    }
  }
  return { send };
}
