import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanEnv, run, tail } from "./run.mjs";
import { writeWhole } from "./files.mjs";
import { redact } from "./security/keys.mjs";

const TEXTS = new URL("../agents/", import.meta.url);
const IDLE_MS = 15 * 60_000;
const LONGEST_MS = 90 * 60_000;
const HOUR_MS = 60 * 60_000;
const LIMIT = /\b(?:session|usage|weekly|rate|5-hour) limit\b|\bhit your limit\b|too many requests|\bquota\b|\b429\b/i;
const SIGN_IN = /not logged in|please (?:run|log in|sign in)|\blog ?in again\b|authenticat|oauth|invalid (?:api key|x-api-key|bearer)|unauthorized|\b401\b/i;
const RESET = /resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i;
const SECRET_PLACES = ["~/.ssh", "~/.aws", "~/.gnupg", "~/.config/gh", "~/Library/Keychains", "~/.achentic/env", "~/.achentic/sensor-logins.txt", "~/.achentic/hub/private", "~/.netrc", "~/.claude/.credentials.json", "~/.codex/auth.json", "~/.grok"];
const LOOKING = ["Read", "Glob", "Grep", "Bash", "WebSearch", "WebFetch"];
const SEARCHER = { search: { description: "Finds where something is in the code and answers in a few lines.", prompt: "Find what you are asked for and answer in a few lines with the files and line numbers. Change nothing.", model: "claude-haiku-5-5", tools: ["Read", "Glob", "Grep"] } };

export const textOf = (name) => readFileSync(new URL(`${name}.md`, TEXTS), "utf8");

