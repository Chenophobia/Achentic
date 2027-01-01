// The flows mission control's browser check drives. Each is an async function of
// a ctx that drive.mjs builds per run:
//   { cdp, width, appUrl, home, sizes, screenshot(label), mutateHome(fn, app, file),
//     setRun({ waiting, appendLog, lock, appName }), appendLiveStep(text), renumberIdea(app, id),
//     decide(), headCommit(), mergeTicket(id), setupPreview({ local }), listTargets(),
//     closeTarget(id), setRemoteName(name), setBuild(value), setMemory(changes), evidence(file, text) }
// A flow without `.sizes` runs once per entry in WIDTHS: the page has one
// column and one breakpoint, so a phone and a computer cover both sides, and a
// flow that does not depend on width runs once. A flow with `.sizes`
// runs once, starting at its first size (with touch if `.touch`), and resizes
// itself. `.needsTrackers` starts the demo home's fake Uptime Kuma and GlitchTip.
// Flows drive the real page and read its DOM back. The page's own names they
// read, and never set, are S, ticketsLoaded and watchLoaded; `looks` also calls
// toast, showBox and showNeedsNotice to draw states no fixture can hold still.
//
// The page: #nav, #warn, routes #/ (Home: #htitle, #nyl needs-you, #now),
// #/queue (#tabs, #waits, #qlist), #/tickets (#find, #found), #/projects
// (#plist), #<app> (#phead, #pbody), #/settings (#wlist, #census, #machine,
// #bmac + #mbody, #ovmachines, #activity), and dialog#detail (#dx, #dhead,
// #dstep, #dverd, #dacts, #dfolds, #dlive, #djump). A ticket row anywhere is
// [data-open="app/ID"].

import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pagesUsed } from "../../mission-control/lib/memory.mjs";
import { sleep, waitFor } from "./lib/cdp.mjs";
import { FlowFailure, expect, expectThat } from "./lib/expect.mjs";
import { sound } from "./lib/layout.mjs";
import { demoMachineReport } from "../../mission-control/test/support/demo-home.mjs";

const q = JSON.stringify;
const OPEN = "document.getElementById('detail').open";
const rowOf = (key, within = "") => `${within} li:has([data-open="${key}"])`.trim();
const flat = (text) => text.replace(/\s+/g, " ");

const until = (cdp, expression, label, timeoutMs = 15000) => waitFor(() => cdp.evalExpr(expression).catch(() => false), { timeoutMs, label });
const text = (cdp, selector) => cdp.evalExpr(`document.querySelector(${q(selector)})?.textContent ?? ''`);
const seen = (cdp, selector) => cdp.evalExpr(`document.querySelector(${q(selector)})?.innerText.replace(/\\s+/g, ' ') ?? ''`);
const count = (cdp, selector) => cdp.evalExpr(`document.querySelectorAll(${q(selector)}).length`);
const says = (cdp, selector, parts, label, timeoutMs = 20000) =>
  until(cdp, `((t) => ${q(parts)}.every((part) => t.includes(part)))(document.querySelector(${q(selector)})?.textContent ?? '')`, label ?? `${selector} saying ${parts.join(" and ")}`, timeoutMs);
const gone = (cdp, expression, label) => until(cdp, `!(${expression})`, label, 20000);

async function click(cdp, selector) {
  await until(cdp, `Boolean(document.querySelector(${q(selector)}))`, `${selector} being there to press`);
  await cdp.evalExpr(`(() => { const el = document.querySelector(${q(selector)}); el.focus({ preventScroll: true }); el.click(); })()`);
}

async function waitLoaded(cdp) {
  await until(cdp, "S.loaded === true", "mission control loading its data");
}

async function complete(cdp) {
  await until(cdp, "ticketsLoaded === true && watchLoaded === true", "the first complete load");
}

async function go(cdp, hash) {
  await cdp.evalExpr(`location.hash = ${q(hash)}`);
  await sleep(50);
}

const loadedTicket = (cdp, key) => until(cdp, `${OPEN} && S.detail?.key === ${q(key)}`, `${key} open and loaded`);

async function open(cdp, key, selector) {
  if (selector) await click(cdp, selector);
  else await go(cdp, `#${key}`);
  await loadedTicket(cdp, key);
}

async function close(cdp) {
  await click(cdp, "#dx");
  await gone(cdp, OPEN, "the pop-up closing");
}

const openFolds = (cdp) => cdp.evalExpr("document.querySelectorAll('dialog[open] details, main details').forEach((fold) => { fold.open = true; })");

async function size(cdp, width, height, touch = false) {
  await cdp.setViewport(width, height, { touch });
  await until(cdp, `innerWidth === ${width} && innerHeight === ${height}`, `the viewport reporting ${width}x${height}`, 4000);
  await sleep(100);
}

async function navigate(cdp, url) {
  await cdp.navigate("about:blank");
  await cdp.navigate(url);
}

async function realClick(cdp, selector) {
  const at = await until(cdp, `(() => {
    const el = document.querySelector(${q(selector)});
    if (!el || el.disabled) return null;
    el.scrollIntoView({ block: 'nearest' });
    const box = el.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
    return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  })()`, `${selector} being there to click`);
  await tapAt(cdp, at.x, at.y);
}

async function tapAt(cdp, x, y) {
  for (const type of ["mousePressed", "mouseReleased"]) await cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
}

