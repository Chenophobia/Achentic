const pptxgen = require("pptxgenjs");
const SKILL = process.env.PPTX_SKILL_DIR;
if (!SKILL) throw new Error("set PPTX_SKILL_DIR to the folder of the pptx skill (it holds scripts/apply_theme.js)");
const { applyTheme } = require(SKILL + "/scripts/apply_theme.js");
const OUT = require("node:path").join(__dirname, "../..", "Agentic dev cycle.pptx");

const THEME = {
  name: "Gate Green",
  headFontFace: "Calibri",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1B1F23", lt1: "FFFFFF", dk2: "30363D", lt2: "F1F4F6",
    accent1: "1F883D", accent2: "BF8700", accent3: "0969DA",
    accent4: "CF222E", accent5: "57606A", accent6: "8250DF",
    hlink: "0969DA", folHlink: "8250DF",
  },
};

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Agentic dev cycle";
const C = pres.SchemeColor;
const INK = C.text1, WHITE = C.background1, SLATE = C.text2, MIST = C.background2;
const GREEN = C.accent1, AMBER = C.accent2, BLUE = C.accent3, RED = C.accent4, GRAY = C.accent5, PURPLE = C.accent6;

pres.defineSlideMaster({
  title: "DARK",
  background: { color: THEME.colors.dk1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 2.2, w: 11.7, h: 1.6, fontSize: 48, bold: true, color: WHITE, align: "left", valign: "bottom", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.8, y: 4.0, w: 11.7, h: 1.2, fontSize: 20, color: MIST, align: "left", valign: "top", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: THEME.colors.lt1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.4, w: 12.1, h: 0.9, fontSize: 34, bold: true, color: INK, align: "left", valign: "middle", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: 12.2, y: 6.95, w: 0.6, h: 0.3, fontSize: 10, color: GRAY, align: "right" },
});
pres.defineSlideMaster({
  title: "DARK_CONTENT",
  background: { color: THEME.colors.dk1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.4, w: 12.1, h: 0.9, fontSize: 34, bold: true, color: WHITE, align: "left", valign: "middle", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: 12.2, y: 6.95, w: 0.6, h: 0.3, fontSize: 10, color: MIST, align: "right" },
});

