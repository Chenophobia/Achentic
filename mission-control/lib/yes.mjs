import { request } from "../../orchestrator/lib/decisions.mjs";
import { writeLog } from "../../orchestrator/lib/state.mjs";
import { closeForGood, openQuestion, record } from "../../orchestrator/lib/yes.mjs";
import { listApps } from "./data.mjs";
import { applySoon, askSoon } from "./decide.mjs";
import { queueBoard } from "./queue.mjs";

export const ANSWERS = ["yes", "no", "more"];

const PICKS = ["foreman", "checker"];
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
  if (!record(app.dir, item.subject, { answer, pick, tickets, at: new Date().toISOString(), from })) return [409, GONE];
  writeLog(app.dir, `${item.id}: you said ${answer}, from ${from}`);
  const closing = answer === "no" ? (item.epic ? item.tickets.filter((one) => one.status !== "merged").map((one) => one.id) : [item.id]) : [];
  for (const id of closing) {
    closeForGood(app.dir, id);
    request(app.dir, id, "reject", "You said no.", from);
  }
  const again = answer === "yes" && item.ask === "stuck";
  if (again) request(app.dir, item.id, "retry", "", from);
  if ((again || closing.length > 0) && config.applyDecisions !== false) applySoon(config, app);
  return [200, queueBoard(config.home, config.claudeHome)];
}

export function press(config, action, input, from) {
  const epic = typeof input?.epic === "string";
  const wanted = epic ? input.epic : input?.ticket;
  const item = queueBoard(config.home, config.claudeHome).yes.find((one) => one.project === input?.project && one.id === wanted && (one.epic === true) === epic);
  if (item?.subject === undefined) return [409, GONE];
  const app = listApps(config.home).find((one) => one.name === item.project);
  return action === "more" ? askMore(config, app, item, input) : settle(config, app, item, action, input, from);
}