// Trusted keys: only a trusted Escape cancels a modal dialog, and only a trusted
// Tab moves focus.
async function pressKey(cdp, key, keyCode, down = "rawKeyDown") {
  for (const type of [down, "keyUp"]) await cdp.send("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
}

// Each failure also goes to the run's log at once, so a run that the time limit
// ends still says what had failed.
function softly(failures, log) {
  return async (label, fn) => {
    try {
      return await fn();
    } catch (err) {
      failures.push(`${label}: ${err?.message ?? String(err)}`);
      await log(failures.at(-1));
      return undefined;
    }
  };
}

function failAll(failures) {
  if (failures.length) throw new FlowFailure(failures.slice(0, 40).join("\n") + (failures.length > 40 ? `\n...and ${failures.length - 40} more` : ""));
}

async function loading({ cdp, screenshot }) {
  await waitLoaded(cdp);
  await screenshot("loaded");
  const page = await cdp.evalExpr(`({ nav: [...document.querySelectorAll('#nav a')].map((a) => a.textContent).join(), head: document.querySelector('#main h1').textContent, all: document.body.innerText, logo: Boolean(document.querySelector('#brand svg')) })`);
  expect("the menu's entries", "Home,Queue,Projects,Settings", page.nav);
  expectThat("Home to say what needs the owner", /need(s)? you$/.test(page.head), page.head);
  expectThat("the logo in the header", page.logo, "no svg in #brand");
  expectThat("no control that files a ticket", !/New ticket/i.test(page.all), "New ticket");
  for (let waited = 0; waited < 9000; waited += 500) {
    const quiet = await cdp.evalExpr("document.getElementById('nynotice').classList.contains('hidden') && document.getElementById('updatebar').classList.contains('hidden') && !document.getElementById('warn').textContent && !document.querySelector('#toasts > .toast')");
    expectThat("no notice or warning within nine seconds of a fresh load", quiet, "one turned on");
    await sleep(500);
  }
}

async function arrival({ cdp, mutateHome, screenshot }) {
  await waitLoaded(cdp);
  await complete(cdp);
  const needing = "Number(document.querySelector('#htitle').textContent.match(/^\\d+/)?.[0] ?? 0)";
  const before = await cdp.evalExpr(needing);
  await mutateHome((state) => {
    state.tickets["LJA-14"] = { status: "blocked", branch: "agent/LJA-14", attempts: 1, reason: "Turned blocked by the arrival flow" };
  });
  await until(cdp, `${needing} === ${before + 1} && !document.getElementById('nynotice').classList.contains('hidden') && document.getElementById('nynotice').textContent.includes('LJA-14')`, "the need count rising by one and the notice naming LJA-14", 20000);
  await screenshot("arrived");
}

const CURRENT_TAB = "document.querySelector('#tabs [aria-current=\"page\"]')?.dataset.tab";

async function tabs({ cdp, appUrl, screenshot }) {
  await waitLoaded(cdp);
  for (const [seg, rows] of [["queue", "#qlist"], ["tickets", "#found"]]) {
    await go(cdp, `#/${seg}`);
    await click(cdp, '#tabs a[data-tab="learn-japanese"]');
    await until(cdp, `S.app === 'learn-japanese' && ${CURRENT_TAB} === 'learn-japanese'`, `the project tab becoming current on ${seg}`, 6000);
    const keys = await cdp.evalExpr(`[...document.querySelectorAll('${rows} [data-open]')].map((el) => el.dataset.open)`);
    expectThat(`rows on ${seg}, all of the chosen project`, keys.length > 0 && keys.every((key) => key.startsWith("learn-japanese/")), q(keys));
    expect("the project written into the address", `#learn-japanese/${seg}`, await cdp.evalExpr("location.hash"));
  }
  await screenshot("tab");
  await navigate(cdp, `${appUrl}/#learn-japanese/queue`);
  await until(cdp, `S.loaded && ${CURRENT_TAB} === 'learn-japanese'`, "the chosen project restoring on reload");
  await navigate(cdp, `${appUrl}/#not-a-real-project/queue`);
  await until(cdp, `S.loaded && S.app === '' && ${CURRENT_TAB} === ''`, "an unknown project falling back to All");
  await navigate(cdp, `${appUrl}/#not-a-real-project`);
  await until(cdp, "S.loaded && Boolean(document.querySelector('#plist li'))", "an unknown project address showing Projects");
}

const sectionNamed = (title) => `[...document.querySelectorAll('#pbody section')].find((s) => s.querySelector('h2').textContent === ${q(title)})`;

async function projects({ cdp, appUrl, mutateHome, setRemoteName, screenshot }) {
  await waitLoaded(cdp);
  await complete(cdp);
  await go(cdp, "#/projects");
  expect("one row per project", 2, await count(cdp, "#plist a"));
  await says(cdp, '#plist a[href="#learn-japanese"]', ["Learn-Japanese-Anki", "need you"]);
  await until(cdp, "[...document.querySelectorAll('#plist a')].every((a) => !a.textContent.includes('Reading…'))", "every project's health being read");
  await screenshot("list");

  await click(cdp, '#plist a[href="#learn-japanese"]');
  await says(cdp, "#phead", ["Learn-Japanese-Anki", "1.2.0 is live"]);
  await says(cdp, "#pbody", ["Uptime", "24 h", "Open in GlitchTip", "Cost today", "Cost, last 7 days", "Cost in total", "Day by day", "need you"]);
  await screenshot("project");

  const version = sectionNamed("Version");
  const versionText = () => cdp.evalExpr(`(${version})?.innerText.replace(/\\s+/g, ' ') ?? ''`);
  const released = await versionText();
  for (const part of ["1.2.0 is live", "2 changes waiting for the next release", "Keyboard shortcuts", "Export deck as PDF"]) expectThat(`the Version section to say ${part}`, released.includes(part), released);
  expect("things to press in the Version section, so nothing releases from the page", 0, await cdp.evalExpr(`(${version}).querySelectorAll('button, a, input').length`));
  const shows = async (label, parts, absent) => {
    const found = await waitFor(async () => {
      const now = await versionText();
      return parts.every((part) => now.includes(part)) && now;
    }, { timeoutMs: 20000, label });
    expectThat(`${label}: no "${absent}"`, !found.includes(absent), found);
    expect(`${label}: nothing wider than its section`, true, await cdp.evalExpr(`(${version}).scrollWidth <= (${version}).clientWidth`));
    await cdp.evalExpr(`(${version}).scrollIntoView({ block: 'center' })`);
    await screenshot(label);
  };
  await mutateHome((records) => Object.assign(records, { releases: [], live: "1.2.0" }), "learn-japanese", "releases.json");
  await shows("taken-back", ["1.2.0 is live", "1 change waiting for the next release", "1 change taken back", "Keyboard shortcuts"], "not known");
  await mutateHome((records) => Object.assign(records, { unknown: "Learn Japanese 1.3.0 did not go live: the command that puts it live exited 1: Error response from daemon: manifest unknown; putting 1.2.0 back failed too: after 10 minutes the app runs a commit it does not name, not 4f2a9c1" }), "learn-japanese", "releases.json");
  await shows("unknown-live", ["It is not known what is live", "manifest unknown"], "1.2.0 is live");
  await mutateHome((records) => Object.assign(records, { releases: [{ version: "1.3.0", status: "failed", changes: [] }], unknown: undefined, live: undefined }), "learn-japanese", "releases.json");
  await mutateHome((live) => delete live.deploy, "learn-japanese", "live.json");
  await shows("no-live-command", ["1.2.0 released", "2 changes waiting for the next release"], "is live");

  const ticketButton = await cdp.evalExpr("document.querySelector('#pbody button[data-open]')?.dataset.open");
  expectThat("an error naming the ticket made for it", Boolean(ticketButton), "no ticket button");
  await open(cdp, ticketButton, `#pbody button[data-open="${ticketButton}"]`);
  await close(cdp);
  expect("closing it leads back to the project", "#learn-japanese", await cdp.evalExpr("location.hash"));

  await click(cdp, '#pbody a[href="#learn-japanese/tickets"]');
  await until(cdp, "S.app === 'learn-japanese' && Boolean(document.querySelector('#found li'))", "the project's own tickets");
  expect("rows of another project", 0, await count(cdp, '#found [data-open^="achentic-tools/"]'));

  await go(cdp, "#achentic-tools");
  await says(cdp, "#pbody", ["No version yet"]);

  await cdp.evalExpr(`fetch('/api/machines/verify-pc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: ${q(q(demoMachineReport()))} }).then((answer) => answer.status)`);
  await go(cdp, "#/settings");
  await says(cdp, "#ovmachines", ["verify-pc", "space-game", "2 sessions working"]);
  await says(cdp, "#activity", ["Activity"]);

  const long = "A".repeat(40);
  setRemoteName(long);
  await navigate(cdp, `${appUrl}/#/projects`);
  await says(cdp, "#plist", [long], "the whole long name on Projects");
  expect("sideways scroll with a very long name", "", (await sound(cdp, "projects with a long name")).join("; "));
  await screenshot("long-name");
  await go(cdp, "#learn-japanese");
  await says(cdp, "#phead h1", [long]);
  expect("sideways scroll on the page of a long name", false, await cdp.evalExpr("document.documentElement.scrollWidth > innerWidth"));
}
projects.needsTrackers = true;

const ERRORS_WITH_TICKETS = { seen: { 30: { ticket: "LJA-6" }, 41: { ticket: "LJA-3" }, 42: { ticket: "LJA-4" } } };
projects.errorMemory = ERRORS_WITH_TICKETS;

const stoppedNeed = (app) => `needs().some((x) => x.k === 'stopped' && x.app === ${q(app)})`;
const stoppedRow = (app) => `#nyl a[href="#${app}"]`;

async function runState({ cdp, setRun, screenshot }) {
  await waitLoaded(cdp);
  await complete(cdp);
  expect("ready tickets and no lock held, so a stopped run", true, await cdp.evalExpr(stoppedNeed("learn-japanese")));

  await setRun({ waiting: { reason: "account limit", since: new Date().toISOString(), until: new Date(Date.now() + 5 * 60000).toISOString(), tickets: ["LJA-7"] } });
  await says(cdp, "#now", ["Learn-Japanese-Anki: Paused until", "account limit"]);
  expect("a waiting run replaces its own stopped-run need", false, await cdp.evalExpr(stoppedNeed("learn-japanese")));
  expect("a waiting run shows no arrival notice", true, await cdp.evalExpr("document.getElementById('nynotice').classList.contains('hidden')"));
  await screenshot("waiting");
  for (const [hash, selector] of [["#/projects", "#plist"], ["#learn-japanese", "#pbody"], ["#/settings", "#census"]]) {
    await go(cdp, hash);
    await says(cdp, selector, ["Paused until"]);
    expect(`sideways scroll with the waiting words on ${hash}`, false, await cdp.evalExpr("document.documentElement.scrollWidth > innerWidth"));
  }
  await go(cdp, "#/");

  await setRun({ waiting: null, lock: process.pid });
  await gone(cdp, "document.querySelector('#now').textContent.includes('Paused until')", "the waiting words going once a run is active");
  expect("a building run shows no stopped-run need", false, await cdp.evalExpr(stoppedNeed("learn-japanese")));

  await setRun({ lock: 0, appendLog: `${new Date().toISOString()} run: 2 blocked, the waits are used up` });
  await until(cdp, `${stoppedNeed("learn-japanese")} && !document.getElementById('nynotice').classList.contains('hidden') && /Learn-Japanese/i.test(document.getElementById('nynotice').textContent)`, "the stopped-run need returning with a notice naming the project", 20000);
  const row = await text(cdp, stoppedRow("learn-japanese"));
  for (const [what, ok] of [["the reason it ended", /blocked/.test(row)], ["how many tickets wait", /\d+ tickets? waiting/.test(row)], ["the command that starts a run", /orchestrator\.mjs run|run-tickets/.test(row)]]) expectThat(`the stopped-run row to name ${what}`, ok, row);
  await screenshot("stopped");

  await setRun({ lock: process.pid });
  await gone(cdp, stoppedNeed("learn-japanese"), "the stopped-run need going once a run is active");
}

const MERGING = "achentic-tools/AT-4";
const PR_URL = "https://github.com/demo/achentic-tools/pull/42";
const PR_LINE = "Pull request #42 · waiting for GitHub's checks";

async function merging({ cdp, screenshot, mutateHome }) {
  await waitLoaded(cdp);
  const row = rowOf(MERGING, "#now");
  await says(cdp, row, ["In pull request", PR_LINE]);
  const link = await cdp.evalExpr(`(() => { const a = document.querySelector('${row} p a'), li = document.querySelector('${row}'); return { href: a.getAttribute('href'), target: a.getAttribute('target'), inside: li.scrollWidth <= li.clientWidth + 1 }; })()`);
  expect("the pull request number's link, its target and no overflow", q({ href: PR_URL, target: "_blank", inside: true }), q(link));
  expect("the merging ticket in Needs you", 0, await count(cdp, `#nyl [data-open="${MERGING}"]`));
  await screenshot("row");

  await open(cdp, MERGING, `#now [data-open="${MERGING}"]`);
  await says(cdp, "#dverd", ["waiting for"]);
  expect("the pop-up's line", PR_LINE, (await text(cdp, "#dverd")).trim());
  expect("its link", PR_URL, await cdp.evalExpr("document.querySelector('#dverd a').getAttribute('href')"));
  expect("its link's target", "_blank", await cdp.evalExpr("document.querySelector('#dverd a').target"));
  expect("no action for a ticket only GitHub can decide", "", (await text(cdp, "#dacts")).trim());
  await says(cdp, "#dstep [aria-current='step']", ["Checking"], "a merging ticket still counting as in progress");
  const story = await text(cdp, "#dfolds");
  expectThat("the sentence that it gets its own pull request, merged by GitHub", /gets its own pull request/.test(story) && /GitHub merges it when its checks pass/.test(story) && !/merges on this machine only/.test(story), story);
  await screenshot("panel");
  await close(cdp);

  await go(cdp, "#/tickets");
  await says(cdp, rowOf(MERGING, "#found"), ["In pull request", "#42"]);
  await go(cdp, "#/");

  await mutateHome((state) => {
    state.tickets["AT-4"].stuck = { what: "conflict", logged: true, since: new Date().toISOString(), text: "Conflicts with main in CHANGELOG.md. The run cannot clear it and keeps trying" };
  }, "achentic-tools");
  await says(cdp, row, ["Conflicts with main in CHANGELOG.md", "keeps trying", "since"]);
  expect("the whole sentence shown", false, await cdp.evalExpr(`(() => { const p = document.querySelector('${row} p'); return p.scrollWidth > p.clientWidth + 1; })()`));
  await screenshot("row-stuck");
  await open(cdp, MERGING, `#now [data-open="${MERGING}"]`);
  await says(cdp, "#dverd", ["Conflicts with main"]);
}

async function idea({ cdp, renumberIdea, screenshot }) {
  await waitLoaded(cdp);
  await until(cdp, "S.tickets.some((t) => t.status === 'waiting')", "the idea from the inbox appearing");
  const info = await cdp.evalExpr("(() => { const t = S.tickets.find((x) => x.status === 'waiting'); return { app: t.app, id: t.forecastId, key: t.app + '/' + t.id, waitsFor: t.waitsFor }; })()");
  expectThat("a forecast id that reads like a ticket id", /^[A-Z][A-Z0-9]*-\d+$/.test(info.id ?? ""), q(info.id));
  expectThat("the idea naming what it waits for", (info.waitsFor ?? []).length > 0, q(info.waitsFor));
  await go(cdp, "#/queue");
  await says(cdp, rowOf(info.key, "#qlist"), [info.id, "Idea"]);
  await screenshot("forecast-label");
  await go(cdp, "#/tickets");
  await open(cdp, info.key, `#found [data-open="${info.key}"]`);
  await says(cdp, "#dhead", [info.id]);

  await renumberIdea(info.app, info.id);
  const key = `${info.app}/${info.id}`;
  await until(cdp, `S.tickets.some((t) => t.id === ${q(info.id)}) && S.sel === ${q(key)} && ${OPEN}`, "the pop-up staying open on the numbered ticket", 20000);
  await says(cdp, "#dhead", [info.id]);
  expect("a row under the numbered ticket", 1, await count(cdp, `#found [data-open="${key}"]`));
  await screenshot("renumbered");
  await close(cdp);
  await until(cdp, "location.hash === '#/tickets'", "closing back to All tickets", 6000);
}

async function liveLog({ cdp, setRun, appendLiveStep, screenshot }) {
  await waitLoaded(cdp);
  await setRun({ lock: process.pid });
  const key = "learn-japanese/LJA-7";
  await open(cdp, key, `#now [data-open="${key}"]`);
  await until(cdp, "document.querySelectorAll('#dlive .steps li').length > 0", "the Live fold filling with steps", 8000);
  const whos = await cdp.evalExpr("[...document.querySelectorAll('#dlive .steps li b')].map((el) => el.textContent)");
  expectThat("the builder's own steps", whos.includes("builder"), q(whos));
  expectThat("a helper's steps, by its description", whos.includes("Explore how decks are stored"), q(whos));
  await says(cdp, "#dfolds summary", ["Live"]);
  await until(cdp, "(() => { const r = document.getElementById('dlive').getBoundingClientRect(); return r.top < innerHeight - 20 && r.bottom > 20; })()", "a ticket opened from Home showing its live log", 4000);
  await screenshot("live-open");

  const marker = `verify flow marker ${Date.now()}`;
  await appendLiveStep(marker);
  await says(cdp, "#dlive", [marker], "the poll picking up a new step", 8000);
  expectThat("the step count rising", (await count(cdp, "#dlive .steps li")) > whos.length, `from ${whos.length}`);

  for (let index = 0; index < 20; index += 1) await appendLiveStep(`filler step ${index}`);
  await until(cdp, "((el) => el.scrollHeight > el.clientHeight + 40)(document.getElementById('dlive'))", "the Live list scrolling", 10000);
  await cdp.evalExpr("(() => { const el = document.getElementById('dlive'); el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); })()");
  await until(cdp, "document.getElementById('djump').hidden === false", "Jump to newest appearing", 4000);
  await screenshot("scrolled-up");
  await click(cdp, "#djump");
  await until(cdp, "((el) => document.getElementById('djump').hidden && el.scrollHeight - el.scrollTop - el.clientHeight < 24)(document.getElementById('dlive'))", "Jump to newest going to the bottom and hiding", 4000);
  await close(cdp);

  await open(cdp, "learn-japanese/LJA-2");
  expect("a Live fold on a ticket that is not being built", 0, await count(cdp, "#dlive"));
  await openFolds(cdp);
  await click(cdp, '[data-showlog="builder:1"]');
  await until(cdp, "Boolean(document.querySelector('.agent .steps li'))", "Show log opening the run's steps", 6000);
  const shown = await text(cdp, ".agent .steps");
  expectThat("the run's own recorded steps", /scheduler\.ts|review\.ts|Explore the review queue/.test(shown), shown);
  expect("the control once open", "Hide log", await text(cdp, '[data-showlog="builder:1"]'));
  await screenshot("show-log");
  await click(cdp, '[data-showlog="builder:1"]');
  await gone(cdp, "document.querySelector('.agent .steps')", "Hide log closing the steps");
  await close(cdp);

  await says(cdp, rowOf(key, "#now"), ["Building"]);
  const onIt = await text(cdp, rowOf(key, "#now"));
  expectThat("the row naming the roles at work", /Development|Research|Design/.test(onIt), onIt);
  await go(cdp, "#/settings");
  await until(cdp, "Boolean(document.querySelector('#activity details'))", "the Activity fold");
  await openFolds(cdp);
  const activity = `#activity [data-open="${key}"]`;
  await until(cdp, `Boolean(document.querySelector('${activity}'))`, "Activity listing LJA-7 as running");
  const steps = await cdp.evalExpr(`document.querySelector('${activity}').parentElement.querySelectorAll('.steps li').length`);
  expectThat("its last steps, five at most", steps >= 1 && steps <= 5, `${steps} steps`);
  await screenshot("activity");
  await open(cdp, key, activity);
  await until(cdp, "Boolean(document.getElementById('dlive'))", "the pop-up opened from Activity carrying the live log", 6000);
}

async function previewOpenedBy({ cdp, listTargets, closeTarget }, selector, port, label) {
  const beforeIds = new Set((await listTargets()).map((target) => target.id));
  await click(cdp, selector);
  const tab = await waitFor(
    async () => (await listTargets()).find((target) => target.type === "page" && !beforeIds.has(target.id) && target.url.startsWith(`http://127.0.0.1:${port}`)),
    { timeoutMs: 20000, label },
  );
  const body = await (await fetch(tab.url)).text();
  await closeTarget(tab.id);
  return body;
}

async function preview({ cdp, setupPreview, mergeTicket, listTargets, closeTarget, screenshot }) {
  await waitLoaded(cdp);
  await until(cdp, `Boolean(document.querySelector('#nyl [data-open="learn-japanese/LJA-2"]'))`, "the ready ticket under Needs you");
  expect("Preview links before a preview is configured", 0, await count(cdp, "[data-preview]"));
  await open(cdp, "learn-japanese/LJA-2");
  expect("Preview links in the pop-up before a preview is configured", 0, await count(cdp, "[data-preview]"));
  await close(cdp);

  await setupPreview();
  const link = (id) => `${rowOf(`learn-japanese/${id}`, "#nyl")} a[data-preview]`;
  await until(cdp, `Boolean(document.querySelector('${link("LJA-2")}'))`, "LJA-2 gaining a Preview link", 20000);
  expect("a Preview link for the blocked ticket with commits", 1, await count(cdp, link("LJA-5")));
  await screenshot("row-links");
  await open(cdp, "learn-japanese/LJA-2");
  await until(cdp, "Boolean(document.querySelector('#dacts a[data-preview]'))", "the pop-up offering Preview", 8000);
  await close(cdp);

  const before = await cdp.evalExpr("location.hash");
  const beforeIds = new Set((await listTargets()).map((target) => target.id));
  await click(cdp, link("LJA-2"));
  const opened = await waitFor(async () => (await listTargets()).find((target) => target.type === "page" && !beforeIds.has(target.id) && /preview/i.test(target.url || "")), { timeoutMs: 8000, label: "the Preview link opening a new tab" });
  expect("the page it was pressed on opened no pop-up", false, await cdp.evalExpr(OPEN));
  expect("the page it was pressed on stayed where it was", before, await cdp.evalExpr("location.hash"));
  await closeTarget(opened.id);

  const { port } = await setupPreview({ local: true });
  const browser = { cdp, listTargets, closeTarget };
  const whileBlocked = await previewOpenedBy(browser, link("LJA-5"), port, "the blocked ticket's preview opening");
  const merge = await mergeTicket("LJA-5");
  expectThat("the preview started while blocked is not at the merge's commit", !whileBlocked.includes(merge), whileBlocked);
  await until(cdp, "S.tickets.find((t) => t.app === 'learn-japanese' && t.id === 'LJA-5')?.status === 'merged'", "LJA-5 reading as merged", 20000);
  await open(cdp, "learn-japanese/LJA-5");
  await until(cdp, "Boolean(document.querySelector('#dacts a[data-preview]'))", "the merged ticket's Preview button", 8000);
  const afterMerge = await previewOpenedBy(browser, "#dacts a[data-preview]", port, "the merged ticket's preview opening");
  expectThat(`the preview after the merge is at the merge's commit ${merge}`, afterMerge.includes(merge), afterMerge);
  await screenshot("merged");
}

async function waitForBuild(cdp, hash, timeoutMs, label) {
  await until(cdp, `S.build && S.build.hash === ${q(hash)}`, label, timeoutMs);
}

async function openFromAll(cdp, id) {
  await waitLoaded(cdp);
  await go(cdp, "#learn-japanese/tickets");
  await open(cdp, `learn-japanese/${id}`, `#found [data-open="learn-japanese/${id}"]`);
}

async function reload({ cdp, setBuild, screenshot }) {
  await openFromAll(cdp, "LJA-2");
  const before = await cdp.evalExpr("({ sel: S.sel, hash: location.hash })");
  await setBuild("verify-reload-build");
  await waitForBuild(cdp, "verify-reload-build", 16000, "the page reloading onto the new build");
  await loadedTicket(cdp, before.sel);
  expect("the address after the reload", before.hash, await cdp.evalExpr("location.hash"));
  await screenshot("after");
  await close(cdp);
  await until(cdp, "S.view === 'tickets' && S.app === 'learn-japanese'", "closing after the reload leading back to the chosen project's list", 6000);
  expect("the page is still served with cache-control: no-store", "no-store", await cdp.evalExpr("fetch('/').then((r) => r.headers.get('cache-control'))"));
}

const NOTE = "((n, v) => { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); })(document.getElementById('dagainnote'), ";

async function reloadGuard({ cdp, setBuild, screenshot }) {
  await openFromAll(cdp, "LJA-5");
  await until(cdp, "Boolean(document.getElementById('dagainnote'))", "the note field", 8000);
  await cdp.evalExpr(`${NOTE}'not sent yet')`);
  const before = await cdp.evalExpr("S.sel");
  await setBuild("verify-guard-build");
  const barShown = "!document.getElementById('updatebar').classList.contains('hidden')";
  await until(cdp, barShown, "the update bar appearing once the build changes", 12000);
  await screenshot("bar-shown");
  expect("the update bar sits below the header, not over it", true, await cdp.evalExpr("document.getElementById('updatebar').getBoundingClientRect().top >= document.getElementById('top').getBoundingClientRect().bottom"));
  await sleep(11000);
  expect("the ticket and the unsent note while the build waits", q({ sel: before, open: true, note: "not sent yet" }), q(await cdp.evalExpr(`({ sel: S.sel, open: ${OPEN}, note: document.getElementById('dagainnote').value })`)));
  await cdp.evalExpr(`${NOTE}'')`);
  await waitForBuild(cdp, "verify-guard-build", 12000, "the page reloading once the note is cleared");
  await loadedTicket(cdp, before);
  expect("the update bar once the new build has landed", false, await cdp.evalExpr(barShown));
}

for (const flow of [reload, preview, idea, runState]) flow.sizes = [[390, 844]];
reloadGuard.sizes = [[1440, 900]];

const BOX = "document.getElementById('detail').getBoundingClientRect().toJSON()";

async function popup({ cdp, sizes, setupPreview, setRun, screenshot, log }) {
  const failures = [];
  const soft = softly(failures, log);
  await waitLoaded(cdp);
  await setupPreview();
  await setRun({ lock: process.pid });
  await until(cdp, "S.tickets.find((t) => t.app === 'learn-japanese' && t.id === 'LJA-7')?.status === 'building'", "LJA-7 building", 20000);

  const places = [["building", "LJA-7", "#/", "#now"], ["blocked", "LJA-5", "#/", "#nyl"], ["finished", "LJA-1", "#/tickets", "#found"]];
  for (const [width, height] of sizes) {
    await size(cdp, width, height);
    const phone = width < 640;
    for (const [state, id, hash, within] of places) {
      const label = `${width} ${state}`;
      const key = `learn-japanese/${id}`;
      await soft(label, async () => {
        await go(cdp, hash);
        await open(cdp, key, `${within} [data-open="${key}"]`);
        const box = await cdp.evalExpr(BOX);
        const margins = [box.left, box.top, width - box.right, height - box.bottom];
        if (phone) expectThat("a sheet from the bottom edge, the whole width", box.left <= 0.5 && box.right >= width - 0.5 && box.bottom >= height - 0.5 && box.height <= height * 0.89, q(box));
        else expectThat("centred with a margin all round, no wider than a column", margins.every((m) => m >= 23) && Math.abs(margins[0] - margins[2]) <= 1 && Math.abs(margins[1] - margins[3]) <= 1 && box.width <= 577, q(box));
        if (state !== "building") {
          await until(cdp, "Boolean(document.querySelector('#dacts button, #dacts a'))", "the pop-up's action", 8000);
          const actions = await cdp.evalExpr(`[...document.querySelectorAll('#dacts button, #dacts a')].map((el) => { const r = el.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(el); const t = range.getBoundingClientRect(); return { text: el.textContent, height: r.height, top: r.top, bottom: r.bottom, off: Math.abs((t.left + t.right - r.left - r.right) / 2), underline: getComputedStyle(el).textDecorationLine }; })`);
          for (const action of actions) expectThat("a centred, plain button in the first screen", action.off <= 1 && action.underline === "none" && action.top >= 0 && action.bottom <= height && (!phone || action.height >= 43.5), q(action));
          if (state === "finished") expect("the finished ticket's button without a Preview: path", "Preview (home page)", actions[0].text);
        }
        await screenshot(`${width}-${state}`);
        await openFolds(cdp);
        failures.push(...(await sound(cdp, label, { touch: phone })));
        if (state === "blocked") {
          const list = await cdp.evalExpr(`(() => {
            const box = document.getElementById('detail').getBoundingClientRect(), table = document.querySelector('#detail table.checklist');
            const marks = [...table.querySelectorAll('tr td:last-child')].map((el) => el.getBoundingClientRect());
            const why = [...table.querySelectorAll('td div')].reduce((a, b) => (b.textContent.length > a.textContent.length ? b : a));
            why.scrollIntoView({ block: 'center' });
            return { rows: table.rows.length, marksInside: marks.every((r) => r.left >= box.left && r.right <= box.right), lines: Math.round(why.getBoundingClientRect().height / parseFloat(getComputedStyle(why).lineHeight)) };
          })()`);
          expectThat("a whole review checklist: 30 rows, marks inside, a long reason wrapping", list.rows >= 30 && list.marksInside && list.lines > 1, q(list));
          await screenshot(`${width}-checklist`);
          const models = await cdp.evalExpr("[...document.querySelectorAll('#detail .agent, #detail #dwork li')].filter((el) => el.textContent.includes('Builder')).map((el) => ({ text: el.textContent, whole: el.scrollWidth <= el.clientWidth + 1 }))");
          expectThat("the builder's run naming both models it was billed on, not cut off", models.some((one) => one.whole && one.text.includes("Sonnet 5.6, helpers on Opus 5.6")), q(models.map((one) => one.text.slice(0, 120))));
        }
      });
      await soft(label, () => close(cdp));
    }
  }

  await size(cdp, 1440, 900);
  await soft("opened from the queue, a project and All tickets", async () => {
    await go(cdp, "#/queue");
    await open(cdp, "learn-japanese/LJA-10", '#qlist [data-open="learn-japanese/LJA-10"]');
    await close(cdp);
    expect("closing leads back to the queue", "#/queue", await cdp.evalExpr("location.hash"));
  });
  const queued = '#qlist [data-open="learn-japanese/LJA-10"]';
  const openQueued = () => open(cdp, "learn-japanese/LJA-10", queued);
  await soft("escape", async () => {
    await openQueued();
    await pressKey(cdp, "Escape", 27);
    await gone(cdp, OPEN, "a real Escape closing");
  });
  await soft("a press outside, and the focus returning", async () => {
    await openQueued();
    await tapAt(cdp, 10, 10);
    await gone(cdp, OPEN, "a press outside closing");
    await until(cdp, `document.activeElement === document.querySelector('${queued}')`, "focus returning to the row that opened it", 4000);
  });
  await soft("back", async () => {
    await openQueued();
    expect("the address naming the open ticket", "#learn-japanese/LJA-10", await cdp.evalExpr("location.hash"));
    await cdp.evalExpr("history.back()");
    await gone(cdp, OPEN, "Back closing");
    expect("the address after Back", "#/queue", await cdp.evalExpr("location.hash"));
    await openQueued();
    await close(cdp);
    await cdp.evalExpr("history.back()");
    await sleep(300);
    expect("a further Back reopening what was closed", false, await cdp.evalExpr(OPEN));
  });
  await soft("tab wraps", async () => {
    await open(cdp, "learn-japanese/LJA-1");
    await cdp.evalExpr("[...document.querySelectorAll('#detail button, #detail a[href], #detail summary')].filter((el) => el.checkVisibility()).at(-1).focus()");
    await pressKey(cdp, "Tab", 9, "keyDown");
    expect("Tab from the last control landing on the close button", "dx", await cdp.evalExpr("document.activeElement.id || document.activeElement.tagName"));
    await close(cdp);
  });
  await soft("the Check and Deploy wording", async () => {
    await open(cdp, "learn-japanese/LJA-2");
    const panel = await text(cdp, "#detail");
    expectThat("the Check step named, not the old browser wording", /Check/.test(panel) && !/Browser check|browser drive/.test(panel), panel.slice(0, 300));
    expectThat("the unpublished branch's Deploy wording", /Pushing and restarting the app are done by you/.test(panel), panel.slice(-400));
    await close(cdp);
  });
  await soft("long blocks clamp and expand", async () => {
    await open(cdp, "learn-japanese/LJA-5");
    await openFolds(cdp);
    expect("the control while clamped", "Show all", await text(cdp, "#detail [data-long]"));
    await click(cdp, "#detail [data-long]");
    await says(cdp, "#detail [data-long]", ["Show less"], "the block expanding", 4000);
    expect("a long block scrolling inside the scrolling ticket", false, await cdp.evalExpr("((pre) => pre.scrollHeight > pre.clientHeight + 1)(document.querySelector('#detail [data-long]').previousElementSibling)"));
    await close(cdp);
  });
  await soft("turning the device", async () => {
    await size(cdp, 820, 700, true);
    await open(cdp, "learn-japanese/LJA-5");
    await openFolds(cdp);
    await cdp.evalExpr("document.getElementById('detail').scrollTop = 40");
    for (const [width, height] of [[1180, 820], [820, 700]]) {
      await size(cdp, width, height, true);
      expect(`the ticket and its place after turning to ${width}x${height}`, q({ open: true, sel: "learn-japanese/LJA-5", at: 40 }), q(await cdp.evalExpr(`({ open: ${OPEN}, sel: S.sel, at: Math.round(document.getElementById('detail').scrollTop) })`)));
    }
    await close(cdp);
  });
  await soft("try again from the row", async () => {
    await go(cdp, "#/");
    expect("Try again under Needs you", 1, await count(cdp, `${rowOf("learn-japanese/LJA-5", "#nyl")} [data-act="retry"]`));
    await click(cdp, `${rowOf("learn-japanese/LJA-5", "#nyl")} [data-act="retry"]`);
    await until(cdp, "S.tickets.find((t) => t.id === 'LJA-5')?.decision?.action === 'retry'", "the retry being recorded", 8000);
    expect("a pop-up opened by pressing the row's button", false, await cdp.evalExpr(OPEN));
  });
  failAll(failures);
}
popup.sizes = [
  [1440, 900],
  [820, 1180],
  [390, 844],
];

const FIRST_NEED = "((li) => ({ key: li.querySelector('[data-open]')?.dataset.open ?? null, href: li.querySelector('a[href^=\"#\"]')?.getAttribute('href') ?? null }))(document.querySelector('#nyl li'))";
const needLink = (words) => `[...document.querySelectorAll('#nyl a[href^="#"]')].find((a) => a.textContent.includes(${q(words)}))`;

async function needsYouOpen({ cdp, mutateHome, setRun, screenshot }) {
  await waitLoaded(cdp);
  await mutateHome((state) => {
    state.tickets["AT-2"] = { status: "blocked", branch: "agent/AT-2", attempts: 1, reason: "Blocked by the needs-you-open flow" };
  }, "achentic-tools");
  await setRun({ lock: 0, appendLog: `${new Date().toISOString()} run: 1 blocked, the run stopped on its own`, appName: "achentic-tools" });
  const at2 = '#nyl [data-open="achentic-tools/AT-2"]';
  await until(cdp, `Boolean(document.querySelector('${at2}') && ${needLink("run stopped")} && ${needLink("New error")})`, "a blocked ticket, a stopped run and a new error under Needs you", 30000);
  await screenshot("items");
  await open(cdp, "achentic-tools/AT-2", at2);
  await close(cdp);

  for (const words of ["run stopped", "New error"]) {
    const app = await cdp.evalExpr(`${needLink(words)}.getAttribute('href')`);
    await cdp.evalExpr(`${needLink(words)}.click()`);
    await until(cdp, `S.view === 'project' && location.hash === ${q(app)}`, `"${words}" opening its project`, 6000);
    expect(`no ticket shown for "${words}"`, q({ open: false, sel: null }), q(await cdp.evalExpr(`({ open: ${OPEN}, sel: S.sel })`)));
    await cdp.evalExpr("history.back()");
    await until(cdp, "S.view === 'home'", "back to Home", 6000);
  }

  const before = await cdp.evalExpr(FIRST_NEED);
  if (before.key) {
    const [app, id] = before.key.split("/");
    await mutateHome((state) => {
      state.tickets[id] = { ...state.tickets[id], status: "merging", pr: { number: 1, url: `https://github.test/demo/${app}/pull/1` } };
    }, app);
  } else if (await cdp.evalExpr("document.querySelector('#nyl li').textContent.includes('run stopped')")) {
    await setRun({ waiting: null, lock: process.pid, appName: before.href.slice(1) });
  } else {
    await mutateHome((memory) => {
      memory.seen = { ...memory.seen, 31: { ticket: "LJA-5" } };
    }, before.href.slice(1), "sensor-errors.json");
  }
  await waitFor(async () => q(await cdp.evalExpr(FIRST_NEED)) !== q(before), { timeoutMs: 35000, label: "the first item changing with the home" });
  const after = await cdp.evalExpr(FIRST_NEED);
  if (after.key) {
    await open(cdp, after.key, "#nyl li [data-open]");
  } else {
    await click(cdp, '#nyl li a[href^="#"]');
    await until(cdp, `location.hash === ${q(after.href)} && !${OPEN}`, "the new first item opening its project", 6000);
  }
  await screenshot("after-change");
}
needsYouOpen.needsTrackers = true;

async function tryAgain({ cdp, width, decide, mutateHome, screenshot }) {
  await waitLoaded(cdp);
  const blocked = "S.tickets.find((t) => t.app === 'learn-japanese' && t.id === 'LJA-5')";
  const press = (act) => click(cdp, `#dacts [data-act="${act}"]`);
  await open(cdp, "learn-japanese/LJA-5");
  await press("startover");
  await until(cdp, "Boolean(document.querySelector('#dacts p'))", "Start over asking first");
  expect("what Start over names before it is sent", "Start over sets the work of 3 tries aside.", await text(cdp, "#dacts p"));
  expect("a request before the answer", false, await cdp.evalExpr(`Boolean(${blocked}.decision)`));
  if (width < 640) expect("buttons under 44px or off the screen", 0, await cdp.evalExpr("[...document.querySelectorAll('#dacts button')].filter((one) => { const r = one.getBoundingClientRect(); return r.height < 43.5 || r.bottom > innerHeight; }).length"));
  await screenshot("asks");
  await press("keepwork");
  await press("retry");
  await until(cdp, `${blocked}.decision?.action === 'retry'`, "the retry request");
  await decide();
  await until(cdp, "document.getElementById('dsaid').textContent.startsWith('carries on from try 3 ')", "the page saying it carries on");
  await screenshot("carries-on");
  await mutateHome((state) => {
    state.tickets["LJA-5"] = { ...state.tickets["LJA-5"], status: "blocked", reason: "Blocked again" };
  });
  await press("startover");
  await press("restart");
  await until(cdp, `${blocked}.decision?.action === 'restart'`, "the restart request");
  await decide();
  await until(cdp, "document.getElementById('dsaid').textContent.startsWith('starts over, the old work is kept as stale/LJA-5-')", "the page saying it starts over");
}

async function guardRefuses(cdp, expression, mustName) {
  let message = null;
  try {
    await cdp.evalExpr(expression);
  } catch (err) {
    message = err.message;
  }
  expectThat(`\`${expression}\` is refused, naming ${q(mustName)}`, Boolean(message?.includes(mustName)), message ?? "a value came back");
}

// ACH-42: the page helper refuses what would cross as {} and passes the rest.
async function guard({ cdp }) {
  await waitLoaded(cdp);
  const brand = "document.getElementById('brand')";
  await guardRefuses(cdp, `${brand}.getBoundingClientRect()`, "rectangle");
  await guardRefuses(cdp, `({ rect: ${brand}.getBoundingClientRect(), n: 1 })`, "rectangle");
  await guardRefuses(cdp, `[${brand}.getBoundingClientRect()]`, "rectangle");
  await guardRefuses(cdp, brand, "element");
  await guardRefuses(cdp, "new Map([['a', 1]])", "Map");
  await guardRefuses(cdp, "new Set([1, 2])", "Set");
  await guardRefuses(cdp, `getComputedStyle(${brand})`, "computed style");
  await guardRefuses(cdp, `Promise.resolve(${brand})`, "element");
  const plain = { n: 2, text: "hi", t: true, f: false, nothing: null, list: [1, "a", true, null], obj: { a: 1, b: "x", c: [true, null] } };
  expect("plain values cross unchanged", q(plain), q(await cdp.evalExpr(`(${q(plain)})`)));
  expect("a rectangle's toJSON() crosses as numbers", "number", typeof (await cdp.evalExpr(`${brand}.getBoundingClientRect().toJSON()`)).width);
  expect("no value crosses as undefined", undefined, await cdp.evalExpr(`${brand}.blur()`));
  expect("a promise is judged by what it gives", 5, await cdp.evalExpr("Promise.resolve(5)"));
}
guard.sizes = [[1440, 900]];

async function disk({ cdp, sizes, screenshot }) {
  await waitLoaded(cdp);
  for (const [width, height] of sizes) {
    await size(cdp, width, height);
    const notice = await cdp.evalExpr("(() => { const el = document.getElementById('warn'), r = el.getBoundingClientRect(); return { text: el.textContent, inView: r.height > 0 && r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, above: r.bottom <= document.getElementById('htitle').getBoundingClientRect().top + 1 }; })()");
    expect(`the low-disk line in view and above Home at ${width}`, true, notice.inView && notice.above);
    expectThat("the line naming the free space and the limit", /Only [\d.]+ GB is free .* limit of 100000 GB/.test(notice.text), q(notice.text));
    await screenshot(`notice-${width}`);
  }
}
disk.sizes = [
  [1440, 900],
  [820, 1180],
  [390, 844],
];
disk.minFreeGb = 100000;

async function merged({ cdp, sizes, screenshot, mutateHome }) {
  await waitLoaded(cdp);
  const key = "learn-japanese/LJA-1";
  const failures = [];
  for (const [width, height, touch] of sizes) {
    await size(cdp, width, height, touch);
    await go(cdp, "#/tickets");
    const row = rowOf(key, "#found");
    await says(cdp, row, ["Kana drill"]);
    const listed = await seen(cdp, row);
    for (const part of ["Kana drill", "now works in the app", "A round runs against the clock.", "Release notes: New", "Opus 5.6", "Pull request #12", "1 try"]) expectThat(`the All tickets row to show ${part} at ${width}`, listed.includes(part), listed);
    expect(`the row's words squeezed to a sliver at ${width}`, false, await cdp.evalExpr(`document.querySelector('${row} [data-open]').getBoundingClientRect().width < 200`));
    await screenshot(`row-${width}`);
    await open(cdp, key, `#found [data-open="${key}"]`);
    await says(cdp, "#dverd", ["Decision log"]);
    await openFolds(cdp);
    const shown = await seen(cdp, "#detail");
    for (const part of ["Kana drill", "A round runs against the clock.", "Pull request #12", "New", "$4.30", "Opus 5.6"]) expectThat(`the finished ticket to show ${part} at ${width}`, shown.includes(part), shown);
    expectThat(`no hole in the text at ${width}`, !/undefined|NaN|null/.test(shown), shown);
    expect(`phase story folds on a merged ticket at ${width}`, 0, await count(cdp, '#dfolds [data-d*="|phase-"]'));
    failures.push(...(await sound(cdp, `finished ticket ${width}`, { touch })));
    await screenshot(`ticket-${width}`);
    await close(cdp);
    expect("closing back to All tickets", "#/tickets", await cdp.evalExpr("location.hash"));
    await go(cdp, "#/settings");
    await says(cdp, "#machine", ["GB free", "Cost in total"]);
    expectThat(`the free disk space named at ${width}`, /Disk [\d.]+ GB free/.test(await seen(cdp, "#machine")), await seen(cdp, "#machine"));
  }
  await go(cdp, "#/");
  const standard = (ignore) => mutateHome((file) => Object.assign(file, { ignore }), "../work/learn-japanese", "scripts/docs-standard.json");
  await standard([]);
  await says(cdp, "#warn", ['add "docs/ADR.md" to its "ignore" list'], "the request to allow the decision log");
  for (const [width, height, touch] of sizes) {
    await size(cdp, width, height, touch);
    failures.push(...(await sound(cdp, `request ${width}`, { touch })));
    await screenshot(`request-${width}`);
  }
  await standard(["docs/ADR.md"]);
  await gone(cdp, "document.getElementById('warn').textContent", "the request going once the log is allowed");
  failAll(failures);
}
merged.sizes = [
  [820, 1180, true],
  [390, 844, true],
  [1440, 900, false],
];

async function developmentCopy({ mutateHome, headCommit }, state) {
  await mutateHome((settings) => Object.assign(settings, { command: "true", port: 1, data: "/nowhere", url: "https://development.example" }), "learn-japanese", "development.json");
  await mutateHome((record) => Object.assign(record, { keeper: process.pid, up: true, commit: headCommit(), ticket: "LJA-1", note: undefined }, state), "learn-japanese", "development-state.json");
}

async function development(ctx) {
  const { cdp, width, mutateHome, screenshot } = ctx;
  await mutateHome((state) => Object.assign(state.tickets["LJA-1"], { preview: "/#/drill" }));
  await developmentCopy(ctx, {});
  await waitLoaded(cdp);
  await go(cdp, "#learn-japanese");
  const section = sectionNamed("Development copy");
  const card = async (words, label) => {
    await until(cdp, `(${section})?.innerText.replace(/\\s+/g, ' ').includes(${q(words)})`, label);
    return cdp.evalExpr(`(() => { const s = ${section}, link = s.querySelector('a[data-development]'); s.scrollIntoView({ block: 'center' }); const box = link.getBoundingClientRect(); return { text: s.innerText, href: link.href, height: box.height, cut: s.scrollWidth > s.clientWidth || box.left < 0 || box.right > innerWidth }; })()`);
  };
  const up = await card("Up at LJA-1", "the project showing its development copy up");
  expect("the copy's link", "https://development.example/", up.href);
  expect("the copy's section cut off", false, up.cut);
  if (width < 640) expectThat("the link 44px tall on a phone", up.height >= 43.5, `${up.height}px`);
  await screenshot("up");
  await developmentCopy(ctx, { up: false, note: "LJA-4 did not come up, and it is down: it ended before it answered (exit 1)" });
  const down = await card("Down at LJA-1", "the project showing the copy down");
  expectThat("why it is down", down.text.includes("LJA-4 did not come up"), down.text);
  expect("the down section cut off", false, down.cut);
  await screenshot("down");
  await go(cdp, "#achentic-tools");
  await says(cdp, "#pbody", ["Version"]);
  expect("a development copy on a project without one", false, await cdp.evalExpr(`Boolean(${section})`));

  await developmentCopy(ctx, {});
  await open(cdp, "learn-japanese/LJA-1");
  await until(cdp, "Boolean(document.querySelector('#dacts a[data-development]'))", "the finished ticket's Preview pointing at the development copy");
  expect("its address", "https://development.example/#/drill", await cdp.evalExpr("document.querySelector('#dacts a[data-development]').href"));
  expect("a second Preview that would start a preview", 0, await count(cdp, "#dacts a[data-preview]"));
  expectThat("no notice that no preview is set up", !(await text(cdp, "#dprev")).includes("No live preview"), await text(cdp, "#dprev"));
}

async function viewOnly({ cdp, appUrl, setupPreview, screenshot }) {
  await setupPreview();
  await waitLoaded(cdp);
  const actions = `document.querySelectorAll('[data-act], [data-preview], #dagainnote').length`;
  await go(cdp, "#/settings");
  await until(cdp, "document.querySelectorAll('#wlist [data-row]').length === 3", "the numbers in the view-only copy", 8000);
  expect("presses beside the numbers", 0, await count(cdp, "#wlist button"));
  await screenshot("settings");
  await go(cdp, "#/");
  await until(cdp, "document.querySelectorAll('#nyl li').length > 1", "what waits for the owner", 8000);
  expect("action buttons on Home", 0, await cdp.evalExpr(actions));
  for (const id of ["LJA-5", "LJA-2", "LJA-1"]) {
    await open(cdp, `learn-japanese/${id}`);
    expect(`action buttons with ${id} open`, 0, await cdp.evalExpr(actions));
    await screenshot(id);
    await close(cdp);
  }
  const refused = await fetch(`${appUrl}/api/apps/learn-japanese/tickets/LJA-5/decision`, { method: "POST", headers: { "content-type": "application/json" }, body: q({ action: "retry" }) });
  expect("the server's answer to a request that would change something", 403, refused.status);
  await go(cdp, "#/settings");
  await until(cdp, "document.getElementById('bmac')?.dataset.level === 'fine'", "the memory line", 12000);
  await click(cdp, "#bmac");
  await says(cdp, "#mbody", ["Memory in use", "10.0 GB of 16.0 GB", "Total in use"]);
  await screenshot("memory");
}
viewOnly.viewOnly = true;

async function headcount({ cdp, mutateHome, setRun, screenshot }) {
  const ids = ["LJA-7", "LJA-8", "LJA-9", "LJA-14"];
  const seats = (kind) => mutateHome((ledger) => {
    ledger.claims = Object.fromEntries(ids.map((ticket) => [`${kind}-${ticket}`, { kind, app: "learn-japanese", ticket, pid: process.pid }]));
  }, "workers", "seats.json");
  const total = (good, label) => waitFor(async () => {
    const shown = await text(cdp, "#census p b");
    return shown !== "" && good(Number(shown));
  }, { timeoutMs: 20000, label });
  await setRun({ lock: process.pid });
  await mutateHome((limits) => { limits.total = 0; }, "workers", "limits.json");
  await seats("step");
  await waitLoaded(cdp);
  await go(cdp, "#/settings");
  await total((n) => n === 0, "nobody counted while four tickets wait");
  await go(cdp, "#/");
  await says(cdp, rowOf("learn-japanese/LJA-7", "#now"), ["next: "], "LJA-7 showing its next step");
  await screenshot("paused");
  await mutateHome((limits) => { limits.total = 8; }, "workers", "limits.json");
  await seats("agent");
  await go(cdp, "#/settings");
  await total((n) => n >= 4, "four tickets counted as at work");
  await openFolds(cdp);
  await says(cdp, "#census", ["By role", "Development", "on "]);
  await screenshot("working");
}

async function workers({ cdp, width, mutateHome, setRun, screenshot }) {
  await mutateHome((config) => { config.parallel = 3; }, "learn-japanese", "orchestrator.json");
  await mutateHome((config) => { config.parallel = 5; }, "achentic-tools", "orchestrator.json");
  await mutateHome((state) => { state.working = { "LJA-6": {}, "LJA-7": {}, "LJA-9": {} }; });
  await setRun({ lock: process.pid });
  await waitLoaded(cdp);
  const shows = async (name, parts) => {
    const row = `#wlist [data-row="${name}"]`;
    await says(cdp, row, parts, `the ${name} line saying ${parts.join(" and ")}`);
    return seen(cdp, row);
  };
  const press = (name, step) => realClick(cdp, `#wlist [data-limit="${name}"][data-step="${step}"]`);
  const clean = async (view) => expect(`${view}: layout faults`, "", (await sound(cdp, view, { touch: width < 640 })).join("; "));
  const saved = (name, value) => {
    const read = name === "total" ? "l.total.value" : `l.projects.find((p) => p.name === '${name}').cap`;
    return until(cdp, `fetch('/api/limits').then((r) => r.json()).then((l) => ${read} === ${value})`, `${name} saved as ${value}`, 8000);
  };
  const toSettings = () => realClick(cdp, '#nav a[data-nav="settings"]');
  const toQueue = () => realClick(cdp, '#nav a[data-nav="queue"]');

  await toSettings();
  expect("the address of Settings", "#/settings", await cdp.evalExpr("location.hash"));
  await shows("total", ["0 workers, not set"]);
  await shows("learn-japanese", ["3 of 3 tickets, not set"]);
  await shows("achentic-tools", ["0 of 5 tickets, not set"]);
  await press("total", 1);
  await shows("total", ["0 of 9 workers"]);
  await saved("total", 9);
  const seats = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`verify-${n}`, { kind: "agent", app: "learn-japanese", ticket: "LJA-7", pid: process.pid }]));
  await mutateHome((ledger) => { ledger.claims = seats; }, "workers", "seats.json");
  await shows("total", ["5 of 9 workers"]);
  await press("total", -1);
  await shows("total", ["5 of 8 workers"]);
  await saved("total", 8);
  await press("learn-japanese", 1);
  await shows("learn-japanese", ["3 of 4 tickets"]);
  await saved("learn-japanese", 4);
  await press("learn-japanese", -1);
  await saved("learn-japanese", 3);
  await cdp.evalExpr("location.reload()");
  await sleep(500);
  await waitLoaded(cdp);
  await shows("total", ["5 of 8 workers"]);
  const kept = await shows("learn-japanese", ["3 of 3 tickets"]);
  expectThat("a number that was set no longer saying not set", !kept.includes("not set"), kept);
  await screenshot("numbers");
  await clean("numbers");

  if (width >= 640) {
    for (const [w, h, touch] of [[360, 780, true], [390, 844, true], [820, 1180, true], [1440, 900, false]]) {
      await size(cdp, w, h, touch);
      const found = await cdp.evalExpr("({ presses: [...document.querySelectorAll('#wlist [data-limit]')].map((b) => b.getBoundingClientRect()).every((r) => r.width >= 43.5 && r.height >= 43.5 && r.left >= 0 && r.right <= innerWidth), way: document.querySelector('#nav a[data-nav=\"settings\"]').checkVisibility(), sideways: document.documentElement.scrollWidth > innerWidth })");
      expect(`${w}x${h}: the limits`, q({ presses: true, way: true, sideways: false }), q(found));
    }
  }

  const reason = async (label, id, words) => {
    await toQueue();
    const row = rowOf(`learn-japanese/${id}`, "#qlist");
    await says(cdp, row, [words], `${id} saying ${words}`);
    await cdp.evalExpr(`document.querySelector('${row}').scrollIntoView({ block: 'center' })`);
    expect(`${label}: the reason cut short`, false, await cdp.evalExpr(`[...document.querySelectorAll('${row} span')].some((el) => getComputedStyle(el).display !== 'inline' && el.scrollWidth > el.clientWidth + 1)`));
    await screenshot(label);
    await clean(label);
  };
  await reason("waiting-cap", "LJA-10", "Waiting: its project's cap is 3 at once");
  await toSettings();
  for (const left of [2, 1, 0]) {
    await press("learn-japanese", -1);
    await saved("learn-japanese", left);
  }
  await shows("learn-japanese", ["3 of 0 tickets", "Paused: this project's cap is 0"]);
  expect("the press for fewer at zero being off", true, await cdp.evalExpr(`document.querySelector('#wlist [data-limit="learn-japanese"][data-step="-1"]').disabled`));
  await screenshot("paused");
  await clean("paused");
  await reason("waiting-paused", "LJA-10", "Paused: this project's cap is 0");
  const both = await seen(cdp, rowOf("learn-japanese/LJA-11", "#qlist"));
  expectThat("a held ticket that also waits for another saying both", both.includes("Paused: this project's cap is 0") && /waits for/i.test(both), both);
  await go(cdp, "#/workers");
  await until(cdp, "S.view === 'settings'", "the old address of the numbers still leading to them", 4000);
}

