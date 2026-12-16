import devfloor from "./devfloor.mjs";
import incident from "./incident.mjs";
import launchbay from "./launchbay.mjs";
import library from "./library.mjs";
import lobby from "./lobby.mjs";
import lounge from "./lounge.mjs";
import planning from "./planning.mjs";
import review from "./review.mjs";
import serverroom from "./serverroom.mjs";
import studio from "./studio.mjs";
import testlab from "./testlab.mjs";

export const ROOMS = { devfloor, incident, launchbay, library, lobby, lounge, planning, review, serverroom, studio, testlab };

const DAY = 864e5;

export function roomFor(ticket, now = Date.now()) {
  const working = (ticket.crew ?? []).filter((member) => member.state === "working");
  if (ticket.status === "building") {
    if (working.some((member) => member.auto)) return { room: testlab };
    if (working.some((member) => member.lead && member.role === "review")) return { room: review };
    if (working.filter((member) => member.role === "research").length * 2 > working.length) return { room: library };
    if (working.filter((member) => member.role === "design").length * 2 > working.length || ticket.phase <= 1) return { room: studio };
    return { room: devfloor };
  }
  if (ticket.status === "waiting") return { room: planning };
  if (ticket.status === "queued") return { room: lobby };
  if (ticket.status === "blocked") return { room: incident };
  if (ticket.status === "review") return { room: launchbay };
  if (ticket.status === "merged") return ticket.updatedAt && now - Date.parse(ticket.updatedAt) < DAY ? { room: launchbay, state: { launched: true } } : { room: serverroom };
  return { room: lounge };
}
