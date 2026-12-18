import { readFileSync } from "node:fs";

const FILE = new URL("../review/checklist.json", import.meta.url);
const CHECK_LINE = /^CHECK ([a-z][a-z0-9-]*)(?: ([^:\n]+))?: (PASS|FAIL|N\/A)\b[ \t]*(?:[-–—:][ \t]*)?(.*)$/gm;
const GATE_LINE = /^gate: (.+?)\s*$/gm;
const FLOW_LINE = /^\[([\w.-]+)\] (PASS|FAIL)\b:?[ \t]*(.*)$/gm;
const STATES = { PASS: "pass", FAIL: "fail", "N/A": "na" };
const MARKS = { pass: "✅ pass", fail: "❌ fail", na: "➖ n.a.", missing: "❔ not reported" };
const REPORT_LIMIT = 20_000;

export function checklistItems() {
  return JSON.parse(readFileSync(FILE, "utf8"));
}

export function verifierAsk(items) {
  const asked = items.filter((item) => item.from === "verifier");
  return [
    "Just above the VERDICT line give the review checklist: lines of the exact form CHECK <key>: PASS - <reason>, CHECK <key>: FAIL - <reason> or CHECK <key>: N/A - <reason>, with the reason in one plain sentence on the same line.",
    "PASS means a run or the diff proved it, N/A means it does not apply or you could not check it and the reason says which, and any FAIL means the verdict is FAIL.",
    `Give every one of these, in this order, and no others: ${asked.map((item) => `${item.key}${item.each ? " <number>" : ""} (${item.ask})`).join("; ")}.`,
  ].join(" ");
}

function exitOf(text) {
  const code = text.match(/^exit (\d+)\s*$/m)?.[1];
  return code === undefined ? undefined : Number(code);
}

function commandOf(text) {
  return text.match(/^\$ (.+)$/m)?.[1] ?? "the command";
}

function whole(item, text) {
  const code = exitOf(text);
  return [{ key: item.key, label: item.label, state: code === 0 ? "pass" : "fail", reason: `${commandOf(text)} exited ${code ?? "without a code"}` }];
}

function gateRows(item, text) {
  if (!text) return [{ key: item.key, label: item.label, state: "missing", reason: "no gate output was saved" }];
  const names = [...text.matchAll(GATE_LINE)].map((match) => match[1]);
  if (names.length === 0) return whole(item, text);
  const green = exitOf(text) === 0;
  return names.map((name, index) => {
    const failed = !green && index === names.length - 1;
    return { key: item.key, label: `${item.label}: ${name}`, state: failed ? "fail" : "pass", reason: failed ? `${commandOf(text)} stopped here` : `ran clean in ${commandOf(text)}` };
  });
}

function flowRows(item, text) {
  if (!text) return [{ key: item.key, label: item.label, state: "na", reason: "no browser drive was run for this ticket" }];
  const flows = [...text.matchAll(FLOW_LINE)];
  if (flows.length === 0) return whole(item, text);
  return flows.map(([, name, result, detail]) => ({ key: item.key, label: `${item.label}: ${name}`, state: STATES[result], reason: detail.trim() || `${result === "PASS" ? "passed" : "failed"} in ${commandOf(text)}` }));
}

function verifierRows(item, verdict) {
  const found = [...verdict.matchAll(CHECK_LINE)].filter((match) => match[1] === item.key);
  if (found.length === 0) return [{ key: item.key, label: item.label, state: "missing", reason: "the verifier gave no line for this" }];
  return found.map(([, , name, result, reason]) => ({ key: item.key, label: name ? `${item.label} ${name.trim()}` : item.label, state: STATES[result], reason: reason.trim() }));
}

function arenaRows(item, { adr, adrPath, runs }) {
  const front = (name) => adr?.match(new RegExp(`^${name}:[ \\t]*(.+?)[ \\t]*$`, "m"))?.[1] ?? "";
  if (adr) {
    return [
      { key: item.key, label: `${item.label}: lenses`, state: "pass", reason: front("lenses").replace(/^\[|\]$/g, "") },
      { key: item.key, label: `${item.label}: winner`, state: "pass", reason: front("winner").replace(/^"|"$/g, "") },
      { key: item.key, label: `${item.label}: decision record`, state: "pass", reason: adrPath, path: adrPath },
    ];
  }
  const ran = runs.some((run) => run.role === "researcher");
  return [{ key: item.key, label: item.label, state: ran ? "missing" : "na", reason: ran ? "researchers ran but no decision record was written" : "the ticket did not ask for an arena" }];
}

const ROWS = {
  gates: (item, source) => gateRows(item, source.gates),
  browser: (item, source) => flowRows(item, source.browser),
  verifier: (item, source) => verifierRows(item, source.verdict ?? ""),
  arena: arenaRows,
};

function spent(runs) {
  const byRole = {};
  for (const run of runs) byRole[run.role] = (byRole[run.role] ?? 0) + (run.costUsd ?? 0);
  return { attempts: Math.max(0, ...runs.map((run) => run.attempt ?? 0)), costUsd: runs.reduce((total, run) => total + (run.costUsd ?? 0), 0), byRole };
}

export function checklist(items, source) {
  const runs = source.runs ?? [];
  return {
    verdict: [...(source.verdict ?? "").matchAll(/^VERDICT: (\S+)\s*$/gm)].at(-1)?.[1],
    rows: items.flatMap((item) => ROWS[item.from]?.(item, { ...source, runs }) ?? []),
    ...spent(runs),
  };
}

function cell(text) {
  return String(text ?? "").replaceAll("|", "\\|").replace(/\s+/g, " ").trim();
}

function usd(amount) {
  return `$${amount.toFixed(2)}`;
}

export function spentLine(list) {
  const roles = Object.entries(list.byRole).filter(([, amount]) => amount > 0).map(([role, amount]) => `${role} ${usd(amount)}`);
  if (list.attempts === 0) return "Attempts and cost: no record of the agent runs on this machine";
  return `Attempts: ${list.attempts} · Cost: ${usd(list.costUsd)}${roles.length > 1 ? ` (${roles.join(", ")})` : ""}`;
}

export function marker(id) {
  return `<!-- achentic-checklist ${id} -->`;
}

export function markdown({ id, title, verdict = "", link = () => undefined }, list) {
  const count = (state) => list.rows.filter((row) => row.state === state).length;
  const tally = ["pass", "fail", "na", "missing"].filter((state) => count(state) > 0).map((state) => `${count(state)} ${MARKS[state].slice(2)}`).join(", ");
  const why = (row) => (row.path && link(row.path) ? `[${cell(row.reason)}](${link(row.path)})` : cell(row.reason));
  const report = verdict.trim().length > REPORT_LIMIT ? `${verdict.trim().slice(0, REPORT_LIMIT)}\n\n(cut here; the rest is in the repository)` : verdict.trim();
  return [
    marker(id),
    `### ${id} ${title}: ${list.verdict ?? "no verdict"}`,
    "",
    `Review by the orchestrator and a non-author verifier on the build machine. ${tally}.`,
    "",
    "| Check | Result | Why |",
    "|---|---|---|",
    ...list.rows.map((row) => `| ${cell(row.label)} | ${MARKS[row.state]} | ${why(row)} |`),
    "",
    spentLine(list),
    ...(report ? ["", "<details><summary>The verifier's report in full</summary>", "", report, "", "</details>"] : []),
    "",
  ].join("\n");
}
