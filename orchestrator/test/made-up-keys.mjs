const LETTERS = "aB3dE5gH7jK9mN1pQ2sT4vW6xY8zAbCdEfGh";

export const mixed = (length) => Array.from({ length }, (_, at) => LETTERS[(at * 7 + 3) % LETTERS.length]).join("");
export const hex = (length) => Array.from({ length }, (_, at) => "0123456789abcdef"[(at * 7 + 5) % 16]).join("");

const upper = (length) => Array.from({ length }, (_, at) => "Q7MZ2XKJ4N5PWB3T"[at % 16]).join("");
const alone = (...parts) => {
  const secret = parts.join("");
  return { text: `const value = "${secret}";`, secret };
};
const within = (before, secret, after = "", path = undefined) => ({ text: `${before}${secret}${after}`, secret, path });

export const EXAMPLES = {
  anthropic: alone("sk-", "ant-api03-", mixed(40)),
  openai: alone("sk-", "proj-", mixed(40)),
  aws: alone("AK", "IA", upper(16)),
  github: alone("gh", "p_", mixed(36)),
  gitlab: alone("gl", "pat-", mixed(24)),
  slack: alone("xo", "xb-", mixed(24)),
  "slack-webhook": within("https://hooks.slack" + ".com/services/", `T000/B000/${mixed(24)}`),
  "discord-webhook": within("https://discord" + ".com/api/webhooks/", `112233445566/${mixed(40)}`),
  "discord-bot": alone("M", mixed(25), ".", mixed(6), ".", mixed(30)),
  google: alone("AI", "za", mixed(35)),
  stripe: alone("sk_", "live_", mixed(24)),
  npm: alone("np", "m_", mixed(36)),
  jwt: alone("ey", "J", mixed(12), ".ey", "J", mixed(12), ".", mixed(20)),
  supabase: alone("sb_", "secret_", mixed(24)),
  sendgrid: alone("S", "G.", mixed(22), ".", mixed(43)),
  twilio: alone("S", "K", hex(32)),
  telegram: alone("123456789", ":AA", mixed(33)),
  huggingface: alone("h", "f_", mixed(36)),
  tailscale: alone("ts", "key-auth-", mixed(12), "-", mixed(24)),
  grafana: alone("gl", "sa_", mixed(32), "_", hex(8)),
  sentry: alone("sntr", "ys_", mixed(48)),
  digitalocean: alone("do", "p_v1_", hex(64)),
  resend: alone("r", "e_", mixed(8), "_", mixed(24)),
  linear: alone("li", "n_api_", mixed(40)),
  shopify: alone("shp", "at_", hex(32)),
  pypi: alone("py", "pi-", mixed(80)),
  age: alone("AGE-SECRET-", "KEY-1", upper(52)),
  "uptime-kuma": within("https://status.home/api/" + "push/", mixed(12)),
  healthchecks: within("https://hc-ping" + ".com/", `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`),
  "url-password": within("postgres://app:", mixed(14), "@db.acme.io/app"),
  "private-key": within(`-----BEGIN ${"PRIVATE"} KEY-----\n`, mixed(64), `\n-----END ${"PRIVATE"} KEY-----`),
  "random-text": within('const password = "', mixed(24), '";'),
};

export const NAMED = [
  within("Authorization: Bearer ", mixed(30)),
  within("API_TOKEN=", mixed(24), "", ".env"),
  within("export CLIENT_SECRET=", mixed(24), "", "deploy.sh"),
  within("  password: ", mixed(24), "", "compose.yml"),
  within("API_TOKEN=", [hex(8), hex(4), hex(4), hex(4), hex(12)].join("-"), "", ".env"),
];