async function waits({ cdp, sizes, screenshot }) {
  await waitLoaded(cdp);
  const failures = [];
  const check = (what, ok, found) => {
    if (!ok) failures.push(`expected ${what}, found ${q(found)}`);
  };
  const saying = (where, found, parts) => {
    for (const part of parts) check(`${where} to say "${part}"`, flat(found).toLowerCase().includes(part.toLowerCase()), found);
  };
  await until(cdp, "S.tickets.some((t) => t.status === 'waiting')", "the idea in the inbox");
  const idea = await cdp.evalExpr("((t) => t.app + '/' + t.id)(S.tickets.find((t) => t.status === 'waiting'))");
  for (const [width, height, touch] of sizes) {
    await size(cdp, width, height, touch);
    await go(cdp, "#/queue");
    await cdp.evalExpr("scrollTo(0, 0)");
    await says(cdp, "#waits", ["longest chain"]);
    await screenshot(`queue-${width}x${height}`);
    saying(`the line above the queue at ${width}`, await seen(cdp, "#waits"), ["can start now", "2 wait", "longest chain LJA-7 → LJA-11 → LJ-17"]);
    check(`that line in view above the queue at ${width}`, await cdp.evalExpr("((r) => r.height > 0 && r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= document.getElementById('qlist').getBoundingClientRect().top + 1)(document.getElementById('waits').getBoundingClientRect())"), "not in view");
    saying(`the waiting row at ${width}`, await seen(cdp, rowOf("learn-japanese/LJA-11", "#qlist")), ["LJA-7", "the cards of an imported deck", "whole result needed", "LJA-10", "the colours of the dark screen", "only a part needed: the names of the colours"]);
    saying(`the idea's row at ${width}`, await seen(cdp, rowOf(idea, "#qlist")), ["LJA-11", "the number of times a card's sound was played", "not checked yet"]);
    failures.push(...(await sound(cdp, `queue ${width}x${height}`, { touch })));
    await open(cdp, "learn-japanese/LJA-11", '#qlist [data-open="learn-japanese/LJA-11"]');
    saying(`the waiting ticket's pop-up at ${width}`, await seen(cdp, "#dverd"), ["the cards of an imported deck", "whole result needed", "without an imported deck there is no sound to play", "only a part needed: the names of the colours", "no longer waits for", "LJA-9", "two separate parts of a card"]);
    failures.push(...(await sound(cdp, `waiting ticket ${width}x${height}`, { touch })));
    await screenshot(`ticket-${width}x${height}`);
    await close(cdp);
  }
  failAll(failures);
}
waits.sizes = [
  [390, 844, true],
  [820, 1180, true],
  [1440, 900, false],
];
waits.touch = true;

