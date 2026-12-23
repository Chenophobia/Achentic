import assert from "node:assert/strict";
import { homedir, hostname } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { compose, findTicket } from "../lib/helper-message.mjs";
import { wake } from "../lib/helpers.mjs";
import { KEY, addApp, git, helperWorld, put } from "./helpers-harness.mjs";

const PUBLIC = "https://github.com/someone/notes";
const HOOK_TOKEN = "aBcDeF-0123456789";

function path(...parts) {
  return ["", ...parts].join("/");
}

const PRIVATE = {
  "a home folder on a Mac": path("Users", "somebody", "work", "plan.txt"),
  "a home folder on Linux": path("home", "somebody", "notes"),
  "this home folder": join(homedir(), "diary.txt"),
  "a short home path": "~/.achentic/secrets.txt",
  "a home folder in Claude's spelling": ["", "Users", "somebody", "work"].join("-"),
  "this machine": hostname(),
  "this machine's short name": hostname().split(".")[0],
  "a machine on the home network": "study-imac.local",
  "a machine's web address": "http://printer.lan:631/queue",
  "a tailnet name": ["box", "tail12ab", "ts", "net"].join("."),
  "a tailnet web address": `https://${["box", "tail12ab", "ts", "net"].join(".")}:8443/overview`,
  "a home network address": "192.168.178.21",
  "a home network address with a port": "10.0.0.7:3000",
  "another private address": "172.20.1.9",
  "a tailnet address": "100.101.102.103",
  "a tailnet address, version 6": "fd7a:115c:a1e0::ab12:4843",
  "a link address": "fe80::1c2d:3e4f",
  "a web address on the home network": "http://192.168.178.22:4400/#/notes",
  "an e-mail address": "some.body+news@mail.example.org",
  "a webhook": `https://discord.com/api/webhooks/123456/${HOOK_TOKEN}`,
  "another webhook": "https://hooks.slack.example/services/T0/B0",
  "the key": KEY,
  "a value from the settings": "open sesame, please",
  "an unquoted setting": "word#with-a-hash",
  "a service from a project's settings": "https://status.shop.example",
  "that service without its scheme": "status.shop.example",
  "a token from a project's settings": "tok_77",
  "a router's name": "fritz.box",
  "another router's name": "speedport.ip",
  "that machine's bare name": "Study-iMac",
  "a name listed as private": "kitchenmac",
  "a short name listed as private": "nas",
  "a short secret setting": "a1b2",
  "a secret setting of digits": "4711",
  "a home folder, percent-encoded": ["", "Users", "somebody", "work"].join("%2F"),
  "an e-mail address, percent-encoded": "some.body%40mail.example.org",
  "a home network address in a percent-encoded link": "http%3A%2F%2F192.168.178.22%3A4400",
};

function blockedWorld(finding, extra = {}) {
  const world = helperWorld();
  put(join(world.home, "env"), `# settings\nACHENTIC_MC_TOKEN="open sesame, please"\nexport OTHER=word#with-a-hash # why\nACHENTIC_PARALLEL=2\nACHENTIC_PRIVATE_NAMES="kitchenmac, nas"\nACHENTIC_SHORT_TOKEN=a1b2\nACHENTIC_PASSWORD=4711\n`);
  const app = addApp(world, "notes", {
    origin: `${PUBLIC}.git`,
    files: { "tickets/ready/N-1.md": "# Bigger buttons\n\nThumbs are wide.\n", "tickets/ready/N-2.md": "# Later\n\nDepends on: N-1\n" },
    state: { "N-1": { status: "blocked", reason: finding } },
    settings: { "monitoring.json": { uptime: { url: "https://status.shop.example", statusPage: "notes" }, errors: { token: "tok_77" } } },
    log: "2026-12-22T10:00:00.000Z N-1 Bigger buttons: started\n2026-12-22T10:30:00.000Z N-1 Bigger buttons: blocked: the gates are red\n",
    ...extra,
  });
  put(join(world.root, "bin/repos.json"), JSON.stringify({ notes: { visibility: "PUBLIC", url: PUBLIC }, hidden: { visibility: "PRIVATE", url: "https://github.com/someone/hidden" } }));
  return { world, app };
}

