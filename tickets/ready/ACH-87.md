# Every change is checked for security before it goes in

## Goal
No ticket can merge a key, code that is known to be unsafe, or a new package with a known hole.

## Done-check (must be able to pass or fail)
1. After the checks of the project, Achentic runs three checks of its own on every ticket of every project: keys, unsafe code and packages. Nothing in the project has to be set up for them.
2. One planted mistake of each kind sends the ticket back to its builder with the file, the line and the rule. It counts as one of the three tries.
3. The search for keys is our own code. It knows the forms of the keys these projects use and of the best known services, and finds a long random text beside a word such as password, secret or token. Each form has an example that must be found, and there is a list of harmless texts that must not be: a commit id, a checksum in a lock file, a name that only contains the word token.
4. A key is stopped before anything is pushed. Its value stands in no log, report or alert, only its kind and place. The tool never tries whether a key works: a test shows that it makes no network call.
5. Unsafe code is found by the linter's own security rules where a project has the linter, and by a small set of rules in this repository for the rest, each with one example that must be found and one that must not. At least: a command or a database question built from input, input shown as program code, a path built from input, a redirect to an address from input, a weak random number for something secret. What must be found, here and in line 3, is fixed: the forms that judges had named until 1 January 2027, 13:00 UTC. Each of them is found and has an example in the tests, or it stands in the private file with a reason. A form that somebody finds later is a note for a later ticket and goes into the private file. It is a fault only when the README says that the checks find it. (The owner decided this on 1 January 2027.) Correct code that is still reported is a note, not a fault, when the README lists the accepted forms and one of them does the same job. The message a builder gets for a finding names the accepted forms or says where the README lists them, so that it can get past a false alarm in one try. (Limit added on 1 January 2027, because correct code can be written in endless ways. The redirect to a fixed page of the app, `new URL("/login", request.url)`, is accepted all the same.)
6. The package check runs only when the ticket changes the packages. A hole of level high or critical that the ticket brings stops it. One that was there before gives a note and does not.
7. A false alarm can be allowed only with the exact place and a reason, and that needs the yes of the owner like every change of a rule. An agent cannot allow one itself: a test tries.
8. A check that cannot run, such as the package check without internet, stops the ticket with a clear message. It never counts as passed.
9. All three together add at most one minute to a ticket of an example project. The measured times stand in the report.
10. One command runs all three over a whole project. It is run on Achentic itself. What it finds goes into a private file on the machine, not into the repository, the pull request or the build report, which give only the number of findings.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For every line above, the test that fails without the change, or a picture or output that shows it.
- The output for the three planted mistakes, without the value of the key.
- The measured times.

## Known
- No new program and no new package: plain Node code, the linter the projects already have, and `npm audit`.
- Keep the rules few and certain. A rule that is often wrong gets ignored, so leave out what needs a guess. The judge and the reviewers look for the rest.
- Until a yes of the owner can be given in mission control, an allowed false alarm is a line in a file that tickets may not change, so only a pull request the owner asked for can add one.
- Examples of keys in the tests are made up and put together while the test runs, so that no text in the repository looks like a real key and GitHub does not refuse the push.
- The checks can be replaced by other programs later. Keep each behind one function that takes the changed files and gives back findings.
- Extra high effort, because it is about security.

Short name: Security checks

In one sentence: Every change is checked for keys, unsafe code and packages with known holes before it goes in.

Change: new

Effort: xhigh

## Tests while you build
While you build, run only the test files that cover the code you changed, and only the browser flows of the screens you changed. If a test fails only because its time ran out, run it alone first, before you look for a fault.

## Constraints
- What works today keeps working while this is built. A project that is not touched behaves as before after the next release.
- An agent that is unsure takes the most likely meaning, says so in its report and goes on.
- Nothing on the line ever writes a GitHub issue. Issues are only read.
- No key, password or private detail in the code, a ticket, a log or a picture.
- The one place that starts an agent stays the only one, so that another AI can be added there later. Build nothing for other AIs now.
- Mission control gets a very simple new look. New pages come only with the tickets "You see and steer all work on simple pages", "Features and releases have a page for each project", "You read and change what every agent is told" and the hive. Any other ticket builds what is behind the screens and leaves the pages alone, unless its done-check names one. Example screens below then only show which data is needed.
- Every screen works on a phone, a tablet and a computer, with a finger and with a mouse. Clear before pretty.
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in the build report.
- Commit locally on the branch the orchestrator checked out. Do not push.

## What was decided

The owner decided all of this. "You" below is the owner. It says what is wanted, not how to code it. Example screens and their numbers are made up. "Today" means version 2.9.0, so look at the code first: some of it may have changed since.

### Words all tickets of the new Achentic share

These lines are fixed, so that tickets built side by side fit together. Whoever is built first adds the reading of a line it needs; a line nobody reads yet does no harm.

