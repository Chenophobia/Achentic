# Fewer, bigger tickets: one ticket per goal, a follow-up joins a waiting ticket instead of getting a new number (with the two Discord alert fixes that were waiting)

Short name: Bigger tickets
In one sentence: Tickets are now grouped by goal, a follow-up can join a waiting ticket, and Discord alerts are cards.
Version: minor

## Goal
Yao on 2026-12-21: 32 Achentic tickets and 26 for the Japanese app in three days are too many, and many of them belong together. From now on one ticket holds one whole goal, connected work goes into one ticket, and a follow-up fix or a missing test joins a ticket that is still open instead of getting a new number. This ticket writes that rule where tickets get written, gives the inbox a way to add to a waiting ticket, and, as the rule itself asks, carries the small Discord alert fixes that were waiting as a ticket of their own.

## Done-check (must be able to pass or fail)

### Part 1: the rule, written where tickets get written
1. A section "How big a ticket is" stands in `tickets/TEMPLATE.md`, `template/tickets/TEMPLATE.md`, `template/CLAUDE.md`, `intake/README.md` and the part of `orchestrator/README.md` that explains the inbox. It says these six things, in plain words, the same in every place (the two templates hold it as text above the first heading that a ticket writer deletes; the others may point to one full copy in `orchestrator/README.md` after stating points a and c themselves):
   a. One ticket is one goal: something the owner would name as one thing, with everything it needs (the behaviour, the look, the tests, the docs). A goal is not cut into tickets by file, by layer or by step.
   b. Connected work is one ticket. Work on the same screen or the same part of the machinery for the same reason, or work that makes no sense without the other, is one ticket. A `Depends on:` between two tickets nobody has started is a sign they are one ticket.
   c. A follow-up joins the open ticket. A fix, a missing test or a small addition for a ticket that is not merged goes into that ticket: added to it while it waits (step 3), sent back with a note once it has started. It gets a ticket of its own only when the first one is merged.
   d. Small fixes share a ticket. Small unconnected fixes that wait at the same time go into one ticket named for what they are.
   e. Split only for a reason you can name, and name it in the ticket: it could not be built and checked in one go, or one half must be live before the other can be judged.
   f. Before filing, read what is waiting (`orchestrator.mjs status`) and add to a waiting ticket when the work belongs there.
2. Both ticket templates gain the optional line `Add to: <id of a waiting ticket this belongs to>` next to `Depends on:`, with one sentence on what it does. The template's own gates still pass (its docs check is `template/scripts/check-docs.mjs`; this repository has none at its root).

### Part 2: the inbox can add to a waiting ticket
New tests go in the orchestrator's pipeline tests.
3. An inbox file that holds a line `Add to: ACH-7` (read like `Depends on:`), where ACH-7 is in `tickets/ready`, has no entry in the run record and is not judged: when the inbox is taken in, no new ticket is made. The file's text, without its title line and without the `Add to:` line, is added to `tickets/ready/ACH-7.md` as a section `## Added <date>: <the file's title>` that stands before the ticket's `## Constraints`, with the file's own headings one level lower. The change is committed as `ACH-7: added: <the file's title>`, the log says `added to ACH-7`, the inbox file is gone, and the next new ticket gets the number it would have got without this file.
4. The same file when ACH-7 has started, is merged, is rejected or does not exist: it becomes a new ticket as today, its text keeps the line as `Follows: ACH-7`, and the log says in one line why it could not join (started, merged, rejected, or not a ticket here).
5. Before it is taken in, such a file takes no number: `status` shows it as `ACH-7: addition: <title>`, the ideas after it show the numbers they will really get, and mission control's data does not list it as a new ticket but gives ACH-7 a field `additions` holding the titles. A test covers `status` and the data.

### Part 3: the Discord alert fixes that were waiting (found on 2026-12-21, running ACH-26's watcher against the real Mac mini)
New tests go in `orchestrator/test/alerts.test.mjs`.
6. Every mission control link in a Blocked or Merged message uses the project's folder name under the home (the name mission control matches in `#<project>`), not its GitHub name. The GitHub name stays as the text the message shows. A test with a project folder `learn-japanese-anki` whose GitHub name is `Learn-Japanese-Anki` shows the link ends in `/#learn-japanese-anki` and the text says `Learn-Japanese-Anki`.
7. Uptime Kuma heartbeat times (`"2026-12-21 08:11:59.588"`, no zone) are read as UTC whatever the machine's time zone. A test run with `TZ=Europe/Lisbon` and a heartbeat in July shows the Down message's Discord timestamp is the UTC moment of that heartbeat.
8. An alert file whose key names a project (`<project>-<what>`) shows the project once: line 1 says what is wrong after the project name, line 2 does not repeat it as the only fact. For a key that names no project, line 2 says `Mac mini`.

