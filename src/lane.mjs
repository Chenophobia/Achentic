const MOST_LINES = 100;
const LOCK = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/;
const PLAIN = "how it is checked or released";
const WHERE = [
  ["sign-in or permissions", /(^|[/._-])(auth|login|logout|signin|signup|sign-in|password|permissions?|roles?|access|oauth|door)([/._-]|$)/i],
  ["keys", /(^|[/._-])(secrets?|tokens?|credentials?|keys)([/._-]|$)|(^|\/)\.env/i],
  ["money", /(^|[/._-])(payments?|billing|invoices?|bank(ing)?|transactions?|checkout|money)([/._-]|$)/i],
  ["how data is stored", /(^|\/)(migrations?|drizzle|schema)(\/|\.)|\.sql$/i],
  [PLAIN, /^(\.github|deploy|scripts)\/|(^|\/)(Dockerfile|docker-compose[^/]*|compose\.ya?ml)$/],
];
const WHAT = [
  ["deleting", /\bdelete\s+from\b|\bdrop\s+(table|column|database)\b|\btruncate\s+table\b|\.\s*delete\s*\(\s*["'`/]|\bunlink(Sync)?\s*\(|\brm(Sync|dir|dirSync)?\s*\(|\bdb\b[^\n]*\.delete\(/i],
  ["sign-in or permissions", /\bpassword\b|\bset-cookie\b|\bauthorization\b|\bisAdmin\b|\bargon2\b|\bbcrypt\b|\bjwt\b/i],
  ["keys", /\bapi[_-]?key\b|\bclient_?secret\b|\baccess_?token\b/i],
];
const TEST = /(^|\/)(test|tests|__tests__)\/|\.test\.[cm]?[jt]sx?$/;
const SCREEN = /\.(css|scss|html|[jt]sx|vue|svelte)$|(^|\/)(public|page|static)\//;
const PATH_ESCAPES = { a: "\x07", b: "\b", t: "\t", n: "\n", v: "\v", f: "\f", r: "\r" };

export function pickLane(files, { careful = [], checks = [], always = false } = {}) {
  const folders = checks.map((folder) => folder.replaceAll("\\", "/").replace(/^(?:\.\/)+|\/+$/g, "")).filter(Boolean);
  const risks = new Set();
  const checkRisks = new Set();
  for (const { path, changed } of files) {
    const check = folders.some((folder) => path.startsWith(`${folder}/`));
    if (!check && TEST.test(path)) continue;
    const found = check ? checkRisks : risks;
    for (const [name, pattern] of WHERE) if (pattern.test(path)) found.add(name);
    for (const [name, pattern] of WHAT) if (pattern.test(changed)) found.add(name);
    if (!check && careful.some((part) => path.includes(part))) risks.add(`${path}, which this project names as delicate`);
  }
  const lines = files.filter(({ path }) => !LOCK.test(path)).reduce((sum, one) => sum + one.lines, 0);
  const packages = files.some(({ path, changed }) => LOCK.test(path) || (/(^|\/)package\.json$/.test(path) && changed !== ""));
  const reasons = [
    ...(risks.size > 0 ? [`it touches ${[...risks].join(", ")}`] : []),
    ...(checkRisks.size > 0 ? [`a check script touches ${[...checkRisks].join(", ")}`] : []),
    ...(lines > MOST_LINES ? [`it changes ${lines} lines`] : []),
    ...(packages ? ["it changes the packages"] : []),
    ...(always ? ["a full check was asked for"] : []),
  ];
  return { lane: reasons.length > 0 ? "full" : "fast", deep: [...risks].some((name) => name !== PLAIN), screen: files.some(({ path }) => SCREEN.test(path)), why: reasons.join("; ") || `it is small and harmless (${lines} lines)` };
}

export function filesOf(patch) {
  return patch.split(/^diff --git /m).slice(1).map((part) => {
    const at = part.indexOf("\n@@");
    const header = at === -1 ? part : part.slice(0, at);
    const path = /^\+\+\+ ("?b\/.+?)\t?$/m.exec(header)?.[1]
      ?? /^--- ("?a\/.+?)\t?$/m.exec(header)?.[1]
      ?? /^.*? ("b\/(?:[^"\\\n]|\\.)*")(?=\n|$)/.exec(header)?.[1]
      ?? /^.* (b\/.+)(?=\n|$)/.exec(header)?.[1]
      ?? "";
    const changed = at === -1 ? [] : part.slice(at).split("\n").filter((line) => /^[+-]/.test(line));
    return { path: patchPath(path), lines: changed.length, changed: changed.join("\n") };
  });
}

function patchPath(path) {
  if (!path.startsWith('"')) return path.slice(2);
  return path.slice(3, -1).replace(/(?:\\[0-7]{3})+|\\(.)/g, (escaped, char) =>
    char === undefined
      ? Buffer.from(escaped.split("\\").slice(1).map((byte) => Number.parseInt(byte, 8))).toString("utf8")
      : PATH_ESCAPES[char] ?? char);
}