- A note is a file in a project's inbox. Its first lines are `Asked by:` with one of `owner`, `claude`, `agent <id>`, `issue <login>`, `grafana`, `glitchtip`, and `Seen:` with the time.
- A ticket carries `Asked by:`, `Breaking: yes`, `Hardness: normal` or `hard`, `Security: yes`, `Risk: <what and how it is handled, or none and why>`, `Feature: <name>`, `Epic: <id>`, `Rule change: yes` and `Approved: <time>`, each only when it applies, beside the lines it has today. An `Effort:` line, when there is one, still wins over `Hardness:`.
- A ticket has a section `## Brief` for the owner, a section `## Read first` with the notes and files that matter, and a section `## Checklist` with numbered lines for the builder and the judge.
- An epic is a file `tickets/epics/<id>.md` with a brief for the whole request and the list of its tickets.
- A ticket written the old way keeps working: it counts as asked by the owner, normal, not breaking and without an epic, and its done-check is its checklist.

### The decisions for this ticket

- **Security belongs to every ticket.** Rules for the builder, checks that stop a merge, simple attacks by the judge, and one full check of each project when it moves over.
- **The security checks need no new program.** Our own search for keys, Biome and a short list for unsafe code, and npm audit for packages. Betterleaks and Opengrep are kept for later.
- **Open holes stay out of public places.** The finding stays in the notes on that disk until the fix is live.

### Security in every step

Security belongs to every ticket, not only to the ones about logins or money. It starts with the foreman, who thinks about it in every decision.

| Step | Who | What it does for security, on every ticket |
|---|---|---|
| 1. Request | Foreman | Asks what a stranger could do with this. It writes a line "Risk" in every ticket: what the risk is and how it is handled, or that there is none and why |
| 1. Request | Architect | Weighs security for every option it compares |
| 1. Request | Checker | Sends the ticket back when the line "Risk" is missing or wrong |
| 4. Building | Builder | Follows the security rules below |
| 5. Checks | Ordinary code | Three checks that stop the ticket: keys, unsafe code, and packages with known holes |
| 6. Judge | Judge | Tries the simple attacks that fit the change |
| After the merge | Dependabot | Reports a hole that is found later in a package we use, and prepares the fix |

A ticket about logins, keys, private data or money still gets more: the architect decides, the judge works at extra high effort, and reviewers attack the change.

#### What the line "Risk" looks like

| Ticket | Risk |
|---|---|
| Export my cards | "A stranger could open the export address without signing in. The server checks the sign-in before it makes the file." |
| Show a note on a card | "Somebody could save program code as a note. The page shows it as plain text." |
| Change the colour of a button | "None. It only changes how a button looks." |

Each risk that is not "none" also gets a line on the checklist, so the judge tries it.

#### The rules the builder follows

1. The server checks who may do something. Hiding a button is not enough.
2. Everything from outside is unsafe until it is checked: what people type, files, links, and answers of other services.
3. What people type never becomes part of a command or a database question, and is shown as plain text.
4. No key or password in code, logs, notes, pictures or error messages.
5. The safe setting is the normal one. Something is closed until it has to be open.
6. Every part gets only the rights it needs.
7. An error tells the person what to do, and tells a stranger nothing about the inside.
8. A new package needs a reason. Less from outside means fewer holes.

The rules stand in the rules pack of each language. They follow the list of the ten most common security problems by OWASP, where missing checks of who may do something are number one.

#### The three automatic checks

These checks stop a ticket. All three run on the machine, need no new program, and your code does not leave it.

| Check | Tool | Why this one | What it looks at |
|---|---|---|---|
| Keys and passwords | Our own search | It looks for the known forms of keys, and for a long random text beside a word such as password or token. It never uses a key, and never shows one | Everything the ticket adds, before it leaves the machine |
| Unsafe code | Biome, and a short list of our own | Biome is there already and knows the best known mistakes. Our list adds a few more, such as a command or a database question glued together from text | The changed code |
| Packages with holes | npm audit | Already there, because it is part of npm. It sends only the names and versions of packages to npm | Only tickets that change the packages. It stops new holes, not old ones that this ticket did not bring |


#### Simple attacks the judge tries

Only the ones that fit the change: open it without signing in, open somebody else's data by changing the address, send program code instead of text, send far too much, send something twice at once, and read the error messages for inner details. It does this only on the throwaway copy, never on a live app.

#### Your existing projects

Each project gets one full security check when it moves to the new line. What it finds becomes notes at step 0. Anything that is really dangerous counts as breaking and is fixed first.

