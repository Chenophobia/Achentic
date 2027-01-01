import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { cleanEnv, family, sleep } from "./run.mjs";
import { openGroups } from "./windows.mjs";

const PLACES = [
  process.env.ACHENTIC_CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/opt/pw-browsers/chromium",
  process.env.ProgramFiles && join(process.env.ProgramFiles, "Google/Chrome/Application/chrome.exe"),
  process.env["ProgramFiles(x86)"] && join(process.env["ProgramFiles(x86)"], "Microsoft/Edge/Application/msedge.exe"),
];
const ANSWER_MS = 20_000;
const SETTLE_MS = 400;
const MOST_TEXT = 6000;
const PHONE = 900;

export const chromeAt = () => PLACES.find((file) => file && existsSync(file));

function wire(child) {
  const waiting = new Map();
  const ears = [];
  let count = 0;
  let partial = "";
  child.stdio[4].setEncoding("utf8").on("data", (chunk) => {
    const parts = `${partial}${chunk}`.split("\0");
    partial = parts.pop();
    for (const part of parts) {
      const message = JSON.parse(part);
      const wait = waiting.get(message.id);
      waiting.delete(message.id);
      if (!wait) for (const ear of ears) ear(message);
      else if (message.error) wait.reject(new Error(message.error.message));
      else wait.resolve(message.result);
    }
  });
  child.stdio[3].on("error", () => {});
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++count;
    const timer = setTimeout(() => waiting.delete(id) && reject(new Error(`the browser did not answer to ${method}`)), ANSWER_MS);
    const settle = (act) => (value) => (clearTimeout(timer), act(value));
    waiting.set(id, { resolve: settle(resolve), reject: settle(reject) });
    child.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
  });
  return { send, hear: (ear) => ears.push(ear) };
}

const FIND = `(wanted) => {
  const seen = (one) => one.getClientRects().length > 0;
  let found;
  try { found = [...document.querySelectorAll(wanted)].find(seen); } catch {}
  const words = (one) => (one.innerText || one.value || one.getAttribute("aria-label") || one.placeholder || "").trim();
  const all = [...document.querySelectorAll("button,a,input,select,textarea,summary,label,[role],[onclick],[tabindex]")].filter(seen);
  found ??= all.find((one) => words(one) === wanted) ?? all.find((one) => words(one).includes(wanted)) ?? [...document.querySelectorAll("body *")].filter(seen).findLast((one) => words(one) === wanted);
  if (!found) return null;
  found.scrollIntoView({ block: "center" });
  const box = found.getBoundingClientRect();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}`;

function startBrowser(chrome, { profile, watch, hear }) {
  mkdirSync(profile, { recursive: true });
  const args = ["--headless=new", "--remote-debugging-pipe", "--mute-audio", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-dev-shm-usage", "--use-mock-keychain", `--user-data-dir=${profile}`, "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1", ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), "about:blank"];
  const since = Date.now();
  const child = spawn(chrome, args, { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], detached: process.platform !== "win32", windowsHide: true, env: cleanEnv() });
  child.on("error", () => {});
  const people = family(watch, { folder: profile, since, root: child.pid });
  const wires = wire(child);
  wires.hear(hear);
  return { ...wires, end: people.end };
}

