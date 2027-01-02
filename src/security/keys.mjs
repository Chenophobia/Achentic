const FREE = "(?<![A-Za-z0-9])";
const DONE = "(?![A-Za-z0-9])";
const PRIVATE_KEY = "-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----";
const PRIVATE_KEY_END = "-----END (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----";
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const KNOWN = [
  ["anthropic", "an Anthropic key", `${FREE}sk-ant-[\\w-]{20,}`],
  ["openai", "an OpenAI key", `${FREE}sk-(?:(?:proj|svcacct|admin|None)-[\\w-]{20,}|[A-Za-z0-9]{32,}${DONE})`],
  ["aws", "an AWS access key", `${FREE}(?:AKIA|ASIA|ABIA|ACCA)(?![A-Z2-7]*EXAMPLE)[A-Z2-7]{16}${DONE}`],
  ["github", "a GitHub token", `${FREE}(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\\w{40,})`],
  ["gitlab", "a GitLab token", `${FREE}gl(?:pat|oas|dt|rt|rtr|cbt|ptt|ft|imt|agent|wt|soat|ffct)-[\\w-]{20,}`],
  ["slack", "a Slack token", `${FREE}(?:xox[abeoprs]|xapp)-[\\w.-]{20,}`],
  ["slack-webhook", "a Slack webhook address", "hooks\\.slack\\.com/(?:services|workflows|triggers)/(?<value>[\\w/-]{20,})"],
  ["discord-webhook", "a Discord webhook address", "discord(?:app)?\\.com/api/(?:v\\d+/)?webhooks/(?<value>\\d{10,}/[\\w-]{30,})"],
  ["discord-bot", "a Discord bot token", `${FREE}[MNO][\\w-]{23,27}\\.[\\w-]{6}\\.[\\w-]{27,}`],
  ["google", "a Google key", `${FREE}(?:AIza[\\w-]{35}|GOCSPX-[\\w-]{28}|ya29\\.[\\w-]{30,})`],
  ["stripe", "a Stripe key", `${FREE}(?:(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|whsec_[A-Za-z0-9+/=]{24,})`],
  ["npm", "an npm token", `${FREE}npm_[A-Za-z0-9]{36}${DONE}`],
  ["jwt", "a signed login token", `${FREE}eyJ[\\w-]{10,}\\.eyJ[\\w-]{10,}\\.[\\w-]{16,}`],
  ["supabase", "a Supabase key", `${FREE}(?:sb_secret_[\\w-]{20,}|sbp_[a-f0-9]{40})`],
  ["sendgrid", "a SendGrid key", `${FREE}SG\\.[\\w-]{16,32}\\.[\\w-]{16,64}`],
  ["twilio", "a Twilio key", `${FREE}SK[0-9a-f]{32}${DONE}`],
  ["telegram", "a Telegram bot token", `${FREE}\\d{8,10}:AA[\\w-]{32,}`],
  ["huggingface", "a Hugging Face token", `${FREE}hf_[A-Za-z0-9]{34,}`],
  ["tailscale", "a Tailscale key", `${FREE}tskey-[a-z]+-[A-Za-z0-9]{8,}-[A-Za-z0-9]{20,}`],
  ["grafana", "a Grafana token", `${FREE}(?:glsa_[A-Za-z0-9]{32}_[0-9a-f]{8}|glc_[A-Za-z0-9+/=]{32,})`],
  ["sentry", "a Sentry token", `${FREE}sntry[su]_[\\w+/=]{40,}`],
  ["digitalocean", "a DigitalOcean token", `${FREE}do[oprt]_v1_[a-f0-9]{64}`],
  ["resend", "a Resend key", `${FREE}re_[A-Za-z0-9]{6,12}_[A-Za-z0-9]{20,}`],
  ["linear", "a Linear key", `${FREE}lin_(?:api|oauth|wh)_[A-Za-z0-9]{32,}`],
  ["shopify", "a Shopify token", `${FREE}shp(?:at|ca|pa|ss|tka)_[a-fA-F0-9]{32}`],
  ["pypi", "a PyPI token", `${FREE}pypi-[\\w-]{70,}`],
  ["age", "an age secret key", `${FREE}AGE-SECRET-KEY-1[A-Z0-9]{50,}`],
  ["uptime-kuma", "an Uptime Kuma push address", "/api/push/(?<value>[A-Za-z0-9]{10,})", looksMixed],
  ["healthchecks", "a healthchecks ping address", `(?:hc-ping\\.com|/ping)/(?<value>${UUID})`],
  ["url-password", "an address with a password in it", "\\b[a-z][a-z0-9+.-]{1,20}://[^\\s:@/\"'`<>{}$]{0,100}:(?<value>[^\\s@/\"'`<>{}$]{6,200})@(?<host>[^\\s/\"'`:?#<>,]+)", isRealPassword],
].map(([kind, what, pattern, fits = () => true]) => ({ kind, what, find: new RegExp(pattern, "dg"), fits }));