const GIB = 1024 ** 3;
const DOT = { fine: "bg-emerald-500", tight: "bg-amber-500", critical: "bg-red-500", none: "bg-neutral-400" };
const table = (heading) => `(() => { let node = [...document.querySelectorAll('#mbody h3')].find((h) => h.textContent.startsWith(${q(heading)})); while (node && node.tagName !== 'DL') node = node.nextElementSibling; return node ? [...node.children].map((row) => [...row.children].map((cell) => cell.textContent)) : []; })()`;

async function memory({ cdp, sizes, setRun, setMemory, mutateHome, screenshot }) {
  await waitLoaded(cdp);
  await setRun({ lock: process.pid });
  await mutateHome((state) => {
    state.working = { "LJA-7": { run: process.pid } };
  });
  const processes = [
    { pid: process.pid, ppid: 1, bytes: 2 * GIB, command: "/usr/local/bin/node" },
    { pid: process.pid + 100000, ppid: process.pid, bytes: GIB, command: "claude" },
    { pid: process.pid + 200000, ppid: 1, bytes: 3 * GIB, command: "/Applications/Mail.app/Contents/MacOS/Mail" },
  ];
  const states = [
    { name: "tight", level: "tight", word: "tight", reading: { level: "tight", processes } },
    { name: "critical", level: "critical", word: "critical", reading: { level: "critical", processes }, keep: true },
    { name: "no judgement", level: "none", word: "10.0 of 16.0 GB", reading: { level: null, processes } },
    { name: "fine", level: "fine", word: "fine", reading: { level: "fine", processes } },
    { name: "no reading", level: "none", word: "No reading since", reading: null, keep: true },
  ];
  await go(cdp, "#/settings");
  for (const { name, level, word, reading, keep } of states) {
    await setMemory(reading);
    await until(cdp, `((chip) => chip.dataset.level === '${level}' && chip.innerText.replace(/\\s+/g, ' ').includes('${word}'))(document.getElementById('bmac'))`, `the memory line turning ${name}`, 30000);
    for (const [width, height, touch] of sizes) {
      const tag = `${name} at ${width}x${height}`;
      await size(cdp, width, height, touch);
      const chip = await cdp.evalExpr(`(() => { const chip = document.getElementById('bmac'); chip.scrollIntoView({ block: 'center' }); const box = chip.getBoundingClientRect(), probe = document.createElement('span'); probe.className = '${DOT[level]}'; document.body.append(probe); const wanted = getComputedStyle(probe).backgroundColor; probe.remove(); return { colour: getComputedStyle(chip.querySelector('span span')).backgroundColor === wanted, inside: box.width > 0 && box.left >= 0 && box.right <= innerWidth, onTop: chip.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)), tall: box.height >= 43.5, cut: chip.scrollWidth > chip.clientWidth + 1 }; })()`);
      expect(`the line's dot colour, place and size for ${tag}`, q({ colour: true, inside: true, onTop: true, tall: true, cut: false }), q(chip));
      await click(cdp, "#bmac");
      await until(cdp, "S.det['settings|mac'] && /What uses/i.test(document.getElementById('mbody').innerText)", `the details for ${tag}`);
      const details = await seen(cdp, "#mbody");
      const facts = ["Memory in use", "10.0 GB of 16.0 GB", "Moved to the disk", "1.0 GB", "Processor busy", "20%", "Free on the disk"];
      if (name === level) facts.push(`${name[0].toUpperCase()}${name.slice(1)} since`);
      if (reading === null) facts.push("No reading since");
      for (const part of facts) expectThat(`the details to show ${part} for ${tag}`, details.includes(part), details);
      const uses = await cdp.evalExpr(table("What uses"));
      const past = await cdp.evalExpr(table("Tight or critical"));
      const amounts = uses.map(([, amount]) => Number.parseFloat(amount));
      const summed = amounts.slice(0, -1).reduce((sum, amount) => sum + amount, 0);
      expectThat(`the parts adding up to the total for ${tag}`, amounts.length > 2 && uses.at(-1)[0] === "Total in use" && Math.abs(summed - amounts.at(-1)) <= 0.05 * amounts.length, q(uses));
      expectThat(`a build row for the run that holds the lock for ${tag}`, uses.some(([part, amount]) => part.startsWith("Building ") && amount === "3.0 GB"), q(uses));
      expectThat(`an entry in the last 24 hours for ${tag}`, past.some(([entry]) => /^(Tight|Critical) from /.test(entry)), q(past));
      expect(`sideways scroll with the details open for ${tag}`, false, await cdp.evalExpr("document.documentElement.scrollWidth > innerWidth"));
      if (keep) await screenshot(`${level}-${width}x${height}`);
      await click(cdp, "#bmac");
      await until(cdp, "!S.det['settings|mac']", `the details closing for ${tag}`, 4000);
    }
  }
}
memory.sizes = [
  [1440, 900, false],
  [390, 844, true],
];

