import { turnWait } from "./workers.mjs";

const throughGitHub = (entry) => entry?.status === "merging" && entry.proof === "github";
const withJudge = ({ verifying, judged, passed }) => (verifying ?? judged ?? passed) !== undefined;

export const inLine = (entry) => throughGitHub(entry) && entry.lined !== undefined;

function keepsTurn({ tickets, working = {} }, id, isPaused) {
  if (working[id] !== undefined) return working[id].decision !== undefined || withJudge(working[id]);
  const entry = tickets[id];
  if (entry?.status !== "resume") return throughGitHub(entry);
  return withJudge(entry) && entry.notBefore === undefined && !isPaused(id);
}

export function turnOf(state, isPaused = () => false) {
  if (state.turn !== undefined && keepsTurn(state, state.turn, isPaused)) return state.turn;
  const ids = Object.keys(state.tickets).filter((id) => throughGitHub(state.tickets[id]));
  const place = (id) => [inLine(state.tickets[id]) ? 1 : 0, state.tickets[id].front ? 0 : 1, state.tickets[id].lined ?? ""].join(" ");
  return ids.sort((a, b) => place(a).localeCompare(place(b)))[0];
}

export const lineWords = (id, ahead) => (ahead === id ? "Its turn to merge has come" : turnWait(ahead));
