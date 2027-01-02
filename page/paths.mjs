const slash = String.raw`[/\\]+`;
const root = String.raw`(?:[a-z]:${slash}|~${slash}|${slash}(?:Users|home|root|tmp|private${slash}(?:tmp|var${slash}folders)|var${slash}(?:tmp|folders))(?=${slash}|$|[^\w./\\-]))`;
const local = String.raw`(?:file:[/\\]{2}(?:localhost)?(?:[/\\](?=[a-z]:)|(?=${root})))?${root}`;
const pathStart = new RegExp(`^${local}`, "i");
const links = /!?\[[^\]\r\n]*\]\(\s*(<[^>\r\n]*>|(?:[^()\r\n]|\([^()\r\n]*\))*)\)/g;
const bare = String.raw`${local}[^\s<>()\[\]{}"'\x60]*`;
const delimited = String.raw`["'<\x60]\s*${local}[^"'<>\x60\r\n]*["'>\x60]`;
const paths = new RegExp(String.raw`(?<![\w/\\])(?:\([ \t]*${bare}[ \t]*\)|${delimited}|${bare}|[a-z][\w+.-]*://[^\s<>()"'\x60]+)`, "gi");
const localTarget = (target) => pathStart.test(target.trim().replace(/^</, ""));

export function withoutComputerPaths(text) {
  if (typeof text !== "string") return text;
  const labels = new Set();
  let clean = text.replace(/^[ \t]*(?:>[ \t]*)?\[([^\]\r\n]+)\]:[ \t]*(.+)$/gm, (line, label, target) => {
    if (!localTarget(target)) return line;
    labels.add(label.toLowerCase());
    return "";
  }).replace(links, (link, target) => localTarget(target) ? "" : link)
    .replace(/<a\b[^>]*\shref\s*=\s*(["'])(.*?)\1[^>]*>[\s\S]*?<\/a>/gi, (link, quote, target) => localTarget(target) ? "" : link);
  if (labels.size) clean = clean.replace(/!?\[([^\]\r\n]+)\](?:\[([^\]\r\n]*)\])?(?!\()/g,
    (link, words, label) => labels.has((label || words).toLowerCase()) ? "" : link);
  clean = clean
    .replace(paths, (path) => /^[a-z][\w+.-]*:\/\//i.test(path) && !pathStart.test(path) ? path : "");
  return clean === text ? text : clean.replace(/[ \t]+$/gm, "").trimStart();
}
