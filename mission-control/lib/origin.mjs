export const LOOPBACK = /^(::1$|(::ffff:)?127\.)/;

const BROWSERS = [
  [/HeadlessChrome/, "a headless browser"],
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\//, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|Chromium\/|CriOS\//, "Chrome"],
  [/Version\/.*Safari\//, "Safari"],
  [/^Mozilla\//, "a browser"],
];
const COMMAND_LINE = /^(curl|wget|node|undici|python|httpie|go-http-client)\b/i;

function programOf(line) {
  if (!line) return "a program that does not name itself";
  if (COMMAND_LINE.test(line)) return "a command line program";
  const name = BROWSERS.find(([pattern]) => pattern.test(line))?.[1];
  if (name === undefined) return "another program";
  if (name === "a headless browser") return name;
  if (/iPad|Tablet|Android(?!.*Mobile)/.test(line)) return `${name} on a tablet`;
  return `${name} on a ${/iPhone|Mobile/.test(line) ? "phone" : "computer"}`;
}

function onThisMachine({ headers, socket }) {
  if (headers["x-forwarded-for"] !== undefined || headers.forwarded !== undefined) return false;
  return LOOPBACK.test(socket.remoteAddress ?? "") || socket.remoteAddress === socket.localAddress;
}

export function originOf(req) {
  return `${onThisMachine(req) ? "this machine" : "another device"}, ${programOf(req.headers["user-agent"])}`;
}