export const DEFAULTS = {
  claude: { builder: "claude-sonnet-5-6", checker: "claude-opus-5-6", effort: { builder: "medium", hard: "high", checker: "medium", deep: "xhigh" }, keys: ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY", "CLAUDE_CONFIG_DIR"] },
  codex: { builder: "gpt-6.2-sol", checker: "gpt-6.3-astra", effort: { builder: "medium", hard: "high", checker: "medium", deep: "high" }, keys: ["CODEX_API_KEY", "OPENAI_API_KEY", "CODEX_HOME"] },
  grok: { effort: { builder: "medium", hard: "high", checker: "medium", deep: "high" }, keys: ["XAI_API_KEY"] },
};

function claudeSettings({ tree, writable, boxed, look }) {
  const closed = SECRET_PLACES.map((place) => `Read(${place}/**)`).concat(SECRET_PLACES.map((place) => `Read(${place})`));
  const box = {
    enabled: true,
    failIfUnavailable: true,
    autoAllowBashIfSandboxed: true,
    allowUnsandboxedCommands: false,
    filesystem: { denyRead: SECRET_PLACES, allowWrite: [tree, ...writable], denyWrite: writable.flatMap((path) => [join(path, "config"), join(path, "hooks")]) },
    network: { allowedDomains: ["registry.npmjs.org"], allowLocalBinding: true },
  };
  return {
    permissions: { deny: [...closed, "Edit(~/.claude/**)", ...(look ? ["Edit", "Write"] : [])] },
    ...(boxed && { sandbox: box }),
    ...(look && { env: {
      BASH_DEFAULT_TIMEOUT_MS: "120000",
      BASH_MAX_TIMEOUT_MS: "120000",
      CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: "1",
    } }),
  };
}

function claude(job, session) {
  const settings = join(job.scratch, "claude-settings.json");
  const helpers = join(job.scratch, "claude-helpers.json");
  const rules = join(job.scratch, "rules.md");
  writeWhole(settings, JSON.stringify(claudeSettings(job)));
  writeWhole(helpers, JSON.stringify(SEARCHER));
  writeWhole(rules, job.rules);
  const tools = job.reading ? [] : job.look ? LOOKING : [...LOOKING, "Edit", "Write", "Agent"];
  let id = session;
  let answer;
  let restoresUsage = false;
  return {
    env: job.look && job.reading ? { CLAUDE_CODE_DISABLE_DEFERRED_TOOL_RESUME: "1" } : undefined,
    args: ["-p", "--model", job.model, "--effort", job.effort, "--permission-mode", job.look || job.reading ? "dontAsk" : "acceptEdits", "--tools", tools.join(","), "--allowedTools", tools.join(","), "--strict-mcp-config", "--settings", settings, "--append-system-prompt-file", rules, ...(job.look || job.reading ? [] : ["--agents", helpers]), ...(session ? ["--resume", session] : ["--session-id", (id = randomUUID())]), "--output-format", "stream-json", "--verbose"],
    input: job.prompt,
    hear(event) {
      if (event.type === "system" && event.subtype === "init") {
        const [major, minor, patch] = String(event.claude_code_version ?? "").split(".").map(Number);
        restoresUsage = major > 2 || (major === 2 && (minor > 1 || (minor === 1 && patch >= 277)));
      }
      if (event.type === "result") answer = event;
      return event.type === "assistant" ? event.message?.content?.filter((one) => one.type === "tool_use").map((one) => doing(one.name, one.input)) : undefined;
    },
    read() {
      const byModel = sum(Object.values(answer?.modelUsage ?? {}).map(({ inputTokens, outputTokens, cacheReadInputTokens, cacheCreationInputTokens }) =>
        sum([inputTokens, outputTokens, cacheReadInputTokens, cacheCreationInputTokens])));
      const current = answer?.session_id ?? id;
      return { session: current, text: String(answer?.result ?? ""), failed: answer === undefined || answer.is_error === true,
        tokens: byModel ?? sum([answer?.usage?.input_tokens, answer?.usage?.output_tokens, answer?.usage?.cache_read_input_tokens, answer?.usage?.cache_creation_input_tokens]),
        cumulative: restoresUsage && byModel !== undefined, resumed: Boolean(session && current === session) };
    },
  };
}

function codex(job, session) {
  let id = session;
  let text = "";
  let error;
  let usage;
  let completed = false;
  const box = job.reading ? ["-c", 'sandbox_mode="read-only"'] : job.boxed ? ["-c", `sandbox_mode="workspace-write"`, "-c", "sandbox_workspace_write.network_access=true", "-c", `sandbox_workspace_write.writable_roots=${JSON.stringify(job.writable)}`] : ["--dangerously-bypass-approvals-and-sandbox"];
  const shared = ["--json", "--skip-git-repo-check", ...(job.model ? ["-m", job.model] : []), "--effort", job.effort, "-c", `approval_policy="never"`, ...box];
  return {
    args: session ? ["exec", "resume", ...shared, session, "-"] : ["exec", ...shared, "-"],
    input: `${job.rules}\n\n${job.prompt}`,
    hear(event) {
      if (event.type === "thread.started") id = event.thread_id;
      if (event.type === "turn.completed") {
        completed = true;
        usage = event.usage;
      }
      if (event.type === "turn.failed" || event.type === "error") error = event.error?.message ?? event.message;
      if (event.type === "item.completed" && event.item?.type === "agent_message") text = event.item.text;
      return event.type === "item.started" && event.item?.type === "command_execution" ? running(event.item.command) : event.type === "item.started" && event.item?.type === "file_change" ? { what: "Changes the code" } : undefined;
    },
    read: () => ({ session: id, text: text || String(error ?? ""), failed: !completed,
      tokens: sum([usage?.input_tokens, usage?.output_tokens]), resumed: Boolean(session && id === session) }),
  };
}

function grok(job, session) {
  const id = session ?? randomUUID();
  const asked = join(job.scratch, "prompt.md");
  writeWhole(asked, `${job.rules}\n\n${job.prompt}`);
  let text = "";
  let ended;
  let error;
  return {
    args: ["--prompt-file", asked, ...(job.model ? ["-m", job.model] : []), "--reasoning-effort", job.effort, "--always-approve", ...(job.boxed || job.reading ? ["--sandbox", "enabled"] : []), ...(session ? ["-r", session] : ["-s", id]), "--output-format", "streaming-json"],
    hear(event) {
      if (event.type === "text") text += event.data;
      if (event.type === "tool_call") text = "";
      if (event.type === "end") ended = event;
      if (event.type === "error") error = event.message;
      return event.type === "tool_call" ? { what: "Works", detail: event.toolName } : undefined;
    },
    read: () => ({ session: ended?.sessionId ?? id, text: text || String(error ?? ""), failed: ended === undefined || error !== undefined,
      tokens: sum(Object.entries(ended?.usage ?? {}).filter(([name]) => /_?tokens$/i.test(name)).map(([, count]) => count)) }),
  };
}

const CONNECTORS = { claude, codex, grok };

const short = (text) => String(text ?? "").split("\n")[0].slice(0, 90);
const sum = (counts) => {
  const known = counts.filter((count) => Number.isSafeInteger(count) && count >= 0);
  return known.length ? known.reduce((total, count) => total + count, 0) : undefined;
};

const COMMANDS = [
  [/\/look\b/, "Looks at the app in the browser"],
  [/drive\.mjs|playwright|cypress/i, "Runs the browser test"],
  [/\bgates\b|\blint\b|biome|\btsc\b|eslint/i, "Runs the code checks"],
  [/vitest|jest|--test\b|\btest\b/i, "Runs tests"],
  [/git\b.*\bcommit\b/, "Saves the work"],
  [/git\b.*\b(?:diff|log|show|status)\b/, "Looks at the change"],
  [/npm(?:\.cmd)? (?:ci|i|install)\b/, "Gets the packages"],
  [/\bbuild\b/i, "Builds the app"],
  [/get-content|get-childitem|select-string|\b(?:cat|sed|rg|grep|ls|find|head|tail)\b/i, "Reads the code"],
];

function running(command = "") {
  const shell = /^(?:"[^"]*[\\/])?(?:\S*[\\/])?(?:powershell|pwsh|bash|sh)(?:\.exe)?"?\s+-(?:command|[a-z]+)\s+(['"])([\s\S]*)\1$/i.exec(command);
  const text = (shell?.[2] ?? command).trim();
  const what = COMMANDS.find(([pattern]) => pattern.test(text))?.[1] ?? "Runs a command";
  const sensitive = /\b(?:authorization|bearer|password|passwd|secret|[\w-]*(?:api.?key|token))\b[\s"']*[:=\s]|\bhttps?:\/\/[^/\s]+@/i;
  return { what, command: text && !sensitive.test(text) && redact(text) === text ? text : undefined };
}