test("nothing private in a ticket's finding gets into what is sent", async () => {
  const lines = Object.entries(PRIVATE).map(([kind, value], index) => `${index}. ${kind}: ${value} and (${value}), "${value}".`);
  const { world, app } = blockedWorld([...lines, `See ${PUBLIC}/issues/4 and react@18.2.0`].join("\n"));
  put(join(app.dir, "state.json"), JSON.stringify({ tickets: { "N-1": { status: "blocked", reason: `${[...lines, `See ${PUBLIC}/issues/4 and react@18.2.0`].join("\n")}\nfailed in ${app.repo}/src/button.mjs:12` } }, days: {} }));
  await wake(world.config, [{ woke: "blocked", app: "notes", id: "N-1" }]);
  const sent = JSON.stringify(world.calls("create")[0].input).replaceAll('\\"', '"');
  for (const [kind, value] of Object.entries(PRIVATE)) {
    assert.ok(sent.includes(`${kind}: [removed]`), `${kind} is replaced`);
    assert.ok(!sent.includes(value), `${kind} is not sent`);
  }
  for (const part of ["somebody", "tail12ab", HOOK_TOKEN, "sesame", "with-a-hash"]) assert.ok(!sent.includes(part), part);
  assert.ok(sent.includes(`See ${PUBLIC}/issues/4 and react@18.2.0`), "a public repository's address stays");
  assert.ok(sent.includes("failed in src/button.mjs:12"), "a path inside a project's checkout stays readable");
  assert.ok(sent.includes("2. this home folder"), "a short setting that is no secret does not blank every 2");
});

test("what one rule takes out never hides the rest from another", async () => {
  const discord = (id, token) => ["https://discord.com", "api", "webhooks", id, token].join("/");
  const slack = (token) => ["https://hooks.slack.com", "services", token].join("/");
  const mail = (user, host) => [user, host].join("@");
  const spaced = join(homedir(), "My Clients", "acme-rollout");
  const password = `open sesame ${mail("kim", "mail.example.org")} PLEASEtail`;
  const finding = [
    `1 ${discord("5", "ZZZZtoken")}`,
    `2 ${discord("5", "BAREtoken").slice("https://".length)}`,
    `3 ${slack("SLACKtoken")}`,
    `4 ${slack("NOSCHEMEtoken").slice("https://".length)}`,
    `5 ${mail("kim", "shop.example")}`,
    `6 ${password}`,
    `7 ${spaced}/notes.txt`,
    `8 //${["study-nas", "lan"].join(".")}${["", "home", "somebody", "diary"].join("/")}`,
    `9 ${path("Users", "kim", "My Documents", "Tax2025", "x.pdf")} and GET /api/users/42`,
    `10 ${path("Users", "kim m\u00fcller", "Documents", "x.pdf")}`,
    `11 ${path("Users", "kim", "Kim\x27s  R&D + more", "x.pdf")}`,
    "12 project 4507 on nas.internal",
  ].join("\n");
  const { world } = blockedWorld(finding, { settings: { "live.json": { url: "https://shop.example" }, "preview.json": { project: 4507 } } });
  put(join(world.home, "env"), `ACHENTIC_DISCORD_WEBHOOK_URL=${discord("1", "OWNtoken")}\nACHENTIC_SLACK_URL=${slack("OWNslack")}\nACHENTIC_PASSWORD="${password}"\nACHENTIC_WORK_DIR="${spaced}"\n`);
  const message = await compose(world.config, { asker: "The owner asks you.", question: "Why?", about: findTicket(world.home, "notes:N-1") });
  const latest = message.split("### Its latest finding")[1].split("### Its history")[0];
  assert.deepEqual(latest.match(/^\d+ .*$/gm), ["1 [removed]", "2 [removed]", "3 [removed]", "4 [removed]", "5 [removed]", "6 [removed]", "7 [removed]", "8 //[removed][removed]", "9 [removed] and GET /api/users/42", "10 [removed]", "11 [removed]", "12 project [removed] on [removed]"]);
});