const SAMPLER = `
import { createMemory, createProbe } from ${JSON.stringify(new URL("../../mission-control/lib/memory.mjs", import.meta.url).href)};
const memory = createMemory({ home: process.argv[1], probe: createProbe() });
for (let taken = 0; taken < Number(process.argv[2]); taken++) await memory.sample();
`;

function childCpuSeconds(home, readings) {
  const printed = execFileSync("sh", ["-c", '"$@" || exit 1; times', "sh", process.execPath, "--input-type=module", "-e", SAMPLER, home, String(readings)], { encoding: "utf8" });
  const children = printed.trim().split("\n").at(-1);
  return [...children.matchAll(/(\d+)m([\d.]+)s/g)].reduce((sum, [, minutes, rest]) => sum + Number(minutes) * 60 + Number(rest), 0);
}

function samplerCost(home, readings) {
  const copy = join(mkdtempSync(join(tmpdir(), "mc-cost-")), "home");
  cpSync(home, copy, { recursive: true });
  const startupSeconds = childCpuSeconds(copy, 0);
  const cpuSeconds = childCpuSeconds(copy, readings);
  const cpuSecondsPerReading = (cpuSeconds - startupSeconds) / readings;
  return { readings, cpuSeconds, startupSeconds, cpuSecondsPerReading, percentOfOneCoreEvery8s: (cpuSecondsPerReading / 8) * 100 };
}

