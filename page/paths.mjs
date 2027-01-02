const slash = String.raw`[/\\]+`;
const drive = String.raw`(?:${slash})?[a-z]:${slash}`;
const root = String.raw`(?:${drive}|~${slash}|${slash}(?:Users|home|root|tmp|private${slash}(?:tmp|var${slash}folders)|var${slash}(?:tmp|folders))(?=${slash}|$|[^\w./\\-]))`;
const file = String.raw`file:[/\\]{2}(?:localhost)?`;
const local = String.raw`(?:${file}(?=${root}))?${root}`;
const pathStart = new RegExp(`^${local}`, "i");
const links = /!?\[[^\]\r\n]*\]\(\s*(<[^>\r\n]*>|(?:[^()\r\n]|\([^()\r\n]*\))*)\)/g;
const home = String.raw`(?:${drive}Users|${slash}(?:Users|home))${slash}`;
const tail = String.raw`\S*`;
const userPath = String.raw`(?:${file}(?=${home}))?${home}[^/\\\r\n]+(?:${slash}${tail})?`;
const delimited = [['"', '"'], ["'", "'"], ["\\x60", "\\x60"], ["<", ">"], ["\\[", "\\]"], ["\\(", "\\)"], ["\\{", "\\}"]]
  .map(([open, close]) => String.raw`${open}[ \t]*${local}[^${close}\r\n]*${close}`).join("|");
const paths = new RegExp(String.raw`(?<![\w/\\])(${delimited}|${userPath}|${local}${tail}|[a-z][\w+.-]*://[^\s<>()"'\x60]+)([ \t]*)`, "gi");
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
  clean = clean.replace(paths, (match, path, space, at, source) => {
    if (/^[a-z][\w+.-]*:\/\//i.test(path) && !pathStart.test(path)) return match;
    return /[ \t]/.test(source.charAt(at - 1)) ? "" : space;
  });
  return clean === text ? text : clean.replace(/[ \t]+$/gm, "").trimStart();
}