test("an address, a home path and a name stay out however a program prints them", async () => {
  const lines = [
    ["192.168.1.20", "tcp4 0 0 192.168.1.20.52344 ESTABLISHED"],
    ["192.168.1.20", "www.192.168.1.20.sslip.io"],
    ["kim", `a ${["Users", "kim", "work", "x.js"].join("/")}`],
    ["kim", `adding: ${["home", "kim", "shop", "x.js"].join("/")}`],
    ["kim", `cc -I${path("home", "kim", "include")}`],
    ["kim", `SyntaxError\\n${path("home", "kim", "x.js")}:3`],
    ["kim", path("mnt", "home", "kim", "shop")],
    ["fd7a", "remote:fd7a:115c:a1e0::1234 refused"],
    ["fd7a", "failed\\nfd7a:115c:a1e0::1234"],
    ["studio", "[32mstudio[0m up"],
    ["studio", "failed\\nstudio refused"],
    ["acme", "[31macme"],
    ["big disk", "open \x27/Volumes/Big Disk/achentic/seen.json\x27"],
    ["kimcorp", "connect to host gitlab.kimcorp.example port 22"],
    ["kimorg", "\x27kimorg/ledger-private\x27 not found"],
    ["ledger-private", "\x27kimorg/ledger-private\x27 not found"],
    ["gonetoken99", "token GONEtoken99 of a project whose checkout is gone"],
    ["kim", "tar: Users/kim: Cannot stat"],
    ["zoë", "read Users/zoë/work/x.txt"],
    ["s3cretpw99", "password S3cretPw99 refused"],
    ["zq8wlm4nvb7t", "bad key Zq8wLm4nVb7t"],
    ["tok2bbbb", "token tok2bbbb expired"],
    ["kimuser", "proxy login kimuser failed"],
    ["tr0b&d0r/3x", "wrong password Tr0b&d0r/3x"],
    ["tail1a2b3", "no such tailnet tail1a2b3"],
    ["kim", `cd ~kim/work/shop`],
    ["192.168.1.20", "next=http%253A%252F%252F192.168.1.20%253A4400"],
  ];
  const { world } = blockedWorld(lines.map(([, line], index) => `${index} ${line}`).join("\n"), {
    settings: {
      "live.json": { url: `https://notes.${"tail1a2b3"}.ts.net`, commit: ["git", "ls-remote", `git@${"gitlab.kimcorp.example"}:kimorg/ledger-private.git`] },
      "monitoring.json": { errors: { org: "acme" } },
    },
  });
  put(join(world.home, "gone/live.json"), JSON.stringify({ url: "https://gone.shop.example/hit/GONEtoken99" }));
  put(join(world.home, "env"), `ACHENTIC_MC_PUBLIC_URL=https://studio.${"tail1a2b3"}.ts.net:8443\nACHENTIC_NOTIFY_SEEN=/Volumes/Big\\ Disk/achentic/seen.json
ACHENTIC_FIRST="a" ACHENTIC_SECOND="S3cretPw99"
ACHENTIC_STORE="AccountKey=Zq8wLm4nVb7t;BlobEndpoint=https://acc.shop.example/x"
ACHENTIC_TWO="https://one.shop.example|https://tok2bbbb@two.shop.example/p"
ACHENTIC_PROXY="--proxy=kimuser:pw@proxy.shop.example"
ACHENTIC_FLAG="--password=Tr0b&d0r/3x"
`);
  const message = await compose(world.config, { asker: "The owner asks you.", question: "Why?", about: findTicket(world.home, "notes:N-1") });
  const sent = message.split("### Its latest finding")[1].split("### Its history")[0].split("\n").filter((line) => /^\d+ /.test(line));
  assert.equal(sent.length, lines.length);
  assert.ok(message.includes("### The ticket this is about: N-1 in notes"), "a project that is also a machine's name keeps it");
  assert.deepEqual(sent.filter((line, index) => line.toLowerCase().includes(lines[index][0])), []);
});