let n = 0;
const name = (p) => `${p}-${++n}`;
function card(s, x, y, w, h, fill) {
  s.addShape(pres.ShapeType.roundRect, { x, y, w, h, fill: { color: fill }, line: { color: fill, width: 0 }, rectRadius: 0.08, objectName: name("card") });
}
function txt(s, t, o) {
  s.addText(t, Object.assign({ isTextBox: true, margin: 0, valign: "top", color: INK, fontSize: 14, objectName: name("text") }, o));
}
function mono(s, t, o) {
  txt(s, t, Object.assign({ fontFace: "Courier New", fontSize: 12 }, o));
}
function dot(s, label, x, y, fill, d = 0.5, fs = 16) {
  s.addText(String(label), { shape: pres.ShapeType.ellipse, x, y, w: d, h: d, fill: { color: fill }, line: { color: fill, width: 0 }, color: WHITE, bold: true, fontSize: fs, align: "center", valign: "middle", margin: 0, objectName: name("dot") });
}
function pill(s, label, x, y, w, h, fill, fg = WHITE, fs = 13) {
  s.addText(label, { shape: pres.ShapeType.roundRect, rectRadius: 0.08, x, y, w, h, fill: { color: fill }, line: { color: fill, width: 0 }, color: fg, bold: true, fontSize: fs, align: "center", valign: "middle", margin: 0, objectName: name("pill") });
}
function arrow(s, x, y, w = 0.25, col = GRAY) {
  s.addShape(pres.ShapeType.rightArrow, { x, y, w, h: 0.28, fill: { color: col }, line: { color: col, width: 0 }, objectName: name("arrow") });
}
function node(s, title, sub, x, y, w, h, fill, fg = WHITE) {
  card(s, x, y, w, h, fill);
  txt(s, title, { x: x + 0.1, y: y + 0.12, w: w - 0.2, h: 0.4, fontSize: 15, bold: true, color: fg, align: "center", valign: "middle" });
  txt(s, sub, { x: x + 0.1, y: y + 0.55, w: w - 0.2, h: h - 0.65, fontSize: 12, color: fg, align: "center" });
}
function bullets(items, o = {}) {
  return items.map((t, i) => ({ text: t, options: Object.assign({ bullet: true, breakLine: i < items.length - 1 }, o) }));
}
const hdr = (t) => ({ text: t, options: { bold: true, color: WHITE, fill: { color: THEME.colors.dk1 }, fontSize: 14 } });
function table(s, head, rows, o, style = () => ({})) {
  const body = rows.map((r, i) => r.map((t, j) => ({
    text: t,
    options: Object.assign({ fontSize: 14, color: INK, bold: j === 0, fill: { color: i % 2 ? THEME.colors.lt2 : THEME.colors.lt1 } }, style(i, j)),
  })));
  s.addTable([head.map(hdr), ...body], Object.assign({ valign: "middle", margin: [0, 8, 0, 8], border: { type: "none" }, objectName: name("table") }, o));
}
function content(section, title, master = "CONTENT") {
  const s = pres.addSlide({ masterName: master, sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  return s;
}

const PHASES = [
  { name: "Plan", who: "You", col: AMBER },
  { name: "Design", who: "Builder agent", col: PURPLE },
  { name: "Build", who: "Builder agent", col: PURPLE },
  { name: "Test", who: "Scripts, then verifier", col: GREEN },
  { name: "Deploy", who: "You", col: AMBER },
  { name: "Maintain", who: "Sensors", col: BLUE },
];
const STRIP_W = 1.9, STRIP_STEP = 2.04;
function strip(s, active, y = 1.45) {
  PHASES.forEach((p, i) => {
    const on = i === active;
    pill(s, `${i + 1}  ${p.name}`, 0.6 + i * STRIP_STEP, y, STRIP_W, 0.42, on ? p.col : MIST, on ? WHITE : GRAY);
  });
}
function legend(s, y) {
  [["You", AMBER], ["Agent: uses tokens", PURPLE], ["Script: no tokens", GREEN], ["Sensor: watches the live app", BLUE]].forEach(([t, col], i) => {
    dot(s, "", 0.6 + i * 3.05, y, col, 0.28);
    txt(s, t, { x: 1.0 + i * 3.05, y, w: 2.6, h: 0.28, fontSize: 14, valign: "middle", color: SLATE });
  });
}

function phaseSlide(i, title, d) {
  const s = content("The six phases", title);
  strip(s, i);
  card(s, 0.6, 2.15, 6.4, 3.6, MIST);
  txt(s, "What happens", { x: 0.9, y: 2.35, w: 5.8, h: 0.35, fontSize: 16, bold: true });
  txt(s, bullets(d.what), { x: 0.9, y: 2.85, w: 5.8, h: 2.8, fontSize: 16, color: SLATE, paraSpaceAfter: 12 });
  card(s, 0.6, 5.95, 3.1, 0.8, MIST);
  txt(s, "WHO", { x: 0.85, y: 6.03, w: 2.6, h: 0.25, fontSize: 10, bold: true, color: GRAY });
  txt(s, d.who, { x: 0.85, y: 6.3, w: 2.7, h: 0.4, fontSize: 14, bold: true, color: PHASES[i].col });
  card(s, 3.9, 5.95, 3.1, 0.8, MIST);
  txt(s, "SAVED AS", { x: 4.15, y: 6.03, w: 2.6, h: 0.25, fontSize: 10, bold: true, color: GRAY });
  (d.saved.includes("/") ? mono : txt)(s, d.saved, { x: 4.15, y: 6.3, w: 2.75, h: 0.4, fontSize: d.saved.includes("/") ? 12 : 14, valign: "top" });

  card(s, 7.3, 2.15, 5.4, 2.95, INK);
  txt(s, "Skills used here", { x: 7.6, y: 2.35, w: 4.8, h: 0.35, fontSize: 16, bold: true, color: WHITE });
  const runs = [];
  d.skills.forEach(([label, list], k) => {
    runs.push({ text: label, options: { bold: true, color: PHASES[i].col === AMBER ? "E3B341" : WHITE, breakLine: true, fontSize: 12 } });
    runs.push({ text: list, options: { color: MIST, breakLine: k < d.skills.length - 1, paraSpaceAfter: 8 } });
  });
  txt(s, runs, { x: 7.6, y: 2.8, w: 4.8, h: 2.2, fontSize: 14, paraSpaceAfter: 2 });

  card(s, 7.3, 5.3, 5.4, 1.45, MIST);
  txt(s, "ORCHESTRATOR", { x: 7.6, y: 5.42, w: 4.8, h: 0.25, fontSize: 10, bold: true, color: GREEN });
  txt(s, d.orch, { x: 7.6, y: 5.72, w: 4.8, h: 0.95, fontSize: 14, color: INK });
  return s;
}

pres.addSection({ title: "Overview" });
{
  const s = pres.addSlide({ masterName: "DARK", sectionTitle: "Overview" });
  s.addText("Write a ticket. Press merge.", { placeholder: "title" });
  s.addText("The AI work cycle in six phases: who does each one, which skills run in it, and where the orchestrator sits.", { placeholder: "body" });
  PHASES.forEach((p, i) => dot(s, i + 1, 0.8 + i * 0.7, 1.2, p.col, 0.55, 18));
  txt(s, "Status 2026-11-26  ·  loop proven on real tickets, started by hand  ·  nothing scheduled yet", { x: 0.8, y: 6.5, w: 11.7, h: 0.4, fontSize: 12, color: MIST });
}

{
  const s = content("Overview", "Every ticket moves through the same six phases");
  const lines = [
    "An idea becomes a ticket with a pass/fail done-check",
    "Builder traces the code, writes its plan first",
    "Builder changes code on a branch, writes a report",
    "Six gates, browser drive, a second agent tries to break it",
    "You read the verdict, merge and push",
    "Sensors watch the live app and file new tickets",
  ];
  const w = 1.85, gap = 0.2, y = 1.65, h = 3.25;
  PHASES.forEach((p, i) => {
    const x = 0.6 + i * (w + gap);
    card(s, x, y, w, h, MIST);
    dot(s, i + 1, x + 0.25, y + 0.3, p.col, 0.6, 20);
    txt(s, p.name, { x: x + 0.25, y: y + 1.1, w: w - 0.4, h: 0.45, fontSize: 20, bold: true });
    txt(s, p.who, { x: x + 0.25, y: y + 1.55, w: w - 0.4, h: 0.3, fontSize: 12, bold: true, color: p.col });
    txt(s, lines[i], { x: x + 0.25, y: y + 1.95, w: w - 0.4, h: 1.25, fontSize: 14, color: SLATE });
    if (i < PHASES.length - 1) arrow(s, x + w - 0.02, y + 0.46, 0.24);
  });
  s.addShape(pres.ShapeType.leftArrow, { x: 2.6, y: 5.1, w: 10.1, h: 0.42, fill: { color: THEME.colors.lt2 }, line: { color: THEME.colors.lt2, width: 0 }, objectName: name("loop") });
  txt(s, "A failure in the live app becomes a new ticket in Plan", { x: 3.2, y: 5.1, w: 9.0, h: 0.42, fontSize: 14, italic: true, color: BLUE, valign: "middle" });
  legend(s, 5.9);
  txt(s, "A failed check in Test goes back to Build, same agent session, up to three attempts. Then the ticket is blocked and you are told.", { x: 0.6, y: 6.4, w: 11.5, h: 0.45, fontSize: 14, color: GRAY });
}

{
  const s = content("Overview", "Where the orchestrator sits: one run covers Design to Test");
  PHASES.forEach((p, i) => pill(s, `${i + 1}  ${p.name}`, 0.6 + i * STRIP_STEP, 1.5, STRIP_W, 0.42, p.col));
  const brk = (label, sub, from, to, col) => {
    const x = 0.6 + from * STRIP_STEP, w = (to - from) * STRIP_STEP + STRIP_W;
    card(s, x, 2.1, w, 1.05, col);
    txt(s, label, { x: x + 0.15, y: 2.18, w: w - 0.3, h: 0.4, fontSize: 15, bold: true, color: WHITE, align: "center", valign: "middle" });
    txt(s, sub, { x: x + 0.15, y: 2.58, w: w - 0.3, h: 0.5, fontSize: 12, color: WHITE, align: "center" });
  };
  brk("Intake", "script: GitHub issue → ticket file", 0, 0, GRAY);
  brk("Orchestrator", "script, no AI, every 30 minutes, one ticket per run", 1, 3, INK);
  brk("You", "merge, push, restart", 4, 4, AMBER);
  brk("Sensors", "scripts, every minute / hour", 5, 5, BLUE);

  txt(s, "WHAT ONE ORCHESTRATOR RUN DOES", { x: 0.6, y: 3.45, w: 8, h: 0.3, fontSize: 12, bold: true, color: GRAY });
  const steps = [
    ["Lock, check", "clean tree, on main, under the daily cap"],
    ["Branch", "agent/TN-6 from main"],
    ["Builder", "/pstack:poteto-mode: Design + Build"],
    ["Branch check", "commit, clean tree, gate files untouched"],
    ["Gates + browser", "gates.sh, then drive.mjs all"],
    ["Verifier", "new process, other model, cannot edit"],
    ["Fail?", "resume builder with the finding, max 3 attempts"],
    ["Pass", "commit phase files, mark review, tell Discord"],
  ];
  steps.forEach(([a, b], k) => {
    const col = k % 2, row = Math.floor(k / 2);
    const x = 0.6 + col * 6.15, y = 3.85 + row * 0.66;
    dot(s, k + 1, x, y + 0.04, k === 2 || k === 5 ? PURPLE : GREEN, 0.42, 13);
    txt(s, a, { x: x + 0.55, y, w: 1.6, h: 0.5, fontSize: 14, bold: true, valign: "middle" });
    txt(s, b, { x: x + 2.15, y, w: 3.85, h: 0.5, fontSize: 13, color: SLATE, valign: "middle" });
  });
  txt(s, "It talks to agents only by starting claude -p and reading what it prints. It never pushes, merges or deploys.", { x: 0.6, y: 6.55, w: 11.5, h: 0.35, fontSize: 14, color: GRAY, italic: true });
}

{
  const s = content("Overview", "What talks to what");
  txt(s, "BUILD LOOP  ·  every 30 minutes, one ticket", { x: 0.6, y: 1.45, w: 8, h: 0.3, fontSize: 12, bold: true, color: GRAY });
  const chain = [
    ["You", "GitHub issue\nor mission control", AMBER],
    ["Orchestrator", "script\nmakes a branch", GREEN],
    ["Builder", "claude -p\nSonnet + pstack", PURPLE],
    ["Gates", "gates.sh\nsix checks", GREEN],
    ["Browser drive", "drive.mjs\nheadless Chrome", GREEN],
    ["Verifier", "claude -p\nOpus, new process", PURPLE],
    ["You", "read verdict\nmerge, push", AMBER],
  ];
  const w = 1.45, gap = 0.325, y = 1.85, h = 1.35;
  chain.forEach(([t, d, col], i) => {
    const x = 0.6 + i * (w + gap);
    node(s, t, d, x, y, w, h, col);
    if (i < chain.length - 1) arrow(s, x + w + 0.04, y + 0.53);
  });
  txt(s, "Fail at any check → the finding goes back to the builder's same session. Three attempts, then blocked.", { x: 0.6, y: 3.35, w: 12.1, h: 0.35, fontSize: 14, color: SLATE, italic: true });

  txt(s, "WATCH LOOP  ·  the live app", { x: 0.6, y: 4.0, w: 8, h: 0.3, fontSize: 12, bold: true, color: GRAY });
  const y2 = 4.4, h2 = 1.05, w2 = 2.3;
  node(s, "Live check", "hourly, clicks through the live app", 0.6, y2, w2, h2, BLUE);
  arrow(s, 2.98, y2 + 0.38);
  node(s, "Broken twice", "writes a ticket → Plan", 3.3, y2, w2, h2, MIST, INK);
  node(s, "Uptime Kuma", "every minute, health address", 0.6, y2 + 1.25, w2, h2, BLUE);
  arrow(s, 2.98, y2 + 1.63);
  node(s, "Down", "Discord alert only, never a ticket", 3.3, y2 + 1.25, w2, h2, MIST, INK);

  card(s, 6.2, 4.4, 6.5, 2.3, MIST);
  txt(s, "Rules that hold it together", { x: 6.5, y: 4.55, w: 5.9, h: 0.35, fontSize: 16, bold: true });
  txt(s, bullets([
    "Agents never talk to each other",
    "State lives in files: tickets, phase notes, verdicts",
    "Every step is posted to your Discord channel",
    "Mission control shows it all on one page",
    "Only you push, merge or deploy",
  ]), { x: 6.5, y: 4.95, w: 5.9, h: 1.7, fontSize: 14, color: SLATE, paraSpaceAfter: 3 });
}

pres.addSection({ title: "The six phases" });

phaseSlide(0, "Plan: an idea becomes a ticket that can pass or fail", {
  what: [
    "Write the goal, a done-check that can pass or fail, and the proof you want",
    "File it from mission control, a GitHub issue labelled \"agent\", or a ticket file",
    "Intake turns issues into tickets/ready/TN-6.md every 30 minutes",
    "Idea too vague for one ticket? Run Pocock's interview first",
  ],
  who: "You (or a sensor)",
  saved: "1-plan/ticket.md",
  skills: [
    ["PSTACK", "sharpen · in-your-own-words · how · why"],
    ["PLAYBOOK", "investigation"],
    ["POCOCK, TYPED BY YOU", "grill-with-docs → to-spec → to-tickets"],
  ],
  orch: "Not running yet. It numbers the ticket when it enters the queue and takes the lowest number first.",
});

phaseSlide(1, "Design: the builder writes its plan before touching code", {
  what: [
    "Builder traces the code that the ticket touches",
    "Writes what it found, the shapes it considered and the one it chose",
    "Lists the files it expects to touch and the risks",
    "Same agent run as Build: no pause for approval, so no second run per ticket",
  ],
  who: "Builder: Sonnet + pstack",
  saved: "2-design/design.md",
  skills: [
    ["PSTACK", "architect · arena · statechart · figure-it-out"],
    ["PLAYBOOKS", "prototype · multi-phase plan"],
    ["PRINCIPLES", "foundations · design space · domain model · types · boundaries"],
  ],
  orch: "Starts the builder on branch agent/TN-6. Sends it back if the design note is missing.",
});

phaseSlide(2, "Build: code changes on a branch, with a report", {
  what: [
    "Builder changes the code and commits on agent/TN-6",
    "pstack picks the playbook: Feature, Bug fix or Refactoring",
    "pstack may start helper agents, or build rival versions on hard tickets",
    "Report says what changed, how it was proved, what could not be verified",
  ],
  who: "Builder + any helpers",
  saved: "3-build/report.md",
  skills: [
    ["PSTACK", "poteto-mode · tdd · swarm · unslop · no-comments"],
    ["PLAYBOOKS", "feature · bug fix · refactoring · TypeScript rules"],
    ["PRINCIPLES", "subtract first · laziness · reader load · root causes"],
  ],
  orch: "Branch check: a commit, a clean tree, both notes. A touched gate file blocks the ticket at once.",
});

phaseSlide(3, "Test: scripts check it, a second agent tries to break it", {
  what: [
    "Six gates: types, lint, no comments, dead code, duplication, tests",
    "Browser drive clicks through the app in headless Chrome, saves screenshots",
    "Verifier, which did not write the code, tries inputs the author skipped",
    "Ends in one line: PASS, PASS+NOTES or FAIL",
  ],
  who: "Scripts, then verifier: Opus",
  saved: "4-test/verdict.md",
  skills: [
    ["PSTACK", "interrogate · blast-radius · verify-<app>"],
    ["ONCE PER APP, THEN DAILY", "create- and maintain-verification-skill"],
    ["PRINCIPLES", "prove it works · test behaviour, not implementation"],
  ],
  orch: "Runs gates and drive itself, starts the verifier. FAIL → back to Build. PASS → commits gates.txt, browser.txt, verdict.md.",
});

phaseSlide(4, "Deploy: you read the verdict and merge", {
  what: [
    "Read 4-test/verdict.md in mission control or on the branch",
    "Merge agent/TN-6 and push",
    "GitHub Actions runs the same gates on a clean machine",
    "Restart the app. The ticket is done once its verdict is on main",
  ],
  who: "You",
  saved: "the merge commit",
  skills: [
    ["PSTACK PLAYBOOKS", "shipping · opening-a-pr · babysit"],
    ["WHEN", "only in a session where you ask for a PR or a ship"],
    ["CI", "GitHub Actions: gates only, no AI"],
  ],
  orch: "Stops before this phase. It never pushes, merges or deploys, and the agent user has no GitHub credentials.",
});

phaseSlide(5, "Maintain: sensors watch the live app", {
  what: [
    "Uptime Kuma, every minute: down means a Discord alert, never a ticket",
    "Live check, hourly: broken twice in a row files a ticket",
    "GlitchTip, hourly: each new error files a ticket",
    "Not per ticket. Findings go back to Plan, at most 2 sensor tickets a day",
  ],
  who: "Sensors",
  saved: "a new ticket in Plan",
  skills: [
    ["PSTACK", "correct · maintain-verification-skill · reflect · recall"],
    ["POCOCK, TYPED BY YOU", "triage · improve-codebase-architecture"],
    ["WHAT FOR", "repeated mistake → new check; daily feature-map audit"],
  ],
  orch: "Pings Uptime Kuma after every run. Silence from it is an alert. Sensor tickets join its queue.",
});

{
  const s = content("The six phases", "One command starts the builder. pstack picks the skills");
  table(s, ["Phase", "pstack skills and playbooks", "Pocock (typed by you)"], [
    ["1 Plan", "sharpen, in-your-own-words, how, why, investigation", "grill-with-docs, to-spec, to-tickets"],
    ["2 Design", "architect, arena, statechart, figure-it-out, prototype, multi-phase plan", ""],
    ["3 Build", "poteto-mode → feature / bug fix / refactoring, tdd, swarm, no-comments, unslop", ""],
    ["4 Test", "interrogate, blast-radius, create-verification-skill, forensics", ""],
    ["5 Deploy", "shipping, opening-a-pr, babysit", ""],
    ["6 Maintain", "correct, maintain-verification-skill, reflect, recall", "triage, improve-codebase-architecture"],
  ], { x: 0.6, y: 1.5, w: 12.1, colW: [1.5, 6.9, 3.7], rowH: 0.55 }, (i, j) => (j === 0 ? { color: PHASES[i].col } : j === 2 ? { color: SLATE } : {}));
  card(s, 0.6, 5.55, 12.1, 1.2, MIST);
  txt(s, [
    { text: "The orchestrator only types /pstack:poteto-mode. ", options: { bold: true } },
    { text: "pstack decides which skills to load. Mission control reads each run's record and shows the skills that actually loaded under each phase. Pocock is used at five points and always started by you.", options: {} },
  ], { x: 0.9, y: 5.7, w: 11.5, h: 0.95, fontSize: 14, color: INK, valign: "middle" });
}

{
  const s = content("The six phases", "A ticket's whole history travels with its code");
  card(s, 0.6, 1.6, 5.6, 3.65, INK);
  mono(s, [
    { text: "docs/work/TN-6/", options: { bold: true, color: WHITE, breakLine: true } },
    { text: "  1-plan/ticket.md", options: { color: "E3B341", breakLine: true } },
    { text: "  2-design/design.md", options: { color: "C297FF", breakLine: true } },
    { text: "  3-build/report.md", options: { color: "C297FF", breakLine: true } },
    { text: "  4-test/gates.txt", options: { color: "56D364", breakLine: true } },
    { text: "  4-test/browser.txt", options: { color: "56D364", breakLine: true } },
    { text: "  4-test/verdict.md", options: { color: "56D364" } },
  ], { x: 0.9, y: 1.9, w: 5.0, h: 3.4, fontSize: 16, paraSpaceAfter: 10 });
  txt(s, "Committed on the ticket's branch, arrives on main with the merge. Done = verdict.md is on main.", { x: 0.6, y: 5.45, w: 5.6, h: 0.8, fontSize: 14, color: SLATE });
  table(s, ["Example", "TN-6  Note count in the heading"], [
    ["Id", "Project initials + number, given by the orchestrator"],
    ["Title", "First heading of the ticket file"],
    ["Ticket file", "tickets/ready/TN-6.md"],
    ["Branch", "agent/TN-6"],
    ["Phase files", "docs/work/TN-6/"],
    ["Shown in", "Mission control, Discord, logs: id and title"],
  ], { x: 6.6, y: 1.6, w: 6.1, colW: [1.6, 4.5], rowH: 0.62 });
}

pres.addSection({ title: "Quality and safety" });
{
  const s = content("Quality and safety", "pstack advises the standards. Six gates enforce them");
  const gates = [
    ["Typecheck", "tsc, strict", "Any type error, unused local, unchecked index"],
    ["Lint + format", "Biome", "any, non-null !, tangled functions, unformatted code"],
    ["No comments", "compiler diff", "Any comment that is not a link or tool directive"],
    ["Dead code", "knip", "Unused files, exports, dependencies"],
    ["Duplication", "jscpd", "Any copied block of six lines or more"],
    ["Tests", "node --test", "A failing test"],
  ];
  const w = 3.83, h = 1.75, gx = 0.3, gy = 0.25;
  gates.forEach(([t, tool, d], i) => {
    const x = 0.6 + (i % 3) * (w + gx), y = 1.6 + Math.floor(i / 3) * (h + gy);
    card(s, x, y, w, h, MIST);
    dot(s, i + 1, x + 0.25, y + 0.25, GREEN, 0.5, 16);
    txt(s, t, { x: x + 0.95, y: y + 0.2, w: w - 1.2, h: 0.35, fontSize: 18, bold: true });
    mono(s, tool, { x: x + 0.95, y: y + 0.57, w: w - 1.2, h: 0.3, color: GRAY });
    txt(s, d, { x: x + 0.25, y: y + 1.0, w: w - 0.5, h: 0.65, fontSize: 14, color: SLATE });
  });
  txt(s, "Each gate was proven to fail on a seeded bad change. They run in Test, and again on GitHub Actions after the merge.", { x: 0.6, y: 5.85, w: 12.1, h: 0.35, fontSize: 14, color: INK });
  txt(s, "An agent that edits a gate file, .github/, .claude/, CLAUDE.md or package.json scripts gets its ticket blocked at once.", { x: 0.6, y: 6.3, w: 12.1, h: 0.35, fontSize: 14, color: GRAY });
}

{
  const s = content("Quality and safety", "Two layers keep an agent away from your machine");
  card(s, 0.6, 1.6, 5.9, 2.2, MIST);
  dot(s, 1, 0.9, 1.85, GREEN, 0.55, 18);
  txt(s, "Sandbox", { x: 1.65, y: 1.85, w: 3.0, h: 0.55, fontSize: 20, bold: true, valign: "middle" });
  txt(s, "Proven", { x: 4.6, y: 1.85, w: 1.6, h: 0.55, fontSize: 14, bold: true, color: GREEN, align: "right", valign: "middle" });
  txt(s, "Limits every command the agents run. Does not cover the gates and browser drive, which run agent-written code outside it.", { x: 0.9, y: 2.55, w: 5.3, h: 1.1, fontSize: 14, color: SLATE });
  card(s, 0.6, 4.05, 5.9, 2.2, MIST);
  dot(s, 2, 0.9, 4.3, AMBER, 0.55, 18);
  txt(s, "Separate macOS user", { x: 1.65, y: 4.3, w: 3.0, h: 0.55, fontSize: 20, bold: true, valign: "middle" });
  txt(s, "Not run yet", { x: 4.6, y: 4.3, w: 1.6, h: 0.55, fontSize: 14, bold: true, color: AMBER, align: "right", valign: "middle" });
  txt(s, "Everything runs as an account with no keys, no personal files, no admin rights, no GitHub credentials.", { x: 0.9, y: 5.0, w: 5.3, h: 1.1, fontSize: 14, color: SLATE });
  const res = ["Allowed", "Blocked", "Blocked", "Blocked", "Allowed", "Pass", "Fails"];
  table(s, ["Tried inside the sandbox", "Result"], [
    ["Write inside the repo", res[0]],
    ["Write to home folder", res[1]],
    ["Read ~/.ssh, keychain", res[2]],
    ["Reach github.com", res[3]],
    ["npm registry, localhost", res[4]],
    ["Six gates", res[5]],
    ["Start Chrome", res[6]],
  ], { x: 6.8, y: 1.6, w: 5.9, colW: [3.9, 2.0], rowH: 0.5 }, (i, j) => (j === 1 ? { bold: true, color: ["Blocked", "Fails"].includes(res[i]) ? RED : GREEN } : { bold: false }));
  txt(s, "Chrome cannot start in the sandbox, so the orchestrator runs the browser drive and hands the agents its output.", { x: 6.8, y: 5.75, w: 5.9, h: 0.7, fontSize: 14, color: GRAY });
}

{
  const s = content("Quality and safety", "Only two steps spend tokens");
  card(s, 0.6, 1.6, 3.6, 4.7, INK);
  txt(s, "$3–4", { x: 0.9, y: 1.85, w: 3.0, h: 1.2, fontSize: 60, bold: true, color: WHITE });
  txt(s, "per simple ticket, API-equivalent; a hard one up to $15. On Max it is not billed: it comes out of the weekly limit.", { x: 0.9, y: 3.15, w: 3.0, h: 1.2, fontSize: 14, color: MIST });
  txt(s, "≈ $47", { x: 0.9, y: 4.5, w: 3.0, h: 0.6, fontSize: 28, bold: true, color: WHITE });
  txt(s, "for all ~26 runs so far, one of them $15", { x: 0.9, y: 5.15, w: 3.0, h: 0.6, fontSize: 14, color: MIST });
  table(s, ["Uses Claude Max quota", "Measured"], [
    ["Builder: Design + Build", "$1–2.50; once $13.60"],
    ["Verifier: Test", "$1.20–1.70, 1–2 min"],
    ["A retry", "about $1 more"],
  ], { x: 4.5, y: 1.6, w: 4.2, colW: [2.2, 2.0], rowH: 0.55 }, (i, j) => (j === 0 ? { color: PURPLE } : {}));
  txt(s, "Brakes", { x: 4.5, y: 4.05, w: 4.2, h: 0.35, fontSize: 16, bold: true });
  txt(s, bullets(["3 tickets a day", "3 attempts a ticket", "One ticket at a time", "2 sensor tickets a day", "$25 / $8 runaway guard per run"]), { x: 4.5, y: 4.45, w: 4.2, h: 1.8, fontSize: 14, color: SLATE, paraSpaceAfter: 3 });
  card(s, 9.0, 1.6, 3.7, 4.7, MIST);
  txt(s, "Zero tokens", { x: 9.3, y: 1.8, w: 3.1, h: 0.4, fontSize: 18, bold: true, color: GREEN });
  txt(s, bullets(["Orchestrator", "Issue intake", "Six gates", "Browser drive", "GitHub Actions", "Sensors, heartbeats", "Discord posts, mission control"]), { x: 9.3, y: 2.3, w: 3.1, h: 3.8, fontSize: 15, color: INK, paraSpaceAfter: 6 });
  txt(s, "pstack runs at its defaults and may add larger models on hard tickets. The $20 API budget is used by nothing built so far.", { x: 0.6, y: 6.5, w: 11.6, h: 0.35, fontSize: 14, color: GRAY });
}

pres.addSection({ title: "Run it" });
{
  const s = content("Run it", "Run it by hand: five steps");
  const steps = [
    ["Plan: write a ticket", "mission control → New ticket   (or a GitHub issue, or tickets/ready/MA-1.md)", AMBER],
    ["Design → Test", "node orchestrator/orchestrator.mjs run --repo ~/work/my-app", GREEN],
    ["See where it stands", "node orchestrator/orchestrator.mjs status --repo ~/work/my-app", GREEN],
    ["Deploy: accept it", "git merge agent/MA-1   (then push)", AMBER],
    ["Retry a blocked one", "node orchestrator/orchestrator.mjs retry MA-1 --repo ~/work/my-app", GREEN],
  ];
  steps.forEach(([t, cmd, col], i) => {
    const y = 1.55 + i * 0.92;
    card(s, 0.6, y, 12.1, 0.78, MIST);
    dot(s, i + 1, 0.8, y + 0.14, col, 0.5, 16);
    txt(s, t, { x: 1.55, y, w: 3.0, h: 0.78, fontSize: 16, bold: true, valign: "middle" });
    mono(s, cmd, { x: 4.6, y, w: 7.9, h: 0.78, fontSize: 12, valign: "middle" });
  });
  txt(s, "Watch it all: node mission-control/server.mjs, then http://localhost:4400. Each ticket shows its six phases and the skills used in each.", { x: 0.6, y: 6.2, w: 12.1, h: 0.35, fontSize: 14, color: INK });
  txt(s, "Put ACHENTIC_SANDBOX=1 in front of the run command to confine the agents. Running it 24/7 has its own deck: Deploy on Mac mini.", { x: 0.6, y: 6.6, w: 11.4, h: 0.35, fontSize: 14, color: GRAY });
}

{
  const s = content("Run it", "Proven on a small app. Not yet running by itself", "DARK_CONTENT");
  card(s, 0.6, 1.6, 5.9, 4.1, SLATE);
  txt(s, "Proven", { x: 0.9, y: 1.8, w: 5.3, h: 0.4, fontSize: 20, bold: true, color: WHITE });
  txt(s, bullets([
    "Agent builds strict TypeScript under the gates",
    "Queue to mergeable branch with no hand steps",
    "A failure goes back and gets fixed on the second attempt",
    "Sandbox blocks escapes; the loop still works inside it",
    "Verifier found two crashes the author missed",
    "Mission control shows real ticket history by phase",
  ]), { x: 0.9, y: 2.35, w: 5.3, h: 3.2, fontSize: 16, color: MIST, paraSpaceAfter: 9 });
  card(s, 6.8, 1.6, 5.9, 4.1, SLATE);
  txt(s, "Not yet", { x: 7.1, y: 1.8, w: 5.3, h: 0.4, fontSize: 20, bold: true, color: WHITE });
  txt(s, bullets([
    "Anything scheduled: installers written, none loaded",
    "The agent user: needs sudo on the Mac mini",
    "A real app with database, login, dependencies",
    "Share of the weekly limit per ticket",
    "A real issue through intake, a real Discord channel",
    "A real verifier FAIL sent back through the loop",
  ]), { x: 7.1, y: 2.35, w: 5.3, h: 3.2, fontSize: 16, color: MIST, paraSpaceAfter: 9 });
  txt(s, "Next: one real ticket on a real home project, end to end through all six phases.", { x: 0.6, y: 6.0, w: 11.4, h: 0.4, fontSize: 18, bold: true, color: WHITE });
}

(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("written", OUT);
})().catch((e) => { console.error(e); process.exit(1); });