async function memoryReal({ cdp, appUrl, home, evidence, screenshot }) {
  await waitLoaded(cdp);
  const freshReading = () =>
    waitFor(
      async () => {
        const found = await (await fetch(`${appUrl}/api/memory`)).json();
        return found.age !== null && found.age < 1000 ? found : null;
      },
      { timeoutMs: 30000, intervalMs: 200, label: "a reading of this machine just taken" },
    );
  const system = (command, ...args) => execFileSync(command, args, { encoding: "utf8" }).trim();
  const written = { platform: process.platform, attempts: [] };
  const mac = process.platform === "darwin";
  let matched = false;
  while (!matched && written.attempts.length < 2) {
    const missionControl = await freshReading();
    if (!mac) {
      written.attempts.push({ missionControl });
      matched = true;
      continue;
    }
    const pressure = system("sysctl", "-n", "kern.memorystatus_vm_pressure_level");
    const swapUsage = system("sysctl", "-n", "vm.swapusage");
    const vmStat = system("vm_stat");
    const level = { 1: "fine", 2: "tight", 4: "critical" }[pressure] ?? null;
    matched = missionControl.level === level;
    written.attempts.push({ missionControl, system: { pressure, level, swapUsage, usedFromVmStat: pagesUsed(vmStat), vmStat } });
  }
  if (mac) written.sampler = samplerCost(home, 30);
  await evidence("memory-real.json", `${JSON.stringify(written, null, 2)}\n`);
  await go(cdp, "#/settings");
  await until(cdp, "/fine|tight|critical|GB/.test(document.getElementById('bmac').innerText)", "the line showing this machine");
  await screenshot("settings");
  expectThat("the word to match the operating system's judgement", matched, q(written.attempts.map((one) => [one.missionControl.level, one.system?.pressure])));
  if (mac) expectThat("the sampler to take less than 1% of one core", written.sampler.percentOfOneCoreEvery8s < 1, q(written.sampler));
}
memoryReal.sizes = [[1440, 900]];
memoryReal.realMemory = true;