const WRITTEN = {
  "as it is": (value) => value,
  "after an underscore": (value) => `node_2026-12-23-101010_${value}.crash`,
  "between dashes": (value) => `backup-${value}-old.tar`,
  "inside a word": (value) => `x${value}2`,
  "percent-encoded": (value) => encodeURIComponent(value),
  "with JSON slashes": (value) => value.replaceAll("/", "\\/"),
  "in capitals": (value) => value.toUpperCase(),
};

const SAMPLES = {
  env: {
    ACHENTIC_DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/777/OWNhookTOKEN?wait=true",
    ACHENTIC_HEARTBEAT_URL: "http://127.0.0.1:3001/api/push/Kq7PUSHtoken9x?status=up&msg=OK",
    ACHENTIC_SENSOR_HEARTBEAT_URL: "http://127.0.0.1:3001/api/push/Zz3SENSORtok8?status=up",
    SENTRY_DSN: "https://0f1e2dSENTRYkey@errors.shop.example/1",
    DATABASE_URL: "postgres://appuser-ro:DBpass%40word9@db.shop.example:5432/shopdata",
    ACHENTIC_FEED: "https://feeds.shop.example/v1/items?token=QUERYtok55&page=2",
    ACHENTIC_ISSUE_AUTHORS: "kimberley,bobthebuilder",
    ACHENTIC_PLAIN: "BAREvalue-9f8e7d",
    ACHENTIC_PING_COMMAND: "curl -fsS --url=https://ping.shop.example/ping/CMDtoken77 --retry 3",
    ACHENTIC_NO_SCHEME: "push.shop.example/api/push/NOschemeTOK1",
    ACHENTIC_MC_RUN_COMMAND: "ssh build.shop.example './go --token Rt5yUi8oPq2w'",
    ACHENTIC_CURL: "curl -H 'Authorization: Bearer Be4rErT0k3nXyz' --password correcthorsebattery",
    ACHENTIC_GITHUB_REPO: "orlaq-team/ledger-private",
  },
  "monitoring.json": {
    uptime: { url: "https://status.shop.example", statusPage: "acme-status" },
    errors: { org: "acme-org", project: "notes" },
    notify: { target: "ntfy://phone.shop.example/TOPICname42" },
  },
};

function stringsOf(value) {
  return typeof value === "string" ? [value] : Object.values(value).flatMap(stringsOf);
}

const SETTINGS = stringsOf(SAMPLES).filter((value) => value !== "notes");

