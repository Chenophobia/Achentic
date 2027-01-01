import { codeOf, proofOf } from "./hub.mjs";

const OPEN = ["idea", "queued", "working", "github", "stopped"];

export class HubUnavailable extends Error {}

export const CALLS = ["claim", "ping", "report", "keep", "add", "list"];

export function answer(hub, machine, call, input) {
  if (call === "claim") return hub.claim(machine, input);
  if (call === "ping") return hub.ping(machine, input);
  if (call === "report") return hub.report(machine, input);
  if (call === "keep") return hub.store.all().filter((one) => OPEN.includes(one.status)).map((one) => one.id);
  if (call === "add") {
    const { project, text, title, idea, after, full, hard, front } = input;
    const made = hub.add({ project, text, title, idea, after, full, hard, by: idea ? "ai" : "owner", from: hub.store.machines.value[machine]?.name, ...(front ? { front: Date.now() } : {}) });
    return { id: made.id, title: made.title };
  }
  if (call === "list") return hub.store.all().map(({ id, project, status, note, title, stopReason }) => ({ id, project, status, note, title, stopReason }));
  throw new Error(`There is no call ${call}`);
}

export const localLine = (hub, name) => ({ name, ...Object.fromEntries(CALLS.map((call) => [call, async (input = {}) => answer(hub, name, call, input)])) });

export function remoteLine({ url, key, name, fetcher = fetch }) {
  const ask = async (call, input = {}) => {
    const response = await fetcher(new URL(`/worker/${call}`, url), { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(30_000) }).catch((error) => {
      throw new HubUnavailable(error.message);
    });
    if (response.status === 401 && call !== "join") {
      const proof = proofOf(key);
      await ask("join", { name, proof });
      throw new Error(`this computer waits for you: open mission control and press Allow for ${name}, code ${codeOf(proof)}`);
    }
    const said = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(said.error ?? `the Mac mini answered ${response.status}`);
    return said.answer;
  };
  return { name, ...Object.fromEntries(CALLS.map((call) => [call, (input) => ask(call, input)])) };
}
