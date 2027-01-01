import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage } from "./support/dom.mjs";

const TICKET = "learn-japanese/LJA-2";
const APP = { name: "learn-japanese", now: [], total: { usd: 0, runs: 0 }, today: { usd: 0, runs: 0 }, week: { usd: 0, runs: 0 }, days: [], release: { waiting: [] } };

function open(hash) {
  const page = loadPage({ hash });
  const $ = page.sandbox.document.querySelector;
  page.S.loaded = true;
  page.S.apps = [APP];
  page.S.tickets = [{ app: "learn-japanese", id: "LJA-2", number: 2, phase: 2, status: "building" }];
  return {
    ...page,
    $,
    holdRequests: () => { page.sandbox.fetch = () => new Promise(() => {}); },
    number: async (id) => {
      await new Promise(setImmediate);
      const answers = { "/api/overview": page.S.apps, "/api/workforce": { roles: [] }, "/api/machines": [], "/api/apps/learn-japanese/tickets": [{ id, number: 2, phase: 2, status: "building" }] };
      page.sandbox.fetch = (path) => (path in answers ? Promise.resolve({ ok: true, json: async () => answers[path] }) : new Promise(() => {}));
      await page.sandbox.refresh();
      assert.equal(page.S.sel, `learn-japanese/${id}`);
    },
    follow: (address) => {
      page.history.pushState(null, "", address);
      page.sandbox.applyRoute();
    },
    addresses: () => page.history.entries.map((entry) => entry.hash),
    press: (how) => {
      if (how === "#dx") page.sandbox.onClick({ target: { id: "dx", closest: () => null } });
      else if (how === "cancel") $("#detail").dispatch("cancel");
      else $("#detail").dispatch("click", { clientX: -1, clientY: -1 });
    },
    showing: () => ($("#detail").open ? "ticket" : page.S.view),
  };
}

const PAGES = [
  ["#/", "home", ""],
  ["#/overview", "home", ""],
  ["#/queue", "queue", ""],
  ["#/tickets", "tickets", ""],
  ["#/projects", "projects", ""],
  ["#/settings", "settings", ""],
  ["#learn-japanese", "project", "learn-japanese"],
  ["#learn-japanese/overview", "project", "learn-japanese"],
  ["#learn-japanese/queue", "queue", "learn-japanese"],
  ["#learn-japanese/tickets", "tickets", "learn-japanese"],
  ["#learn-japanese/workers", "settings", ""],
];

for (const [address, view, app] of PAGES) {
  test(`the page opens at ${address} as ${view}`, () => {
    const page = open(address);
    assert.deepEqual([page.S.view, page.S.app, page.showing()], [view, app, view]);
  });
}

for (const address of ["#/", "#/queue", "#/tickets", "#/settings", "#learn-japanese"]) {
  for (const closer of ["#dx", "cancel", "beside"]) {
    test(`a ticket opened from ${address} and closed with ${closer} leads back there`, () => {
      const page = open(address);
      const list = page.addresses();
      const view = page.S.view;
      for (let turn = 0; turn < 2; turn++) {
        page.sandbox.openDetail(TICKET);
        assert.equal(page.showing(), "ticket");
        page.press(closer);
        assert.equal(page.showing(), view);
        assert.deepEqual(page.addresses(), list);
      }
    });
  }

  test(`a ticket opened from ${address} that gets its number while open still leads back there`, async () => {
    const page = open(address);
    const list = page.addresses();
    const view = page.S.view;
    page.holdRequests();
    page.sandbox.openDetail(TICKET);
    await page.number("LJA-9");
    page.press("#dx");
    assert.equal(page.showing(), view);
    assert.deepEqual(page.addresses(), list);
  });
}

test("a ticket opened at its own address closes to Home and leaves no second page behind", () => {
  const page = open(`#${TICKET}`);
  assert.equal(page.showing(), "ticket");
  page.press("#dx");
  assert.equal(page.showing(), "home");
  assert.deepEqual(page.addresses(), ["/"]);
});

test("following a page's link while a ticket is open closes the ticket", () => {
  const page = open("#/queue");
  page.sandbox.openDetail(TICKET);
  page.follow("#/projects");
  assert.equal(page.showing(), "projects");
});

test("until the first data has arrived every page says that it is loading, and nothing says that there is none", () => {
  const page = loadPage();
  const $ = page.sandbox.document.querySelector;
  const go = (address) => {
    page.history.pushState(null, "", address);
    page.sandbox.applyRoute();
  };
  const slots = [["#/", "#htitle"], ["#/queue", "#qlist"], ["#/tickets", "#found"], ["#/projects", "#plist"]];
  const NONE = /No project has run yet|No tickets yet|Nothing is waiting|Nothing needs you|Nothing is being built/;
  for (const [address, slot] of slots) {
    go(address);
    assert.match($(slot).innerHTML, /Loading/, address);
    assert.doesNotMatch($(slot).innerHTML, NONE, address);
  }
  page.S.loaded = true;
  go("#/");
  assert.match($("#now").innerHTML, /No project has run yet/);
  go("#/tickets");
  assert.match($("#found").innerHTML, /No tickets yet/);
  go("#/projects");
  assert.match($("#plist").innerHTML, /No project has run yet/);
  go("#/queue");
  assert.match($("#qlist").innerHTML, /Nothing is waiting/);
});
