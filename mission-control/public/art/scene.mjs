import { H, P, W, box, frame, glow } from "./core.mjs";
import { person, shadow } from "./people.mjs";

export const WALK_MS = 1800;

function wants() {
  return "mine";
}

function place(room, entry, t) {
  const { member, station } = entry;
  const doorX = room.door.side === "left" ? -12 : W + 12;
  const walkY = room.door.y;
  if (entry.until !== undefined) {
    const k = (t - entry.until) / WALK_MS;
    if (k >= 1) return undefined;
    return { member, x: station.x + (doorX - station.x) * k, y: station.y + (walkY - station.y) * Math.min(1, k * 4), pose: "walk", flip: doorX < station.x };
  }
  const k = (t - entry.since) / WALK_MS;
  if (k < 1) return { member, x: doorX + (station.x - doorX) * k, y: walkY + (station.y - walkY) * Math.max(0, k * 4 - 3), pose: "walk", flip: station.x < doorX };
  return { member, x: station.x, y: station.y, pose: station.pose, flip: station.flip === true };
}

export function compose(buf, room, cast, t, state) {
  box(buf, 0, 0, W, H, P.ink);
  room.back(buf, t, state);
  const placed = cast.map((entry) => place(room, entry, t)).filter(Boolean);
  for (const one of placed.filter((item) => item.pose === "type")) person(buf, one.x, one.y, one.member, one.pose, t + one.x * 37, one.flip);
  room.front(buf, t, state);
  for (const one of placed.filter((item) => item.pose !== "type").sort((a, b) => a.y - b.y)) {
    shadow(buf, one.x, one.y);
    person(buf, one.x, one.y, one.member, one.pose, t + one.x * 37, one.flip);
    const ahead = one.pose === "walk" || one.pose === "mine" ? (one.flip ? -9 : 9) : 0;
    glow(buf, one.x + ahead, one.y - 21, 9, P.gold, one.member.auto ? 0.08 : 0.16);
  }
}

export function createScene() {
  let room;
  let state;
  let cast = [];
  const buf = frame(W, H);
  return {
    get room() { return room; },
    get cast() { return cast; },
    update(next, nextState, members, t) {
      const first = room === undefined;
      if (next !== room) {
        cast = [];
        room = next;
      }
      state = nextState;
      cast = cast.filter((entry) => entry.until === undefined || t - entry.until < WALK_MS);
      const here = new Set(members.map((member) => member.key));
      for (const entry of cast) {
        if (entry.until === undefined && !here.has(entry.member.key)) entry.until = Math.max(t, entry.since + WALK_MS);
        else if (entry.until === undefined) entry.member = members.find((member) => member.key === entry.member.key);
      }
      for (const member of members) {
        if (cast.some((entry) => entry.member.key === member.key && entry.until === undefined)) continue;
        const taken = new Set(cast.map((entry) => entry.station));
        const free = room.stations.filter((station) => !taken.has(station));
        const station = free.find((one) => one.pose === wants(member)) ?? free[0];
        if (station) cast.push({ member, station, since: first ? -Infinity : t });
      }
      return members.length - cast.filter((entry) => entry.until === undefined).length;
    },
    draw(t) {
      compose(buf, room, cast, t, state);
      return buf;
    },
  };
}

export function portrait(member, t = 0, pose = "stand") {
  const buf = frame(20, 26);
  person(buf, 10, 25, member, pose, t);
  return buf;
}