export async function startLook({ port, folder, watch, ports = [port - 9, port - 1] }) {
  const chrome = chromeAt();
  if (!chrome) return undefined;
  let browser;
  let page;
  let errors = [];
  let pictures = 0;
  const allowed = (url) => {
    const { protocol, hostname, port: asked } = new URL(url);
    return protocol === "http:" && ["127.0.0.1", "localhost"].includes(hostname) && Number(asked) >= ports[0] && Number(asked) <= ports[1];
  };
  const hear = ({ method, params, sessionId }) => {
    if (!page || sessionId !== page) return;
    if (method === "Runtime.exceptionThrown") errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === "Runtime.consoleAPICalled" && params.type === "error") errors.push(params.args.map((one) => one.value ?? one.description).join(" "));
    if (method === "Network.responseReceived" && params.response.status >= 400) errors.push(`${params.response.status} ${params.response.url}`);
    if (method === "Page.javascriptDialogOpening") browser.send("Page.handleJavaScriptDialog", { accept: true }, page).catch(() => {});
    if (method === "Fetch.requestPaused") {
      const open = /^(data|blob):/.test(params.request.url) || allowed(params.request.url);
      browser.send(open ? "Fetch.continueRequest" : "Fetch.failRequest", { requestId: params.requestId, ...(open ? {} : { errorReason: "AccessDenied" }) }, page).catch(() => {});
    }
  };
  const on = (method, params) => browser.send(method, params, page);

  async function open() {
    if (process.platform === "win32") await openGroups();
    browser ??= startBrowser(chrome, { profile: join(folder, "browser"), watch, hear });
    const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
    page = (await browser.send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
    await Promise.all([on("Page.enable"), on("Runtime.enable"), on("Network.enable"), on("Fetch.enable", { patterns: [{ urlPattern: "*" }] })]);
  }

  async function value(expression) {
    const { result, exceptionDetails } = await on("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  async function settled() {
    const deadline = Date.now() + ANSWER_MS / 2;
    while (Date.now() < deadline && (await value("document.readyState").catch(() => "")) !== "complete") await sleep(50);
    await sleep(SETTLE_MS);
  }

  async function click(wanted) {
    const at = await value(`(${FIND})(${JSON.stringify(wanted)})`);
    if (!at) throw new Error(`Nothing to click is called ${wanted}`);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await on("Input.dispatchMouseEvent", { type, ...at, button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1 });
  }

  const KEYS = { Enter: [13, "\r"], Escape: [27], Tab: [9], Backspace: [8], ArrowUp: [38], ArrowDown: [40], ArrowLeft: [37], ArrowRight: [39], " ": [32, " "] };
  async function press(key) {
    const [code = key.toUpperCase().charCodeAt(0), text = key.length === 1 ? key : undefined] = KEYS[key] ?? [];
    await on("Input.dispatchKeyEvent", { type: "keyDown", key, windowsVirtualKeyCode: code, text });
    await on("Input.dispatchKeyEvent", { type: "keyUp", key, windowsVirtualKeyCode: code });
  }

  async function act(step) {
    if (step.click) await click(step.click);
    if (step.type) {
      await click(step.type[0]);
      await on("Input.insertText", { text: step.type[1] });
    }
    if (step.press) await press(step.press);
    if (step.wait) await sleep(Math.min(Number(step.wait) || 0, 10_000));
    await settled();
  }

  async function view({ url, size = "1280x800", do: steps = [] }) {
    if (!page) await open();
    const [width, height] = size.split("x").map(Number);
    if (!(width >= 200 && width <= 4000 && height >= 200 && height <= 4000)) throw new Error("size is written like 390x844");
    const small = width < PHONE;
    await on("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: small });
    await on("Emulation.setTouchEmulationEnabled", { enabled: small });
    if (url) {
      if (!allowed(url)) throw new Error(`Only http://127.0.0.1 on the ports ${ports[0]} to ${ports[1]} can be opened`);
      errors = [];
      const { errorText } = await on("Page.navigate", { url });
      if (errorText) throw new Error(`${url} did not open: ${errorText}`);
    }
    await settled();
    for (const step of steps) await act(step);
    const seen = await value("({ url: location.href, title: document.title, text: document.body?.innerText ?? '', sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 })");
    const { data } = await on("Page.captureScreenshot", { format: "png" });
    const picture = join(folder, `look-${++pictures}.png`);
    writeFileSync(picture, Buffer.from(data, "base64"));
    return { url: seen.url, title: seen.title, text: seen.text.slice(0, MOST_TEXT), scrollsSideways: seen.sideways, errors: [...new Set(errors)].slice(0, 20), picture };
  }

  let turn = Promise.resolve();
  const server = createServer(async (req, res) => {
    const reply = (status, body) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body, null, 2));
    if (req.method !== "POST" || req.url !== "/look") return reply(404, { error: "POST /look" });
    let text = "";
    for await (const chunk of req) text += chunk;
    turn = turn.then(async () => reply(200, await view(JSON.parse(text || "{}")))).catch((error) => reply(400, { error: error.message }));
    await turn;
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", resolve));
  return {
    async close() {
      server.close();
      server.closeAllConnections();
      await turn;
      await browser?.end();
    },
  };
}