### Part 4: Discord alerts look like a card (Yao's pick, 2026-12-21)
Yao saw three designs for the alert messages and picked a detailed card ("Number two."). When an alert is sent does not change; only how it looks. This replaces the plain four-line text of ACH-26's done-check 5. The tests in `orchestrator/test/alerts.test.mjs` that check that text change to check the card.
9. Every alert is posted as one Discord embed and no other text: `content` is empty, `embeds` holds one object, and `username`, `allowed_mentions: { parse: [] }` stay as today (`flags: 4` goes, because it would hide the embed). The embed has, in this order on screen:
   a. a colour bar: red `15026253` (#E5484D) for Blocked and Down, green `3187820` (#30A46C) for Merged and Back up;
   b. a title: the state, a colon and a short plain name, such as `Blocked: Phone layout`, `Merged: Sign-in fix`, `Down: Learn Japanese (public)`, `Back up: Learn Japanese (public)`. No icon, no ticket id, no bold;
   c. fact columns, as inline fields, in this order. Blocked: `Project`, `Ticket`, `Tries` (`3 of 3`), `Stuck since`. Merged: `Project`, `Ticket`, `Pull request` (`#33`). Down: `Project`, `Since`. Back up: `Project`, `Down for` (`14 min`), `Since` (when it went down);
   d. one plain sentence, as a full-width field whose name is a zero-width space. Blocked: why it is stuck. Merged: what changed for the user. Down: what is wrong. Back up: `Answering again.`;
   e. a link, as the last full-width field whose name is a zero-width space: Blocked `[Open ticket](<mission control>/#<folder>)`, Merged `[See the change](<pull request>)`, Down and Back up `[Status page](<status page>)`;
   f. the embed's `timestamp` set to the moment of the event, so Discord shows it in the reader's own time zone. Every time inside a field is a Discord timestamp (`<t:unix:t>`, or `<t:unix:f>` when it is not today), never a written-out time.
10. Where the words come from, with no guessing beyond this:
   a. The short plain name is the ticket's `Short name:` line when it has one, else its title cut at a word to at most 40 characters with `…`. Both ticket templates gain the optional line `Short name: <two to four words, as the owner would say it>` next to `Depends on:` and `Add to:`, with one sentence on what it is for. For Down and Back up the name is the monitor's or alert file's subject.
   b. Merged's sentence is the ticket's `In one sentence:` line when it has one (both templates gain it too: what the owner can do now, in plain words), else the first sentence of its `## Goal`, without a leading quote of who asked, at most 200 characters.
   c. Blocked's sentence is the first sentence of the block reason, at most 200 characters, with code formatting and file paths taken out.
   d. A pull request that carries several tickets is one card: the title is `Merged: <n> tickets`, `Ticket` lists the ids (`LJA-19, LJA-20, LJA-21, LJA-22`), and the sentence field holds one line per ticket, its short name, at most 10, then `and <n> more`.
   e. Step 8 holds in the card: the project shows once, in `Project`; for an alert file whose key names no project, `Project` says `Mac mini`.
11. Every field value is at most 300 characters, the whole embed is under Discord's limits (title 256, 25 fields, 6000 characters in all), and a test checks the four kinds against those limits with the longest real inputs (a 6-line block reason, a pull request with 12 tickets).

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 3 to 8, each failing without the change.
- In the report: the output of `status` for a made-up project with one joining file and one new idea in its inbox, the ticket file after the joining file was taken in, and the text of one Merged message for a project whose folder and GitHub names differ, as the stand-in webhook received it.
- The tests for steps 9 to 11, each failing without the change.
- In the report: the exact JSON body of one card of each kind (Blocked, Merged with one ticket, Merged with several, Down, Back up) as the stand-in webhook received it.

## Known
- `CLAUDE.md` in this repository is protected from tickets. The same rule goes into it by a separate pull request; do not try.
- A ticket that has started takes additions through the routes that exist: `retry <id> --keep --note`, or Send back with a note in mission control. This ticket adds no new route for that.
- Do not start mission control while you build this, and do not touch `mission-control/public/index.html`: two other tickets are rebuilding that page. Showing `additions` on the page is not part of this ticket.
- Run for real on 2026-12-21 against a stand-in webhook: the Learn-Japanese-Anki Merged message linked `…:8443/#Learn-Japanese-Anki`; mission control's project tabs match on the folder name and fall back to All when nothing matches.
- The Mac mini's clock zone is WET, which is UTC only in winter.
- An alert-file Down today reads `🔴 **Down · dryrun-test** …` then `dryrun-test · since …`: the key appears twice.
- Why three parts in one ticket: Yao asked for the ticket work to be one ticket and for small waiting fixes to share a ticket. Part 4 joined on 2026-12-21 under the same rule (it changes the same watcher as Part 3).
- Part 4: Discord draws an embed's description above its fields, so the sentence and the link go in full-width fields after the inline ones to keep the order Yao picked. Mission control has no link to one ticket yet (the page is being rebuilt by other tickets), so `Open ticket` opens the project.
- Part 4: whether a phone's push notification shows an embed-only message's title has not been checked; leave `content` empty as asked, and say in the report that it was not checked.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-32`. Do not push.
