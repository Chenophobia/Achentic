# Discord alerts look like a card, link to their own project, and show the right time all year

Short name: Discord cards
In one sentence: Discord alerts are now cards with the facts in columns, and their links and times are right.
Version: minor

## Goal
The Discord watcher from ACH-26 gets the look the owner picked on 2026-12-21, a detailed card, and loses three small faults that showed when it was run against the real Mac mini that day. It is a ticket of its own because it has nothing to do with any other waiting ticket, so it builds beside them.

## Done-check (must be able to pass or fail)
New tests go in `orchestrator/test/alerts.test.mjs`.

### Part 1: three faults found on 2026-12-21, running ACH-26's watcher against the real Mac mini
New tests go in `orchestrator/test/alerts.test.mjs`.
1. Every mission control link in a Blocked or Merged message uses the project's folder name under the home (the name mission control matches in `#<project>`), not its GitHub name. The GitHub name stays as the text the message shows. A test with a project folder `learn-japanese-anki` whose GitHub name is `Learn-Japanese-Anki` shows the link ends in `/#learn-japanese-anki` and the text says `Learn-Japanese-Anki`.
2. Uptime Kuma heartbeat times (`"2026-12-21 08:11:59.588"`, no zone) are read as UTC whatever the machine's time zone. A test run with `TZ=Europe/Lisbon` and a heartbeat in July shows the Down message's Discord timestamp is the UTC moment of that heartbeat.
3. An alert file whose key names a project (`<project>-<what>`) shows the project once: line 1 says what is wrong after the project name, line 2 does not repeat it as the only fact. For a key that names no project, line 2 says `Mac mini`.

### Part 2: the alerts look like a card (the owner's pick, 2026-12-21)
The owner saw three designs for the alert messages and picked a detailed card ("Number two."). When an alert is sent does not change; only how it looks. This replaces the plain four-line text of ACH-26's done-check 5. The tests in `orchestrator/test/alerts.test.mjs` that check that text change to check the card.
4. Every alert is posted as one Discord embed and no other text: `content` is empty, `embeds` holds one object, and `username`, `allowed_mentions: { parse: [] }` stay as today (`flags: 4` goes, because it would hide the embed). The embed has, in this order on screen:
   a. a colour bar: red `15026253` (#E5484D) for Blocked and Down, green `3187820` (#30A46C) for Merged and Back up;
   b. a title: the state, a colon and a short plain name, such as `Blocked: Phone layout`, `Merged: Sign-in fix`, `Down: Learn Japanese (public)`, `Back up: Learn Japanese (public)`. No icon, no ticket id, no bold;
   c. fact columns, as inline fields, in this order. Blocked: `Project`, `Ticket`, `Tries` (`3 of 3`), `Stuck since`. Merged: `Project`, `Ticket`, `Pull request` (`#33`). Down: `Project`, `Since`. Back up: `Project`, `Down for` (`14 min`), `Since` (when it went down);
   d. one plain sentence, as a full-width field whose name is a zero-width space. Blocked: why it is stuck. Merged: what changed for the user. Down: what is wrong. Back up: `Answering again.`;
   e. a link, as the last full-width field whose name is a zero-width space: Blocked `[Open ticket](<mission control>/#<folder>)`, Merged `[See the change](<pull request>)`, Down and Back up `[Status page](<status page>)`;
   f. the embed's `timestamp` set to the moment of the event, so Discord shows it in the reader's own time zone. Every time inside a field is a Discord timestamp (`<t:unix:t>`, or `<t:unix:f>` when it is not today), never a written-out time.
5. Where the words come from, with no guessing beyond this:
   a. The short plain name is the ticket's `Short name:` line when it has one, else its title cut at a word to at most 40 characters with `…`. The ticket templates get this optional line from ACH-32, which is built beside this ticket; this ticket only reads the line and does not touch the templates. For Down and Back up the name is the monitor's or alert file's subject.
   b. Merged's sentence is the ticket's `In one sentence:` line when it has one (what the owner can do now, in plain words; the templates get that line from ACH-32 too), else the first sentence of its `## Goal`, without a leading quote of who asked, at most 200 characters.
   c. Blocked's sentence is the first sentence of the block reason, at most 200 characters, with code formatting and file paths taken out.
   d. A pull request that carries several tickets is one card: the title is `Merged: <n> tickets`, `Ticket` lists the ids (`LJA-19, LJA-20, LJA-21, LJA-22`), and the sentence field holds one line per ticket, its short name, at most 10, then `and <n> more`.
   e. Step 3 holds in the card: the project shows once, in `Project`; for an alert file whose key names no project, `Project` says `Mac mini`.
6. Every field value is at most 300 characters, the whole embed is under Discord's limits (title 256, 25 fields, 6000 characters in all), and a test checks the four kinds against those limits with the longest real inputs (a 6-line block reason, a pull request with 12 tickets).

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 1 to 6, each failing without the change.
- In the report: the exact JSON body of one card of each kind (Blocked, Merged with one ticket, Merged with several, Down, Back up) as the stand-in webhook received it, one of them for a project whose folder and GitHub names differ.

## Known
- Run for real on 2026-12-21 against a stand-in webhook: the Learn-Japanese-Anki Merged message linked `…:8443/#Learn-Japanese-Anki`; mission control's project tabs match on the folder name and fall back to All when nothing matches.
- The Mac mini's clock zone is WET, which is UTC only in winter.
- An alert-file Down today reads `🔴 **Down · dryrun-test** …` then `dryrun-test · since …`: the key appears twice.
- Discord draws an embed's description above its fields, so the sentence and the link go in full-width fields after the inline ones to keep the order the owner picked. Mission control has no link to one ticket yet (the page is being rebuilt by other tickets), so `Open ticket` opens the project.
- Whether a phone's push notification shows an embed-only message's title has not been checked; leave `content` empty as asked, and say in the report that it was not checked.
- Do not edit `tickets/TEMPLATE.md` or `template/tickets/TEMPLATE.md`: ACH-32 changes them at the same time. Do not start mission control while you build this, and do not touch `mission-control/public/index.html`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-33`. Do not push.
