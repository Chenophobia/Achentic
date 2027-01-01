const KEYS = [
  /sk-ant-[A-Za-z0-9_-]{16,}/,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{35}/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\bgl(?:sa|c)_[A-Za-z0-9+/_]{32,}/,
  /\btskey-[a-z]+-[A-Za-z0-9-]{16,}/,
  /\bnpm_[A-Za-z0-9]{36}/,
  /(?<!sha-?256(?:\s+is)?[\W_]{0,3})\b[0-9a-f]{64}\b/i,
  /https?:\/\/[0-9a-f]{32}(?::[0-9a-f]{32})?@/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  /discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]{20,}/,
  /(?:password|passwd|secret|token|api[_-]?key)["']?\s*[=:]\s*["']?(?=[\w/+-]*\d)(?=[\w/+-]*[A-Za-z])[\w/+-]{16,}/i,
  /(?:password|passwd)["']?\s*[=:]\s*["']?(?![$<{])(?=[^\s"'`]*\d)(?=[^\s"'`]*[A-Za-z])(?=[^\s"'`]*[!@#%^&*?~])[^\s"'`]{12,}/i,
];
const SECRET_NAME = /TOKEN|SECRET|PASSWORD|_KEY|APIKEY|WEBHOOK|_DSN|HEARTBEAT_URL/;

export function holdsKey(text) {
  const own = Object.entries(process.env).some(([name, value]) => SECRET_NAME.test(name) && value.length >= 12 && text.includes(value));
  return own || KEYS.some((shape) => shape.test(text));
}