**An open hole is never described in a public place.** Two of your projects are public on GitHub. So the finding stays in the notes on that disk, and the public ticket says only what gets better, until the fix is live.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-87`. Do not push.

## Added 2027-01-01, 13:10: fewer and shorter rounds

The owner wants the open tickets to use less. Real faults still count, and nothing merges with less proof.

- **Builder:** keep one section "Since the last verdict" in the build report: the commit that was judged, each finding in one line and what you did about it. Replace it each round.
- **Judge, when the ticket was judged before:** start with that section. Check each finding, then read what changed since the judged commit (`git diff <commit>..HEAD`) and try to break that and what it touches. The rest of the ticket was judged already, so do not start over there. Fill in the whole checklist all the same, from the earlier proof where nothing changed.
- **Judge, always:** when you find a fault, finish looking before you answer, and name every fault you know in one verdict. Style, wording and small repetitions are notes.

## Added 2027-01-01: which tests run on the machine

The owner decided that all tests run at GitHub, before anything merges. This replaces every line in this ticket, in `CLAUDE.md` and in your instructions that asks for a full round on the machine. A full round here slows every other ticket down, and its timing tests fail for no reason while the machine is busy. Nothing merges without it: GitHub runs every test on the exact code first.

- **Builder:** run `sh scripts/gates.sh quick` and only the test files that cover what you changed. Do not run them all, also not at the end.
- **Both:** always run `node --test orchestrator/test/private-names.test.mjs` as well. It reads every file, takes a few seconds and is not part of the quick checks.
- **Judge:** where your instructions say `sh scripts/gates.sh`, run `sh scripts/gates.sh quick`, then only the test files that cover the change. Use the time for the running app and for trying to break the change. A full round that was not run on the machine is not a fault of the ticket.

## Added 2027-01-01, 13:05: what stands in public
This repository is public. So are the work files, the commit messages and a passing verdict, which becomes the text of the pull request.

- **Say what the checks find.** README, notes, design note, report and commit messages name the rules, the forms they find and the forms they accept. About the rest they say one general sentence: a small set of rules can not find everything, so the judge still looks at every change for security.
- **Leave out what they do not find.** No list of single forms, also not under "Not covered", "Not seen" or "Not proved". Take out the sentences of that kind that stand in the branch now, in `orchestrator/README.md`, `docs/05-unverified.md`, `docs/ADR.md` and the work files. Limits that are no single form may stay, such as "JavaScript and TypeScript only" and "npm only".
- **Keep the list privately.** Builder and judge write such forms into `.verify-evidence/not-covered.md`, which git ignores. The agent watching this run moves it to the private records.
- **Judge:** a verdict that sends the ticket back may name everything, because only the builder on this machine reads it. A passing verdict gives the number of such forms and nothing more.

## Notes from your review (2027-01-01 09:59)
From the agent watching this run, not from the owner. The judge of try 3 ran out of its 60 minutes and gave no verdict. It had already shown two faults in its own runs. Fix these first, with a test each, before the next judge looks:

1. The check is far too slow on some ordinary files. On a published server package it needed more than 30 seconds each for files of only 84 to 290 KB, for example `lib/Config.js` (131 KB) and `lib/Options/index.js` (109 KB) of parse-server 9.12.0. A scan of 22 packages did not end in ten minutes. The judge suspected files that hold one very long text or comment, such as a source map or a picture written into the code. Every blanked text becomes a long row of spaces, so look at every pattern that can walk over spaces again and again. Measure with made-up files: one text of 100 and 200 KB, one comment of the same size, and a long text over many lines. Each has to be done in well under a second, and twice the size may take about twice the time, not four times.

2. The redirect rule ignores every check the code makes. A redirect to an address from input was reported although the code had checked it first: with a list of allowed pages (`Set.has` and `includes`), with an anchored pattern, and with "starts with / and not with //". The rule for file paths does accept the list and the pattern. So a correct redirect stops a ticket. Accept the same checks for redirects and for the Location header. "Starts with / and not with //" is a correct check for a redirect, but not for a file path, where the report is right.

Then merge master, run the quick checks and the tests of what you changed, and hand over.

## Notes from your review (2027-01-01 13:52)
From the agent watching this run, not from the owner. The checks themselves hold now. Two faults are left: what mission control shows while the judge works, and the time for large files with markup in the code. Fix both with a test each, in one round. For the second one, look for everything that reads on from a place to the end of an element or expression for each single match, so that no second shape of file has the same problem. Merge master, run the quick checks, the tests of what you changed and the private-names test, write "Since the last verdict" in the report, and hand over.

## Notes from your review (2027-01-01 15:46)
From the agent watching this run, not from the owner. One fault is left, in the key search. The last verdict names it, and `.verify-evidence/not-covered.md` lists every example I tried on this branch, so you need not search for more. All the unsafe-code forms that judges named in time are found now; leave those rules alone.

Do this in one round:

1. **Fix the whole group, not single sentences.** A long random value that stands directly beside its word is found in files and in commit messages, whatever small thing stands between the two: a space, quotes, backticks, brackets, bold marks, a table line or one joining word. One general rule is better than one rule for each example. Each example in the private file gets a test.
2. **Keep the harmless list quiet.** Add commit numbers, checksums, version numbers, file names and ordinary long words near such a word. Measure the false alarms on real text too: the guide pages, tickets and commit messages of this repository. The `security` command has to stay at 0 for it.
3. **What you leave out on purpose** goes into the private file with its reason, and nowhere else.
4. **Say only what is measured.** The README row, `docs/05-unverified.md` and the report claim what the tests show, without naming what is left out.

Then merge master, run the quick checks, the tests of what you changed and the private-names test, write "Since the last verdict" in the report, and hand over.

For the judge: start with "Since the last verdict" and the private file. A form that is in the private file with a reason, or that nobody named before 13:00 UTC, is a note for that file.
