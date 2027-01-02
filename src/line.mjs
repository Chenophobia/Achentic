import { GITHUB_RETRY_MS } from "./github.mjs";
import { codeOf, proofOf } from "./hub.mjs";

const OPEN = ["idea", "queued", "working", "github", "stopped"];

export class HubUnavailable extends Error {}

export const CALLS = ["claim", "ping", "report", "keep", "account", "hasCommit"];

export function answer(hub, machine, call, input) {
  if (call === "claim") return hub.claim(machine, input);
  if (call === "ping") return hub.ping(machine, input);
  if (call === "report") return hub.report(machine, input);
  if (call === "account") return hub.account();
  if (call === "hasCommit") return hub.hasCommit(input);
  if (call === "keep") return hub.store.all().filter((one) => OPEN.includes(one.status)).map((one) => one.id);
  throw new Error(`There is no call ${call}`);
}

export const localLine = (hub, name) => ({ name, ...Object.fromEntries(CALLS.map((call) => [call, async (input = {}) => answer(hub, name, call, input)])) });

export function remoteLine({ url, key, name, fetcher = fetch }) {
  const ask = async (call, input = {}) => {
    const timeout = call === "report" && input.kind === "pushed" ? GITHUB_RETRY_MS + 30_000 : 30_000;
    const response = await fetcher(new URL(`/worker/${call}`, url), { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(input), redirect: "error", signal: AbortSignal.timeout(timeout) }).catch((error) => {
      throw new HubUnavailable(error.message);
    });
    if (response.status === 401 && call !== "join") {
      const proof = proofOf(key);
      await ask("join", { name, proof });
      throw new Error(`this computer waits for you: open mission control and press Allow for ${name}, code ${codeOf(proof)}`);
    }
    if ([502, 503, 504].includes(response.status)) throw new HubUnavailable(`the Mac mini answered ${response.status}`);
    const said = await response.json().catch((error) => {
      if (response.ok || !(error instanceof SyntaxError)) throw new HubUnavailable(error.message);
      return {};
    });
    if (!response.ok) throw new Error(said.error ?? `the Mac mini answered ${response.status}`);
    return said.answer;
  };
  return { name, command: ask, ...Object.fromEntries(CALLS.map((call) => [call, (input) => ask(call, input)])) };
}