async function filed({ cdp, screenshot }) {
  await waitLoaded(cdp);
  await until(cdp, "S.tickets.some((t) => t.status === 'proposed')", "the filed tickets", 15000);
  await go(cdp, "#/queue");
  const row = rowOf("learn-japanese/LJA-20", "#qlist");
  await says(cdp, row, ["LJA-20", "Hear every word", "Waits for pull request #31"]);
  expect("the row's link to the pull request", "https://github.com/demo/Learn-Japanese-Anki/pull/31", await cdp.evalExpr(`document.querySelector('${row} a').href`));
  await screenshot("row");
  await open(cdp, "learn-japanese/LJA-20", '#qlist [data-open="learn-japanese/LJA-20"]');
  await says(cdp, "#detail", ["filed from another machine"], "the ticket's text in its pop-up", 8000);
  await screenshot("popup");
  await close(cdp);
  await go(cdp, "#/");
  await says(cdp, "#nyl", ["Number filed twice", "#33"]);
  await screenshot("needs-you");
}
filed.pulls = [
  { number: 31, id: "LJA-20", title: "Hear every word" },
  { number: 32, id: "LJA-21", title: "Practise on the train" },
  { number: 33, id: "LJA-21", title: "A darker screen at night" },
];

const PLACE = "({ view: S.view, app: S.app, open: document.getElementById('detail').open, hash: location.hash })";

async function pages({ cdp, sizes, appUrl, setRun, screenshot, log }) {
  const failures = [];
  const soft = softly(failures, log);
  await waitLoaded(cdp);
  await setRun({ lock: process.pid });
  const at = (view, hash, label) => until(cdp, `((p) => p.view === ${q(view)} && !p.open && p.hash === ${q(hash)})(${PLACE})`, label ?? `${view} at ${hash}`, 6000);
  const fresh = async (hash) => {
    await navigate(cdp, `${appUrl}/${hash}`);
    await waitLoaded(cdp);
    await cdp.send("Page.resetNavigationHistory");
  };
  const reloaded = async () => {
    const loaded = cdp.waitForEvent("Page.loadEventFired");
    await cdp.send("Page.reload");
    await loaded;
    await waitLoaded(cdp);
  };
  for (const [width, height, touch] of sizes) {
    await size(cdp, width, height, touch);
    const closers = [["Close", () => click(cdp, "#dx")], ["Escape", () => pressKey(cdp, "Escape", 27)], ["a press outside", () => tapAt(cdp, 10, 10)], ["Back", () => cdp.evalExpr("history.back()")]];
    for (const [name, closer] of closers.slice(0, 3)) {
      await soft(`${width} a ticket address, ${name}`, async () => {
        await fresh("#learn-japanese/LJA-2");
        await loadedTicket(cdp, "learn-japanese/LJA-2");
        await closer();
        await at("home", "#/", "closing to Home, nothing having been under it");
      });
    }
    for (const [view, hash, list] of [["queue", "#learn-japanese/queue", "#qlist"], ["tickets", "#/tickets", "#found"]]) {
      const scrolled = async (back = 0) => {
        await until(cdp, `document.querySelectorAll('${list} [data-open]').length > 1`, `rows on ${view}`);
        const row = await cdp.evalExpr(`(() => { const rows = document.querySelectorAll('${list} [data-open]'), el = rows[rows.length - 1 - ${back}]; el.scrollIntoView({ block: 'center' }); return { key: el.dataset.open, at: Math.round(scrollY) }; })()`);
        expectThat(`${view} scrolled down`, row.at > 0, q(row));
        return row;
      };
      const openRow = async (row) => {
        await click(cdp, `${list} [data-open="${row.key}"]`);
        await loadedTicket(cdp, row.key);
      };
      const backAt = async (row) => {
        await at(view, hash);
        await until(cdp, `Math.abs(scrollY - ${row.at}) <= 2`, `${view} scrolled where it was, ${row.at}`, 4000);
      };
      await size(cdp, width, 420, touch);
      for (const [name, closer] of closers) {
        await soft(`${width} ${view}, a ticket, ${name}`, async () => {
          await fresh(hash);
          const row = await scrolled();
          await openRow(row);
          await closer();
          await backAt(row);
        });
      }
      await soft(`${width} ${view}, a ticket, reload, Close`, async () => {
        await fresh(hash);
        await openRow(await scrolled());
        await reloaded();
        await until(cdp, OPEN, "the ticket still open after a reload");
        await close(cdp);
        await at(view, hash);
      });
      await soft(`${width} ${view}, two tickets in a row, then Back`, async () => {
        await fresh("");
        await go(cdp, hash);
        for (const back of [0, 1]) {
          const row = await scrolled(back);
          await openRow(row);
          await close(cdp);
          await backAt(row);
        }
        await cdp.evalExpr("history.back()");
        await at("home", "", "Home, which was shown before the list");
      });
      await size(cdp, width, height, touch);
    }
    for (const hash of ["#/projects", "#learn-japanese", "#/tickets", "#/settings"]) {
      await soft(`${width} the logo from ${hash}`, async () => {
        await fresh(hash);
        await realClick(cdp, "#brand");
        await at("home", "#/");
      });
    }
    await soft(`${width} the logo with the keyboard`, async () => {
      await fresh("#/queue");
      const logo = await cdp.evalExpr("((el) => { el.focus(); return { focused: document.activeElement === el, link: el.matches('a[href]'), label: el.getAttribute('aria-label') }; })(document.getElementById('brand'))");
      expectThat("a logo the keyboard reaches, named as the way home", logo.focused && logo.link && /home/.test(logo.label), q(logo));
      await pressKey(cdp, "Enter", 13, "keyDown");
      await cdp.send("Input.dispatchKeyEvent", { type: "char", text: "\r" });
      await at("home", "#/");
    });
    await soft(`${width} Back and Forward between pages`, async () => {
      await fresh("");
      await realClick(cdp, '#nav a[data-nav="queue"]');
      await at("queue", "#/queue");
      await cdp.evalExpr("history.back()");
      await at("home", "");
      await cdp.evalExpr("history.forward()");
      await at("queue", "#/queue");
    });
    await soft(`${width} the addresses other tickets preview`, async () => {
      await fresh("#/overview");
      expect("#/overview opens Home", "home", await cdp.evalExpr("S.view"));
      await fresh("#learn-japanese/overview");
      expect("a project's overview address opens the project", "project learn-japanese", await cdp.evalExpr("S.view + ' ' + S.app"));
      await screenshot(`addresses-${width}`);
    });

    const answering = async (answer, check) => {
      const { identifier } = await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `(() => { const real = window.fetch; window.fetch = (url, ...rest) => (String(url).startsWith('/api/') ? ${answer} : real(url, ...rest)); })()`,
      });
      try {
        await check();
      } finally {
        await cdp.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
      }
    };
    const views = [["home", ""], ["queue", "#/queue"], ["tickets", "#/tickets"], ["projects", "#/projects"], ["project", "#learn-japanese"], ["settings", "#/settings"]];
    await answering("new Promise(() => {})", async () => {
      for (const [name, hash] of views) {
        await soft(`${width} ${name} before the server has answered`, async () => {
          await navigate(cdp, `${appUrl}/${hash}`);
          const drawn = await cdp.evalExpr("document.body.innerText");
          await screenshot(`loading-${name}-${width}`);
          expectThat("it saying that it is loading", /Loading/.test(drawn), q(drawn));
          const untrue = drawn.match(/\b0\s+working|No project has run yet|No tickets yet|No other machine|Nothing is running|Nothing is being built|Nothing needs you|Nothing is waiting/);
          expectThat("nothing saying that there is none", !untrue, q(untrue?.[0]));
        });
      }
    });
    await answering("Promise.resolve(new Response(JSON.stringify({ error: 'a made-up mistake' }), { status: 500 }))", async () => {
      for (const [name, hash] of views) {
        await soft(`${width} ${name} when the server answers with a mistake`, async () => {
          await navigate(cdp, `${appUrl}/${hash}`);
          await says(cdp, "#warn", ["Mission control is not answering: a made-up mistake"], "the line naming the mistake", 4000);
        });
      }
    });
  }
  failAll(failures);
}
pages.sizes = [
  [1440, 900, false],
  [390, 844, true],
];

