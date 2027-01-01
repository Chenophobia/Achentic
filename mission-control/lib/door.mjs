import { createPublicKey, verify } from "node:crypto";
import { BlockList, isIP } from "node:net";
import { networkInterfaces } from "node:os";
import { LOOPBACK } from "./origin.mjs";
import { askTailscale } from "./tailscale.mjs";

const PRIVATE_NETWORK = new BlockList();
PRIVATE_NETWORK.addSubnet("100.64.0.0", 10, "ipv4");
PRIVATE_NETWORK.addSubnet("fd7a:115c:a1e0::", 48, "ipv6");
const FORWARDED = /^(forwarded|via|x-real-ip|x-forwarded-.+|tailscale-.+|cf-.+)$/;
const OWN_NAME = /^(localhost|127(\.\d+){3}|\[::1\])$/;
const PRIVATE_NAME = /^([^.]+|\d+\.\d+\.\d+\.\d+)$|\.ts\.net$/;
const KEYS_KEPT_MS = 60 * 60_000;
const KEYS_AGAIN_MS = 60_000;
const TAILSCALE_AGAIN_MS = 30_000;

const plain = (address) => String(address ?? "").replace(/^::ffff:/, "");
const onPrivateNetwork = (address) => isIP(address) !== 0 && PRIVATE_NETWORK.check(address, `ipv${isIP(address)}`);
const decoded = (part) => JSON.parse(Buffer.from(part ?? "", "base64url"));
const fetchKeys = async (url) => (await (await fetch(url, { signal: AbortSignal.timeout(5000) })).json()).keys;

const addressesOf = (interfaces) => Object.values(interfaces()).flat().map((one) => one.address);

export function cameFromElsewhere(req, interfaces = networkInterfaces) {
  if (req.headers["cf-access-jwt-assertion"] !== undefined) return true;
  const from = plain(req.socket.remoteAddress);
  return !LOOPBACK.test(from) && from !== plain(req.socket.localAddress) && !addressesOf(interfaces).includes(from);
}

function hostOf(req) {
  try {
    return new URL(`http://${req.headers.host ?? ""}`).hostname;
  } catch {
    return "";
  }
}

function teamKeys(url, readKeys, now) {
  let held = new Map();
  let readAt = -Infinity;
  let reading;
  async function refresh() {
    readAt = now();
    try {
      const found = (await readKeys(url)).filter((key) => key.kty === "RSA");
      held = new Map(found.map((key) => [key.kid, createPublicKey({ key, format: "jwk" })]));
    } catch {}
  }
  return async (kid) => {
    const age = now() - readAt;
    if (!reading && (age >= KEYS_KEPT_MS || (!held.has(kid) && age >= KEYS_AGAIN_MS))) reading = refresh().finally(() => (reading = undefined));
    await reading;
    return held.get(kid);
  };
}