function addressIn(text) {
  const found = text.match(/[a-z][a-z0-9+.-]*:\/\/[^\s"\x27]+|^[\w-]+(?:\.[\w-]+)+(?::\d+)?\/\S*/i)?.[0];
  return found && new URL(found.includes("://") ? found : `https://${found}`);
}

function wordPieces(word) {
  const url = addressIn(word);
  if (!url) return word.split(/[=:,\/&?]+/);
  const parts = [url.username, url.password, url.host, url.hostname, url.pathname, ...url.pathname.split("/"), ...url.searchParams.values()];
  return [word, ...parts.flatMap((part) => [part, decodeURIComponent(part)])];
}

function piecesOf(value) {
  const entries = value.split(value.includes("://") ? /,(?=[a-z]+:\/\/)/ : ",");
  const words = value.split(/[\s"\x27]+/).flatMap(wordPieces);
  return [...entries, ...words].filter((piece) => piece.length >= 6 && !/^\d+$/.test(piece));
}

function shapesOf(value) {
  const address = addressIn(value);
  const moved = address && new URL(address);
  if (moved) moved.host = "elsewhere.example:8080";
  return [value, ...(address ? [address.pathname + address.search, moved.href] : []), ...piecesOf(value)];
}

const ODD_LINES = [
  "ACHENTIC_TWICE=OLDtoken112233",
  "ACHENTIC_TWICE=NEWtoken445566",
  "ACHENTIC_ESCAPED=\"Zk7\\\"pQ2w9xLm\"",
  "ACHENTIC_ONE_LINE=SECtoken112233; export ACHENTIC_ONE_LINE",
  "ACHENTIC_QUERY_COMMA=\"https://api.shop.example/v1,2/PATHtoken77?fields=id,name&token=COMMAtok55x\"",
  "DB_COMMA_URL=\"postgres://app:Zk7pQ2w,9xLm@db.shop.example/data\"",
  "DB_QUOTE_URL=\"postgres://app:Qu0te\x27Pass77@db.shop.example/data\"",
  "DB_UMLAUT_URL=postgres://app:M%C3%BCnchen2025@db.shop.example/data",
  "ACHENTIC_UMLAUT=Schl\u00fcssel99x",
  "ACHENTIC_BACKUP=kim@backup.kimhost.example:/srv/vaultdir/notes",
  "ACHENTIC_MAIL_SERVER=smtp.kimhost.example:587",
  "ACHENTIC_BOT=https://api.shop.example/bot7123456789:AAExyzTOKENabc/sendMessage",
  "ACHENTIC_FRAGMENT=https://app.shop.example/cb#access_token=FRAGtoken77",
  "ACHENTIC_SEMICOLON=https://a.shop.example/x;sid=SIDsecret99",
];

const ODD = [
  "OLDtoken112233", "NEWtoken445566", "Zk7\"pQ2w9xLm", "SECtoken112233", "PATHtoken77", "COMMAtok55x", "Zk7pQ2w,9xLm", "Qu0te\x27Pass77",
  "M\u00fcnchen2025", "Schl\u00fcssel99x", "backup.kimhost.example", "smtp.kimhost.example", "AAExyzTOKENabc", "FRAGtoken77", "SIDsecret99",
];

function readable(line) {
  const plain = line.replaceAll("\\/", "/");
  return `${plain} ${plain.replace(/(?:%[0-9a-f]{2})+/gi, (run) => Buffer.from(run.replaceAll("%", ""), "hex").toString())}`.toLowerCase();
}

const REPORTED = [
  "go: bad token Rt5yUi8oPq2w",
  "401 for Bearer Be4rErT0k3nXyz",
  "ledger-private",
  "GET /api/push/Kq7PUSHtoken9x?status=up 404",
  "http://localhost:3001/api/push/Kq7PUSHtoken9x?status=up",
  "push token Kq7PUSHtoken9x not found",
  "GET /api/push/Zz3SENSORtok8 404",
  "0f1e2dSENTRYkey",
  "DBpass%40word9",
  "QUERYtok55",
  "kimberley",
];

test("a private thing stays out however a log writes it", async () => {
  const machine = hostname().split(".")[0];
  const things = [
    ...[...new Set([...SETTINGS.flatMap(shapesOf), ...REPORTED])].map((value) => [value, value, []]),
    ...ODD.map((value) => [value, value, [value]]),
    ["someone\x27s webhook without a host", "/api/webhooks/5/OTHERTOKEN", ["OTHERTOKEN"]],
    ["a webhook of a numbered interface", "discord.com/api/v10/webhooks/5/OTHERTOKEN", ["OTHERTOKEN"]],
    ["this machine", machine, [machine]],
    ["a listed machine", "kitchenmac", ["kitchenmac"]],
    ["this home folder", join(homedir(), "work"), [homedir().split("/").at(-1)]],
    ["a home folder with a space", join(homedir(), "My Documents", "Tax2025", "x.pdf"), ["Tax2025"]],
  ];
  const rows = things.flatMap(([kind, value, secrets]) => Object.entries(WRITTEN).map(([way, write]) => ({ name: `${kind}, ${way}`, secrets, text: write(value) })));
  const { world } = blockedWorld(rows.map((row, index) => `${index} ${row.text}`).join("\n"), { settings: { "monitoring.json": SAMPLES["monitoring.json"] } });
  put(join(world.home, "env"), `${Object.entries(SAMPLES.env).map(([name, value]) => `${name}="${value}"`).join("\n")}\n${ODD_LINES.join("\n")}\nACHENTIC_PRIVATE_NAMES="kitchenmac, atticbox"\n`);
  const message = await compose(world.config, { asker: "The owner asks you.", question: "Why?", about: findTicket(world.home, "notes:N-1") });
  const latest = message.split("### Its latest finding")[1].split("### Its history")[0];
  const sent = new Map(latest.match(/^\d+ .*$/gm).map((line) => [Number(line.split(" ")[0]), readable(line)]));
  const always = [...new Set(SETTINGS.flatMap(piecesOf))];
  const leaks = rows.flatMap((row, index) => [...always, ...row.secrets].filter((secret) => sent.get(index).includes(secret.toLowerCase())).map((secret) => `${row.name}: ${secret}`));
  assert.equal(sent.size, rows.length, "every row reached the message");
  assert.deepEqual(leaks, []);
  assert.ok(message.includes("notes N-2: Later"), "a project named in its own settings keeps its name");
  assert.ok(message.includes("Status queued"), "the name of an address's query value is not taken for a secret");
});

test("a very long word is scrubbed in a moment", async () => {
  for (const word of ["ab-", "a.b"]) {
    const { world } = blockedWorld(word.repeat(60_000));
    const started = Date.now();
    await compose(world.config, { asker: "The owner asks you.", question: "Why?", about: findTicket(world.home, "notes:N-1") });
    assert.ok(Date.now() - started < 5000, `${word}: ${Date.now() - started} ms`);
  }
});

test("a machine's bare name is removed on both sides of a public address, and ordinary words and counts stay", async () => {
  const ordinary = "chrome.storage.local and config.local were read, chrome and config stay, after 100 tries";
  const { world } = blockedWorld(`ssh Kitchen-iMac failed. See ${PUBLIC}/issues/4 first. kitchen-imac.local slept.\n${ordinary}`);
  put(join(world.home, "env"), "ACHENTIC_MAX_TOKENS=100\n");
  const message = await compose(world.config, { asker: "The owner asks you.", question: "Why?", about: findTicket(world.home, "notes:N-1") });
  assert.ok(!/kitchen-imac/i.test(message), "the bare name is not sent");
  assert.ok(message.includes("chrome and config stay, after 100 tries"), "words that only look like a machine stay");
});

test("the message holds the shared text, who asks, and the facts in order", async () => {
  const { world } = blockedWorld("the button is missing");
  const hidden = addApp(world, "hidden", {
    origin: "https://github.com/someone/hidden.git",
    files: { "tickets/ready/H-1.md": "# Secret garden\n\nIn one sentence: You can water the garden.\n", "docs/work/H-1/4-test/verdict.md": "VERDICT: PASS\n" },
  });
  git(hidden.repo, "commit", "-q", "--allow-empty", "-m", "later");
  put(join(world.home, "notes/runs.jsonl"), `${JSON.stringify({ ticket: "N-1", role: "builder", attempt: 3, costUsd: 4.5 })}\n`);
  const message = await compose(world.config, { asker: "The owner asks you.", question: "Why is it stuck?", about: findTicket(world.home, "notes:N-1") });
  const parts = [
    "You are a helper of Achentic",
    "## Who is asking",
    "The owner asks you.",
    "Why is it stuck?",
    "## What is known",
    "Thumbs are wide.",
    "the button is missing",
    "2026-12-22T10:30:00.000Z N-1 Bigger buttons: blocked: the gates are red",
    "### The ten finished last",
    "hidden H-1: You can water the garden.",
    `- notes: ${PUBLIC}`,
    "- notes N-2: Later. Status queued, tries 0, cost $0.00, waits for N-1",
    "- notes N-1: Bigger buttons. Status blocked, tries 3, cost $4.50",
    "- hidden H-1: Secret garden. Status merged",
  ];
  assert.deepEqual(parts.filter((part) => !message.includes(part)), []);
  const places = parts.map((part) => message.lastIndexOf(part));
  assert.deepEqual(places, places.toSorted((a, b) => a - b));
  assert.ok(!message.includes("someone/hidden"), "a private repository is not named by its address");
});

test("an app keeps its name and the words of it, in whatever form a setting has them, and its secrets still go", async () => {
  const { world } = blockedWorld("the button is missing");
  addApp(world, "learn-japanese-anki", {
    origin: "https://github.com/someone/Learn-Japanese-Anki.git",
    files: { "tickets/ready/LJA-1.md": "# Talk with a Japanese partner\n\nLearn Japanese by talking. Anki and Japanese-Anki decks work.\n" },
    state: { "LJA-1": { status: "blocked", reason: `token TALKtoken77 refused in ${path("Users", "kim", "work", "Learn-Japanese-Anki")}` } },
    settings: {
      "live.json": { name: "Learn Japanese", commit: ["git", "-C", path("Users", "kim", "work", "Learn-Japanese-Anki"), "rev-parse", "HEAD"], url: "https://learn.shop.example/live/TALKtoken77" },
      "monitoring.json": { uptime: { url: "https://status.shop.example", statusPage: "japanese" }, errors: { org: "learn_japanese", project: "anki" } },
    },
  });
  const message = await compose(world.config, { asker: "The owner asks you.", question: "What can Learn Japanese do with Japanese and Anki?", about: findTicket(world.home, "learn-japanese-anki:LJA-1") });
  const parts = [
    "What can Learn Japanese do with Japanese and Anki?",
    "# Talk with a Japanese partner",
    "Learn Japanese by talking. Anki and Japanese-Anki decks work.",
    "- Learn-Japanese-Anki LJA-1: Talk with a Japanese partner. Status blocked",
  ];
  assert.deepEqual(parts.filter((part) => !message.includes(part)), []);
  assert.ok(!message.includes("TALKtoken77") && !message.includes(path("Users", "kim")), "the token and the home path are still removed");
});

test("a merged ticket whose file has left the branch is still given in full", async () => {
  const { world, app } = blockedWorld("the button is missing");
  put(join(app.repo, "tickets/ready/N-9.md"), "# Dark mode\n\nThe night is dark.\n");
  git(app.repo, "add", "-A");
  git(app.repo, "commit", "-q", "-m", "N-9 filed");
  git(app.repo, "rm", "-q", "tickets/ready/N-9.md");
  put(join(app.repo, "docs/ADR.md"), "# Decision log\n\n## N-9: Dark mode\n\nMerged: 2026-12-22\n\nThe app is dark at night.\n");
  git(app.repo, "add", "-A");
  git(app.repo, "commit", "-q", "-m", "N-9: Dark mode (#9)");
  const message = await compose(world.config, { asker: "The owner asks you.", question: "What is N-9?", about: findTicket(world.home, "notes:N-9") });
  const parts = ["The night is dark.", "notes N-9: The app is dark at night.", "- notes N-9: Dark mode. Status merged"];
  assert.deepEqual(parts.filter((part) => !message.includes(part)), []);
});

test("a message that would be too long is cut at 60,000 characters and says how much is missing", async () => {
  const { world } = blockedWorld("long story. ".repeat(8000));
  const message = await compose(world.config, { asker: "The owner asks you.", question: "Why?", about: findTicket(world.home, "notes:N-1") });
  assert.ok(message.length <= 60_000 && message.length > 59_000);
  const missing = Number(message.match(/the last (\d+) characters of what is known were left out here\.\)$/)[1]);
  assert.ok(missing > 36_000 && missing < 40_000, String(missing));
});
