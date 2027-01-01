import { request } from "../../orchestrator/lib/decisions.mjs";
import { writeLog } from "../../orchestrator/lib/state.mjs";
import { closeForGood, openQuestion, record } from "../../orchestrator/lib/yes.mjs";
import { listApps } from "./data.mjs";
import { applySoon, askSoon } from "./decide.mjs";
import { queueBoard } from "./queue.mjs";

export const ANSWERS = ["yes", "no", "more"];

const PICKS = ["foreman", "checker"];
const ON_YES = { stuck: "retry", merge: "merge" };
const ON_GITHUB = { error: "This one is answered in its pull request on GitHub." };
const QUESTION_LIMIT = 2000;
const GONE = { error: "This does not wait for an answer. It may have had one already." };

function askMore(config, app, item, input) {
  const question = String(input.question ?? "").trim().slice(0, QUESTION_LIMIT);
  if (question === "") return [400, { error: "Write your question." }];
  if (!openQuestion(app.dir, item.subject, { question, about: item.id, epic: item.epic === true })) return [409, { error: "Claude is still answering your last question." }];
  if (config.applyDecisions !== false) askSoon(config, app, item.subject);
  return [202, { message: "Claude is looking. The answer comes under the brief, and it keeps waiting." }];
}

function settle(config, app, item, answer, input, from) {
  const pick = item.ask === "disagreement" && answer === "yes" ? input.pick : undefined;
  if (item.ask === "disagreement" && answer === "yes" && !PICKS.includes(pick)) return [400, { error: "Pick the foreman's view or the checker's." }];
  const tickets = item.epic ? item.tickets.filter((one) => one.status !== "missing").map((one) => one.id) : undefined;
  const said = { answer, pick, tickets, at: new Date().toISOString(), from };
  const [first, ...rest] = item.slots;
  if (!record(app.dir, first, said)) return [409, GONE];
  for (const slot of rest) record(app.dir, slot, said);
  writeLog(app.dir, `${item.id}: you said ${answer}, from ${from}`);
  const closing = answer === "no" ? (item.epic ? item.tickets.filter((one) => one.status !== "merged").map((one) => one.id) : [item.id]) : [];
  for (const id of closing) {
    closeForGood(app.dir, id);
    request(app.dir, id, "reject", "You said no.", from);
  }
  const then = answer === "yes" ? ON_YES[item.ask] : undefined;
  if (then) request(app.dir, item.id, then, "", from);
  if ((then || closing.length > 0) && config.applyDecisions !== false) applySoon(config, app);
  return [200, queueBoard(config.home, config.claudeHome)];
}

export function press(config, action, input, from) {
  const epic = typeof input?.epic === "string";
  const wanted = epic ? input.epic : input?.ticket;
  const item = queueBoard(config.home, config.claudeHome).yes.find((one) => one.project === input?.project && one.id === wanted && (one.epic === true) === epic);
  if (item?.slots === undefined) return [409, item ? ON_GITHUB : GONE];
  const app = listApps(config.home).find((one) => one.name === item.project);
  return action === "more" ? askMore(config, app, item, input) : settle(config, app, item, action, input, from);
}