const SECRET_NAME = "(?:passw(?:or)?d|passphrase|secret(?:[ _-]?key)?|token|api[ _-]?key|private[ _-]?key|access[ _-]?key|bearer)";
const NAME_REST = "(?<rest>[\\w.-]{0,60})\\\\?[\"'`]?\\]?[ \\t]{0,20}";
const QUOTED = new RegExp(`${SECRET_NAME}${NAME_REST}(?:\\??:[ \\t]{0,20}string[ \\t]{0,20})?(?:={1,3}|:|=>|\\?\\?=?|\\|\\|=?)[ \\t]{0,20}\\\\?(?<quote>["'\`])(?<value>[^\\s"'\`\\\\]{16,512})\\\\?\\k<quote>`, "dgi");
const BARE = new RegExp(`${SECRET_NAME}${NAME_REST}[=:][ \\t]{0,20}(?<value>[^\\s"'\`\\\\,;]{16,512})`, "dgi");
const BETWEEN = "[ \\t\"'`*_~|()\\[\\]{}<>:=,\\\\–—→-]{1,20}";
const JOINED = `${BETWEEN}(?:(?:is|was|are|be|as|of|to|for|with|called|named|equals|value|now)(?![A-Za-z])${BETWEEN})?(?:(?:the|a|an|my|your|our|this)(?![A-Za-z])${BETWEEN})?`;
const VALUE = "[^\\s\"'`\\\\,;|()\\[\\]{}<>]";
const VALUE_ENDS = "(?=$|</|[\\s\"'`\\\\,;|)\\]}>])";
const AFTER_WORD = new RegExp(`${SECRET_NAME}(?=(?<rest>[\\w-]{0,60})${JOINED}(?<value>${VALUE}{16,512})${VALUE_ENDS})`, "dgi");
const BEFORE_WORD = new RegExp(`(?<![^\\s"'\`|(\\[{<])(?<value>${VALUE}{16,512})(?=${JOINED}(?:(?:api|auth|access)[ _-]?)?${SECRET_NAME}(?<rest>[\\w-]{0,60}))`, "dgi");
const AROUND = /^[*~]+|(?:[.:!?*~]|__)+$/g;
const FILE_OR_VERSION = /\.(?:[cm]?[jt]sx?|json|md|txt|ya?ml|toml|sh|py|png|jpe?g|gif|svg|webp|html|css|lock|log|env|csv|pdf|zip|gz|pem|key)$|^v?\d+(?:\.\d+)+(?:[-+][\w.+-]*)?$/i;
const COMMIT_OR_CHECKSUM = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const ITS_TITLE = new RegExp(`^[ \\t]+(?:(?:api|auth|access)[ _-]?)?${SECRET_NAME}`, "i");
const DIGEST_NAME = /(?:hash|digest|sum|fingerprint|sha-?\d+|etag|integrity)$/i;
const LONG_ENOUGH_FOR_A_KEY = /\S{12}/;
const ID_NAME = /(?:[_.-]id|Id|(?<![A-Z])ID)$/;
const PLACEHOLDER = /example|placeholder|change-?me|your[-_]|dummy|fake|sample|redacted|xxxx|1234567|abcdefg|\*\*\*/i;
const NOT_A_VALUE = /^(?:sha\d+[-:]|\d{4}-\d\d-\d\dT|[/$~.<]|[a-z][a-z0-9+.-]*:\/\/)|\$\{|\{\{|process\.env|import\.meta|[()[\]{}<>|\\]/;
const WORD = /^(?:[A-Za-z]*|\d+|[A-Za-z]{2,}\d{1,4}|v\d+)$/;
const WEAK_PASSWORD = /^(?:x+|\*+|\.+|pass(?:word|wd)?|pw|secret|user(?:name)?|admin|root|postgres|mysql|redis|guest|change-?me|example|test(?:ing)?|token|key|foo|bar|dummy|fake|placeholder|your.*|my.*)\d*$/i;
const PRACTICE_HOST = /^(?:localhost|127\.|0\.0\.0\.0|\[?::1|host\.docker\.internal|[^.]+$|(?:.*\.)?example(?:\.\w+)?$|.*\.(?:test|local|localhost|invalid|internal)$)/i;
const BODY = /[A-Za-z0-9+/]{40,}/;
const BODY_WITHIN = 4;

const count = (text, pattern) => (text.match(pattern) ?? []).length;
const classOf = (char) => (/[a-z]/.test(char) ? 1 : /[A-Z]/.test(char) ? 2 : /\d/.test(char) ? 3 : 4);

function changes(value) {
  const classes = [...value].map(classOf);
  return classes.filter((kind, at) => at > 0 && kind !== classes[at - 1]).length / (value.length - 1);
}

function looksMixed(value) {
  return changes(value) >= 0.2 && !/^\d+$/.test(value);
}

function entropy(value) {
  const seen = new Map();
  for (const char of value) seen.set(char, (seen.get(char) ?? 0) + 1);
  return [...seen.values()].reduce((bits, times) => bits - (times / value.length) * Math.log2(times / value.length), 0);
}

function looksRandom(value) {
  if (NOT_A_VALUE.test(value) || PLACEHOLDER.test(value) || FILE_OR_VERSION.test(value)) return false;
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value) || entropy(value) < 2.8) return false;
  if (value.split(/[^A-Za-z0-9]+/).every((part) => WORD.test(part))) return false;
  const inWords = (value.match(/[a-z]{3,}/g) ?? []).join("").length / value.length;
  return count(value, /\d+/g) >= 3 || (changes(value) >= 0.3 && inWords < 0.5);
}

function isRealPassword(value, { host }) {
  return !WEAK_PASSWORD.test(value) && !/^[A-Z_]+$/.test(value) && !PLACEHOLDER.test(value) && !PRACTICE_HOST.test(host);
}

const isPlaceholder = (value) => new Set(value).size < 6 || /x{6}|\*{3}/i.test(value);

function spansOf(text) {
  if (!LONG_ENOUGH_FOR_A_KEY.test(text)) return [];
  const spans = [];
  const note = (found, kind, what) => {
    const [start, end] = found.indices.groups?.value ?? found.indices[0];
    spans.push({ start, end, kind, what });
  };
  for (const { kind, what, find, fits } of KNOWN) {
    for (const found of text.matchAll(find)) {
      const value = found.groups?.value ?? found[0];
      if (!isPlaceholder(value) && fits(value, found.groups ?? {})) note(found, kind, what);
    }
  }
  const generic = "a long random text beside a word such as password or token";
  for (const form of [QUOTED, BARE, AFTER_WORD, BEFORE_WORD]) {
    for (const found of text.matchAll(form)) {
      const { rest = "" } = found.groups;
      const value = found.groups.value.replace(AROUND, "");
      if (DIGEST_NAME.test(rest) || ID_NAME.test(rest) || !looksRandom(value)) continue;
      const start = found.indices.groups.value[0] + found.groups.value.indexOf(value);
      if (form === BEFORE_WORD && COMMIT_OR_CHECKSUM.test(value) && ITS_TITLE.test(text.slice(start + value.length, start + value.length + 40))) continue;
      spans.push({ start, end: start + value.length, kind: "random-text", what: generic });
    }
  }
  return spans.sort((a, b) => a.start - b.start || b.end - a.end).reduce((kept, span) => {
    if (kept.length === 0 || span.start >= kept.at(-1).end) kept.push(span);
    return kept;
  }, []);
}

const KEY_BLOCK = new RegExp(`${PRIVATE_KEY}(?:[\\s\\S]{0,20000}?${PRIVATE_KEY_END}|(?:(?:\\\\[nr]|[\\s"',+])*[A-Za-z0-9+/=]{16,})*)`, "g");
const KEY_START = new RegExp(PRIVATE_KEY);

export const personalAddresses = (addresses, allowed) => new Set(addresses
  .filter((address) => typeof address === "string" && address)
  .map((address) => address.toLowerCase())
  .filter((address) => address !== allowed?.toLowerCase() && !address.startsWith("noreply@") && !address.endsWith("@users.noreply.github.com")));

export function hideAddresses(text, addresses) {
  const literals = [...addresses].sort((a, b) => b.length - a.length).map((address) => address.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return literals.length ? text.replace(new RegExp(literals.join("|"), "gi"), "[address hidden]") : text;
}

export function redact(text) {
  const open = String(text).replace(KEY_BLOCK, "[key: private-key]");
  let out = "";
  let at = 0;
  for (const { start, end, kind } of spansOf(open)) {
    out += `${open.slice(at, start)}[key: ${kind}]`;
    at = end;
  }
  return out + open.slice(at);
}

function startsPrivateKey(added, at) {
  const [number, text] = added[at];
  const head = KEY_START.exec(text);
  if (head === null) return false;
  const near = added.slice(at + 1, at + 1 + BODY_WITHIN).filter(([line], step) => line === number + step + 1);
  return [text.slice(head.index + head[0].length), ...near.map(([, line]) => line)].some((part) => BODY.test(part));
}

function keysIn({ path, added, commit, named }) {
  const place = { path: redact(path), ...(commit === undefined ? {} : { commit }) };
  return added.flatMap(([line, text], at) => {
    const kinds = new Map(spansOf(text).map(({ kind, what }) => [kind, what]));
    if (startsPrivateKey(added, at)) kinds.set("private-key", "a private key");
    return [...kinds].map(([kind, what]) => ({ rule: `keys/${kind}`, line, what: named ? `${what} in the file's name` : what, ...place }));
  });
}

export function keyCheck(files) {
  return files.flatMap(keysIn);
}