function tokenCheck({ team, aud, readKeys = fetchKeys }, now) {
  const name = String(team ?? "").toLowerCase().replace(/^https:\/\//, "").replace(/\/+$/, "").replace(/\.cloudflareaccess\.com$/, "");
  if (!/^[a-z0-9-]+$/.test(name) || !aud) return undefined;
  const issuer = `https://${name}.cloudflareaccess.com`;
  const keyFor = teamKeys(`${issuer}/cdn-cgi/access/certs`, readKeys, now);
  return async (token) => {
    const [head, body, signature, extra] = token.split(".");
    let header;
    let claims;
    try {
      header = decoded(head);
      claims = decoded(body);
    } catch {
      return "it is not a sign-in token";
    }
    if (extra !== undefined || header?.alg !== "RS256") return "it is not a sign-in token";
    const key = await keyFor(header.kid);
    if (key === undefined) return "the team's key for it could not be read";
    if (!verify("RSA-SHA256", Buffer.from(`${head}.${body}`), key, Buffer.from(signature ?? "", "base64url"))) return "its signature does not match";
    if (claims?.iss !== issuer || ![claims.aud].flat().includes(aud)) return "it was made for another team or application";
    return claims.exp * 1000 > now() ? undefined : "it has run out";
  };
}

async function answerOf(ask) {
  try {
    const status = await ask();
    if (status === undefined) return { addresses: [], why: "Tailscale is not installed" };
    const addresses = status.BackendState === "Running" ? (status.Self?.TailscaleIPs ?? []) : [];
    return { addresses, why: addresses.length > 0 ? undefined : "Tailscale is not connected" };
  } catch {
    return { addresses: [], why: "Tailscale gives no answer" };
  }
}

function keptAnswer(ask, say) {
  let latest;
  let first;
  async function refresh() {
    const answer = await answerOf(ask);
    if (latest && !latest.why !== !answer.why) say(answer.why ? `mission control closed the private network: ${answer.why}` : "mission control opens over the private network again");
    latest = answer;
    setTimeout(refresh, TAILSCALE_AGAIN_MS).unref();
  }
  return async () => {
    await (first ??= refresh());
    return latest;
  };
}

export function createDoor({ access = {}, interfaces = networkInterfaces, tailscale = askTailscale, now = Date.now, say = console.log } = {}) {
  const check = tokenCheck(access, now);
  const said = new Set();
  const confirmed = keptAnswer(tailscale, say);

  async function straight(req, from) {
    if (!onPrivateNetwork(from)) return false;
    const { addresses } = await confirmed();
    const onCards = addressesOf(interfaces).filter(onPrivateNetwork);
    return addresses.includes(plain(req.socket.localAddress)) && onCards.every((address) => addresses.includes(address));
  }

  async function signedIn(token, fromHere) {
    let reason = "it did not come through a tunnel on this machine";
    if (fromHere) reason = check ? await check(token) : "the public address is not set up here";
    if (reason !== undefined && !said.has(reason)) {
      said.add(reason);
      say(`mission control refused a sign-in at the public address: ${reason}`);
    }
    return reason === undefined;
  }

  async function admits(req) {
    const from = plain(req.socket.remoteAddress);
    const token = req.headers["cf-access-jwt-assertion"];
    if (token !== undefined) return signedIn(String(token), LOOPBACK.test(from));
    const forwarded = Object.keys(req.headers).filter((name) => FORWARDED.test(name));
    if (forwarded.some((name) => name.startsWith("cf-"))) return false;
    if (forwarded.length === 0 && LOOPBACK.test(from)) return OWN_NAME.test(hostOf(req));
    if (!PRIVATE_NAME.test(hostOf(req))) return false;
    if (!LOOPBACK.test(from)) return forwarded.length === 0 && straight(req, from);
    const client = String(req.headers["x-forwarded-for"] ?? "").split(",").at(-1).trim();
    return req.headers["tailscale-user-login"] !== undefined && req.headers["tailscale-funnel-request"] === undefined && onPrivateNetwork(client) && (await confirmed()).addresses.length > 0;
  }

  async function words() {
    const { why } = await confirmed();
    const ways = [why === undefined && "the private network (Tailscale)", check !== undefined && "the public address with its sign-in (Cloudflare Access)"].filter(Boolean);
    const half = check === undefined && (access.team || access.aud) ? " The public address is not set up yet: check ACHENTIC_MC_ACCESS_TEAM, the team name, and ACHENTIC_MC_ACCESS_AUD. Both are needed." : "";
    const closed = why === undefined ? "" : ` The private network is closed: ${why}.`;
    if (ways.length > 0) return `mission control opens on this machine, and over ${ways.join(" and ")}.${half}${closed}`;
    return `mission control opens on this machine only. To open it from a phone or another computer, set up one of two ways: sign this machine in to Tailscale, or put ACHENTIC_MC_ACCESS_TEAM and ACHENTIC_MC_ACCESS_AUD in ~/.achentic/env for a public address with Cloudflare Access. Steps: setup/SETUP.md, "Signing in to mission control".${half}${closed}`;
  }

  return { admits, words };
}

export const doorFrom = (env) => createDoor({ access: { team: env.ACHENTIC_MC_ACCESS_TEAM, aud: env.ACHENTIC_MC_ACCESS_AUD } });
