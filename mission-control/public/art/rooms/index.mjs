import amethyst from "./amethyst.mjs";
import coal from "./coal.mjs";
import copper from "./copper.mjs";
import diamond from "./diamond.mjs";
import emerald from "./emerald.mjs";
import gold from "./gold.mjs";
import obsidian from "./obsidian.mjs";
import opal from "./opal.mjs";
import ruby from "./ruby.mjs";
import sapphire from "./sapphire.mjs";
import silver from "./silver.mjs";

export const ROOMS = { amethyst, coal, copper, diamond, emerald, gold, obsidian, opal, ruby, sapphire, silver };

const DAY = 864e5;

export function roomFor(ticket, now = Date.now()) {
  const working = (ticket.crew ?? []).filter((member) => member.state === "working");
  if (ticket.status === "building") {
    if (working.some((member) => member.auto)) return { room: emerald };
    if (working.some((member) => member.lead && member.role === "review")) return { room: diamond };
    if (working.filter((member) => member.role === "research").length * 2 > working.length) return { room: sapphire };
    if (working.filter((member) => member.role === "design").length * 2 > working.length || ticket.phase <= 1) return { room: amethyst };
    return { room: gold };
  }
  if (ticket.status === "waiting") return { room: copper };
  if (ticket.status === "queued") return { room: coal };
  if (ticket.status === "blocked") return { room: obsidian };
  if (ticket.status === "review") return { room: ruby };
  if (ticket.status === "merged") return ticket.updatedAt && now - Date.parse(ticket.updatedAt) < DAY ? { room: ruby, state: { launched: true } } : { room: silver };
  return { room: opal };
}