const MENU = `(() => {
  const nav = document.getElementById('nav').getBoundingClientRect(), logo = document.querySelector('#brand svg').getBoundingClientRect(), head = document.getElementById('top').getBoundingClientRect();
  return {
    entries: [...document.querySelectorAll('#nav a')].filter((a) => a.checkVisibility()).length,
    place: nav.bottom >= innerHeight - 1 && nav.top > innerHeight / 2 ? 'bottom' : nav.bottom <= head.bottom + 1 ? 'top' : q(nav.toJSON()),
    share: nav.height / innerHeight,
    logo: Math.abs(logo.width / logo.height - 1.2) < 0.05 && logo.top >= head.top && logo.bottom <= head.bottom && document.getElementById('brand').textContent.trim() === 'Achentic',
  };
  function q(value) { return JSON.stringify(value); }
})()`;

const PAGES = [["home", "#/"], ["queue", "#/queue"], ["tickets", "#/tickets"], ["projects", "#/projects"], ["project", "#learn-japanese"], ["settings", "#/settings"]];
const OPENED = [["ticket-blocked", "learn-japanese/LJA-5"], ["ticket-live", "learn-japanese/LJA-7"], ["ticket-finished", "learn-japanese/LJA-1"], ["ticket-pull-request", "achentic-tools/AT-4"]];

async function looks({ cdp, sizes, setupPreview, setRun, mutateHome, appendLiveStep, screenshot, log }) {
  const failures = [];
  const soft = softly(failures, log);
  await waitLoaded(cdp);
  await setupPreview();
  await mutateHome((state) => {
    state.tickets["LJA-10"] = { status: "blocked", branch: "agent/LJA-10", attempts: 1, reason: "Blocked, so that Home offers Try again" };
  });
  await setRun({ lock: process.pid });
  await setRun({ lock: 0, appendLog: `${new Date().toISOString()} run: 1 blocked, the run stopped on its own`, appName: "achentic-tools" });
  for (let step = 0; step < 20; step += 1) await appendLiveStep(`node --test step-${step}`);
  await cdp.evalExpr(`fetch('/api/machines/verify-pc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: ${q(q(demoMachineReport()))} }).then((answer) => answer.status)`);
  await until(cdp, "S.tickets.some((t) => t.id === 'LJA-10' && t.status === 'blocked') && S.tickets.some((t) => t.id === 'LJA-7' && t.status === 'building') && S.apps.some((a) => a.run?.state === 'stopped') && S.machines.length > 0", "a blocked and a running ticket, a stopped run and a second machine", 25000);
  await complete(cdp);

  const grounds = [];
  for (const theme of ["light", "dark"]) {
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
    grounds.push(await cdp.evalExpr("getComputedStyle(document.documentElement).backgroundColor"));
    for (const [width, height, touch, device] of sizes) {
      if (!device && theme === "dark") continue;
      await size(cdp, width, height, touch);
      const tag = `${width}x${height} ${theme}`;
      const keep = async (name) => {
        if (device) await screenshot(`${device}-${name}-${theme}`);
      };
      const clean = async (name) => failures.push(...(await sound(cdp, `${tag} ${name}`, { touch })));

      for (const [name, hash] of PAGES) {
        await soft(`${tag} ${name}`, async () => {
          await go(cdp, hash);
          await cdp.evalExpr("scrollTo(0, 0)");
          await keep(name);
          await openFolds(cdp);
          await sleep(100);
          await clean(name);
          const menu = await cdp.evalExpr(MENU);
          expect("the menu: four entries, at the bottom of a phone and the top elsewhere, and the logo", q({ entries: 4, place: width < 640 ? "bottom" : "top", logo: true }), q({ entries: menu.entries, place: menu.place, logo: menu.logo }));
          if (width < 640) expectThat("a menu that leaves the screen to the page", menu.share <= 0.22, String(menu.share));
          await cdp.evalExpr("scrollTo(0, document.documentElement.scrollHeight)");
          if (width < 640) expect("the end of the page reaching above the menu", true, await cdp.evalExpr("[...document.querySelectorAll('#main a, #main button, #main summary, #main p')].filter((el) => el.checkVisibility()).every((el) => el.getBoundingClientRect().bottom <= document.getElementById('nav').getBoundingClientRect().top + 1)"));
        });
      }
      for (const [name, key] of OPENED) {
        await soft(`${tag} ${name}`, async () => {
          await go(cdp, "#/");
          await open(cdp, key);
          await keep(name);
          await openFolds(cdp);
          await clean(name);
          await cdp.evalExpr("showBox(document.getElementById('nynotice'), false), showNeedsNotice([{ k: 'ready', t: { id: 'NOTICE-2', title: 'Notice marker', app: 'learn-japanese' } }])");
          expect("an arrival notice over an open ticket", true, await cdp.evalExpr("document.getElementById('nynotice').classList.contains('hidden')"));
          await close(cdp);
        });
      }
      await soft(`${tag} notices`, async () => {
        await cdp.evalExpr("toast('Saved'), toast('That did not work.', true), showNeedsNotice([{ k: 'ready', t: { id: 'NOTICE-1', title: 'Notice marker', app: 'learn-japanese' } }]), showBox(document.getElementById('updatebar'), true)");
        await clean("notices");
        const clear = await cdp.evalExpr("((boxes, nav) => boxes.length === 3 && boxes.every((r, i) => r.width > 0 && r.left >= 0 && r.right <= innerWidth && (r.bottom <= nav.top + 1 || r.top >= nav.bottom - 1) && boxes.slice(i + 1).every((o) => r.bottom <= o.top + 1 || r.top >= o.bottom - 1)))([...document.querySelectorAll('#nynotice span, #toasts > .toast')].map((el) => el.getBoundingClientRect()), document.getElementById('nav').getBoundingClientRect())");
        expect("notices on the screen, clear of the menu and of each other", true, clear);
        await keep("notices");
        await cdp.evalExpr("document.querySelectorAll('#toasts > .toast').forEach((el) => el.remove()), showBox(document.getElementById('nynotice'), false), showBox(document.getElementById('updatebar'), false), showBox(document.getElementById('login'), true)");
        await clean("sign-in");
        await keep("sign-in");
        await cdp.evalExpr("showBox(document.getElementById('login'), false)");
      });
    }
  }
  if (grounds[0] === grounds[1]) failures.push(`expected the page to follow the device's light or dark setting, found ${grounds[0]} for both`);
  failAll(failures);
}
looks.sizes = [
  [360, 780, true, "narrow"],
  [390, 844, true, "phone"],
  [820, 1180, true, "tablet"],
  [1440, 900, false, "computer"],
  [667, 375, true, null],
  [1180, 820, true, null],
];
looks.touch = true;
looks.needsTrackers = true;
looks.errorMemory = ERRORS_WITH_TICKETS;

const changed = (cdp, selector, words) => says(cdp, selector, [words], `the refresh bringing ${words}`);

async function refreshKeeps({ cdp, setRun, mutateHome, appendLiveStep, screenshot }) {
  await waitLoaded(cdp);
  await setRun({ lock: process.pid });
  const block = (id, reason) => mutateHome((state) => {
    state.tickets[id] = { status: "blocked", branch: `agent/${id}`, attempts: 1, reason };
  });

  await size(cdp, 390, 500, true);
  await go(cdp, "#/tickets");
  await until(cdp, "document.querySelectorAll('#found li').length > 5", "a long list");
  await cdp.evalExpr("(() => { const find = document.getElementById('find'); find.focus(); find.value = 'a'; find.dispatchEvent(new Event('input', { bubbles: true })); scrollTo(0, 260); })()");
  await block("LJA-10", "Changed under the reader");
  await until(cdp, "S.tickets.find((t) => t.id === 'LJA-10')?.status === 'blocked'", "the refresh", 20000);
  expect("the search, its focus and the scroll place over a refresh", q({ value: "a", focused: true, at: 260 }), q(await cdp.evalExpr("({ value: document.getElementById('find').value, focused: document.activeElement.id === 'find', at: Math.round(scrollY) })")));

  await go(cdp, "#/settings");
  await until(cdp, "Boolean(document.querySelector('#activity details') && document.querySelector('#census details'))", "the folds of Settings");
  await openFolds(cdp);
  await cdp.evalExpr("scrollTo(0, 200)");
  await appendLiveStep("node --test after-the-fold-was-opened");
  await changed(cdp, "#activity", "after-the-fold-was-opened");
  expect("opened folds and the scroll place on Settings", q({ closed: 0, at: 200 }), q(await cdp.evalExpr("({ closed: document.querySelectorAll('main details:not([open])').length, at: Math.round(scrollY) })")));

  await open(cdp, "learn-japanese/LJA-5");
  await click(cdp, '#detail [data-d$="|phase-3"] summary');
  await cdp.evalExpr(`${NOTE}'half a sentence')`);
  await cdp.evalExpr("document.getElementById('detail').scrollTop = 150");
  await block("LJA-5", "A reason that arrived while the owner was writing");
  await changed(cdp, "#dverd", "arrived while the owner was writing");
  const kept = await cdp.evalExpr(`({ open: ${OPEN}, note: document.getElementById('dagainnote').value, fold: document.querySelector('#detail [data-d$="|phase-3"]').open, scrolled: document.getElementById('detail').scrollTop > 100 })`);
  expect("the ticket, the note, the fold and the place over a refresh", q({ open: true, note: "half a sentence", fold: true, scrolled: true }), q(kept));
  await screenshot("ticket");
  await cdp.evalExpr(`${NOTE}'')`);
  await close(cdp);

  for (let step = 0; step < 20; step += 1) await appendLiveStep(`node --test step-${step}`);
  await open(cdp, "learn-japanese/LJA-7");
  await until(cdp, "((el) => el && el.scrollHeight > el.clientHeight + 40)(document.getElementById('dlive'))", "a live log that scrolls", 10000);
  await cdp.evalExpr("(() => { const el = document.getElementById('dlive'); el.scrollTop = 30; el.dispatchEvent(new Event('scroll')); })()");
  await setRun({ appendLog: `${new Date().toISOString()} LJA-7 Deck import from Anki (.apkg): a step logged while the owner was reading` });
  await changed(cdp, "#dfolds", "a step logged while the owner was reading");
  expect("the place in the live log over a refresh", 30, await cdp.evalExpr("Math.round(document.getElementById('dlive').scrollTop)"));
}
refreshKeeps.sizes = [[390, 844, true]];
refreshKeeps.touch = true;

export const FLOWS = {
  headcount,
  workers,
  filed,
  pages,
  loading,
  arrival,
  tabs,
  projects,
  idea,
  "run-state": runState,
  "live-log": liveLog,
  merging,
  preview,
  reload,
  "reload-guard": reloadGuard,
  looks,
  refresh: refreshKeeps,
  "ticket-popup": popup,
  "needs-you-open": needsYouOpen,
  "try-again": tryAgain,
  guard,
  disk,
  merged,
  development,
  "view-only": viewOnly,
  waits,
  memory,
  "memory-real": memoryReal,
};

export const WIDTHS = [1440, 390];
