import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage } from "./support/dom.mjs";

const TICKET = "learn-japanese/LJA-2";

function open(address) {
  const page = loadPage({ hash: `#${address}` });
  const $ = page.sandbox.document.querySelector;
  page.S.loaded = true;
  page.S.apps = [{ name: "learn-japanese", now: [], total: { usd: 0 }, today: { usd: 0, runs: 0 }, week: { usd: 0, runs: 0 }, days: [], release: { waiting: [] } }];
  page.S.tickets = [{ app: "learn-japanese", id: "LJA-2", number: 2, phase: 2 }];
  return {
    addresses: () => page.history.entries.map((entry) => entry.hash),
    openTicket: () => page.sandbox.openDetail(TICKET),
    press: (selector) => {
      if (selector === "#dx") $("#detail").dispatch("click", { target: { id: "dx" } });
      else $(selector).dispatch("click");
    },
    showing: () => {
      if ($("#detail").open) return "ticket";
      const { classList } = page.sandbox.document.body;
      return ["overview", "books"].find((name) => classList.contains(name)) ?? "board";
    },
  };
}

test("closing what was opened over the board goes back to it and leaves no second board behind", () => {
  const page = open("learn-japanese");
  const steps = [
    [() => page.press("#bover"), "#bover"],
    [() => page.press("#bbooks"), "#pwall"],
    [() => page.press("#bover"), "#brand"],
    [() => page.openTicket(), "#dx"],
  ];
  for (const [openView, closer] of steps) {
    openView();
    assert.notEqual(page.showing(), "board");
    page.press(closer);
    assert.equal(page.showing(), "board");
    assert.deepEqual(page.addresses(), ["learn-japanese"]);
  }
});

for (const [address, view, closers] of [
  ["learn-japanese/overview", "overview", ["#bover", "#pover", "#pwall", "#brand"]],
  ["learn-japanese/tickets", "books", ["#bbooks", "#pbooks", "#pwall", "#brand"]],
  [TICKET, "ticket", ["#dx", "#pwall"]],
]) {
  for (const closer of closers) {
    test(`${closer} in a tab opened at #${address} shows the board of its project`, () => {
      const page = open(address);
      assert.equal(page.showing(), view);
      page.press(closer);
      assert.equal(page.showing(), "board");
      assert.deepEqual(page.addresses(), ["learn-japanese"]);
    });
  }
}

test("closing All tickets shows the board, not the ticket that was open before it", () => {
  const page = open(TICKET);
  page.press("#pbooks");
  assert.equal(page.showing(), "books");
  page.press("#pwall");
  assert.equal(page.showing(), "board");
  assert.equal(page.addresses().at(-1), "learn-japanese");
});

test("closing shows the board of the project on screen, also when another tab was chosen underneath", () => {
  const page = loadPage({ hash: "#learn-japanese" });
  const $ = page.sandbox.document.querySelector;
  page.sandbox.openOverview();
  page.history.back();
  page.sandbox.switchApp("achentic-tools");
  page.history.forward();
  assert.equal(page.S.app, "learn-japanese");
  $("#brand").dispatch("click");
  assert.equal(page.S.app, "learn-japanese");
  assert.deepEqual(page.history.entries.map((entry) => entry.hash), ["learn-japanese"]);
});

test("until the first data has arrived every view says that it is loading, and nothing says that there is none", () => {
  const { sandbox, S } = loadPage();
  const html = (selector) => sandbox.document.querySelector(selector).innerHTML;
  assert.match(html("#empty"), /Loading/);
  sandbox.openOverview();
  assert.match(html("#ovcards"), /Loading/);
  assert.doesNotMatch(html("#ovcards") + html("#ovactivity"), /No project has run yet/);
  sandbox.openBooks();
  assert.match(html("#books"), /Loading/);
  assert.doesNotMatch(html("#books"), /No tickets yet/);

  S.loaded = true;
  sandbox.openOverview();
  assert.match(html("#empty"), /No project has run yet/);
  assert.match(html("#ovcards"), /No project has run yet/);
  sandbox.openBooks();
  assert.match(html("#books"), /No tickets yet/);
});