function doing(name, input = {}) {
  const file = short(String(input.file_path ?? "").split(/[\\/]/).at(-1));
  if (name === "Bash") return running(input.command);
  if (name === "Edit" || name === "Write") return { what: "Changes the code", detail: file };
  return { what: "Reads the code", detail: name === "Read" ? file : undefined };
}

export function limitEnds(text, now = Date.now()) {
  const found = RESET.exec(text);
  if (!found) return now + HOUR_MS / 2;
  const [, hour, minute = "0", half] = found;
  const at = new Date(now);
  at.setHours((Number(hour) % (half ? 12 : 24)) + (half?.toLowerCase() === "pm" ? 12 : 0), Number(minute), 0, 0);
  if (at.getTime() <= now) at.setDate(at.getDate() + 1);
  return Math.min(at.getTime() + 60_000, now + 6 * HOUR_MS);
}

export function troubleIn(text, now) {
  if (LIMIT.test(text)) return { kind: "limit", until: limitEnds(text, now) };
  if (SIGN_IN.test(text)) return { kind: "signin", until: (now ?? Date.now()) + 10 * 60_000 };
  return undefined;
}

export async function askAgent(ai, job) {
  const make = CONNECTORS[ai.kind];
  if (!make) throw new Error(`Achentic has no connector for ${ai.kind}`);
  const known = DEFAULTS[ai.kind];
  const role = job.look ? "checker" : "builder";
  const level = job.look ? (job.deep ? "deep" : "checker") : job.hard ? "hard" : "builder";
  const asked = { ...job, rules: textOf("rules"), model: ai[role] ?? known[role], effort: ai.effort?.[level] ?? known.effort[level], boxed: !ai.unboxed };
  const started = Date.now();
  const connector = make(asked, job.session);
  let session;
  const note = () => {
    const { session: now } = connector.read();
    if (now && now !== session) job.onSession?.((session = now));
  };
  note();
  const [program, ...before] = [ai.command ?? ai.kind].flat();
  const outcome = await run(program, [...before, ...connector.args], {
    cwd: job.tree,
    input: connector.input,
    env: cleanEnv({ ...job.env, ...connector.env, ACHENTIC_AGENT: "1" }, known.keys),
    timeoutMs: LONGEST_MS,
    deadline: job.deadline,
    idleMs: ai.idleMs ?? IDLE_MS,
    signal: job.signal,
    watch: job.watch,
    onCleanup: job.onCleanup,
    onLine(line) {
      try {
        const doingNow = connector.hear(JSON.parse(line));
        for (const activity of [doingNow].flat()) job.onNote?.(activity);
        note();
      } catch {}
    },
  });
  const said = connector.read();
  const result = { ...said, model: asked.model ?? ai.kind, effort: asked.effort, ms: Date.now() - started };
  if (outcome.stopped) return { ...result, ok: false, trouble: { kind: "stopped" } };
  if (outcome.expired) return { ...result, ok: false, trouble: { kind: "expired" } };
  if (outcome.timedOut) return { ...result, ok: false, trouble: { kind: "hang" } };
  if (!said.failed) return { ...result, ok: true };
  const words = `${said.text}\n${tail(outcome.stderr, 10)}`.trim() || `it ended with ${outcome.code} and said nothing`;
  return { ...result, ok: false, error: words, trouble: troubleIn(words) ?? { kind: "error" } };
}
