import { redact } from "../../orchestrator/lib/keys.mjs";

const LOOSER_FOR_NOTES = [
  /sk-ant-[A-Za-z0-9_-]{16,}/,
  /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\bgl(?:sa|c)_[A-Za-z0-9+/_]{32,}/,
  /\btskey-[a-z]+-[A-Za-z0-9-]{16,}/,
  /(?<!sha-?256(?:\s+is)?[\W_]{0,3})\b[0-9a-f]{64}\b/i,
  /https?:\/\/[0-9a-f]{32}(?::[0-9a-f]{32})?@/i,
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  /discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]{20,}/,
  /(?:password|passwd|secret|token|api[_-]?key)["']?\s*[=:]\s*["']?(?=[\w/+-]*\d)(?=[\w/+-]*[A-Za-z])[\w/+-]{16,}/i,
  /(?:password|passwd)["']?\s*[=:]\s*["']?(?![$<{])(?=[^\s"'`]*\d)(?=[^\s"'`]*[A-Za-z])(?=[^\s"'`]*[!@#%^&*?~])[^\s"'`]{12,}/i,
];
const SECRET_NAME = /TOKEN|SECRET|PASSWORD|_KEY|APIKEY|WEBHOOK|_DSN|HEARTBEAT_URL/;

export function holdsKey(text) {
  const own = Object.entries(process.env).some(([name, value]) => SECRET_NAME.test(name) && value.length >= 12 && text.includes(value));
  return own || redact(text) !== text || LOOSER_FOR_NOTES.some((shape) => shape.test(text));
}
