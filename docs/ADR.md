# Decision log

What each merged ticket did, newest first.

## ACH-93: Nothing you did not ask for starts without your yes

Merged: 2027-01-01 · Short name: Your yes · Change: new · Pull request: #129

Nothing you did not ask for is built before you said yes.

- Work you did not ask for now waits for your yes, once you switch the waiting on.
- Your own ordinary requests and breaking bugs still start by themselves, and you are told at once about a breaking one.
- The waiting stays off until the buttons exist, so no ticket waits for a button you cannot press yet.

## ACH-88: A command of an agent can not use up the memory

Merged: 2027-01-01 · Short name: memory limit for agents · Change: new · Pull request: #127

A runaway command of an agent is ended by itself before it takes the memory of the whole machine.

- A command of an agent that takes more than 4 GB is now ended within seconds, and the agent is told to do the work in smaller parts.
- Programs that Achentic's agents did not start are left alone, and the ticket loses no try.
- macOS now judges `claude` by its own privacy permissions, so a project under Desktop, Documents, Downloads or iCloud may need `claude` to be allowed there once.

## ACH-87: Every change is checked for security before it goes in

Merged: 2027-01-01 · Short name: Security checks · Change: new · Pull request: #126

Every change is checked for keys, unsafe code and packages with known holes before it goes in.

- Every ticket of every project is now checked for keys, unsafe code and packages with known holes before it can merge.
- A key is stopped before anything is sent to GitHub, and only its kind and place are shown.
- Only you can allow a false alarm, and a check that cannot run stops the ticket.

## ACH-94: You see every feature of a project and where it stands

Merged: 2027-01-01 · Short name: The feature matrix · Change: new · Pull request: #125

You see what each project can do and what is on its way.

- Every project now has a list of its features that shows where each one stands, worked out from the tickets, merges and releases.
- Claude can write a project's first list as a draft, and nothing uses it until you have corrected and accepted it.
- A removed feature leaves the list as soon as the removing ticket is merged, and the decision log keeps when and why.

## ACH-83: All tests run once, at GitHub

Merged: 2027-01-01 · Short name: Tests at GitHub only · Change: improved · Pull request: #124

Tickets are finished sooner, because all tests run once, at GitHub, while the machine goes on building.

- All tests of a ticket now run at GitHub while the judge tries the app, and nothing merges unless both say yes to exactly the same code.
- Achentic itself moves to this at the first ticket after the release, and its records should be moved to the notes folder first, or each ticket is tested twice.
- Nothing has run at the real GitHub yet, so watch the first real ticket closely.

## ACH-89: Mission control asks Tailscale itself who is on the private network

Merged: 2027-01-01 · Short name: private network check · Change: improved · Pull request: #121

Mission control lets in your own devices on the private network because Tailscale itself confirms them.

- Mission control opens over the private network only while Tailscale itself confirms that this machine is connected.
- It asks Tailscale again every 30 seconds, so the way closes or opens by itself within a minute and the log says why it closed.
- When Tailscale is missing, disconnected or silent, only the private network closes; the machine itself and the public address keep working.

## ACH-84: Every project explains itself in the same way

Merged: 2027-01-01 · Short name: The same pages everywhere · Change: improved · Pull request: #120

Every project has a README for you and short notes for the agents.

- Every new project now has a README for you, one instruction file for all agents, and a one-line file that points Claude to it.
- Notes for the agents are drafts until their ticket is merged, and when two tickets change the same sentence it is written again so that both changes stay.
- Existing projects stay as they are until you move them with a command that first shows every change.

## ACH-85: The disk stays free, and only what matters is kept

Merged: 2027-01-01 · Short name: Cleaning up · Change: improved · Pull request: #119

The disk stays free by itself, and only what matters is kept.

- Once a version is live, only the description of its tickets stays, together with the numbers behind the charts.
- Cancelling a ticket deletes its work for good, without a spare copy, and a ticket that is already merged cannot be cancelled.
- When the clean-up cannot prove that work was merged, it keeps the work and lists it for you.

## ACH-80: Every ticket tells you who decided what, and why

Merged: 2027-01-01 · Short name: A log on every ticket · Change: new · Pull request: #118

You can read on every ticket who decided what, and why.

- Every ticket now keeps a log in plain words of who worked on it, what they decided, why, and how it ended.
- How much of the code each agent reads is counted as an estimate, and you are warned when a project's last ten tickets average more than 30 percent.
- Older tickets show only what was recorded at the time, and the log says so instead of guessing.

## ACH-79: The judge goes by one checklist and six points

Merged: 2027-01-01 · Short name: Six points for the judge · Change: improved · Pull request: #117

A finished ticket merges only when every point was tried and passed.

- A ticket now merges only when every line of its checklist and all six points passed, and a single no sends it back.
- The judge compares the old and the new version side by side and must say which simple attacks it tried.
- The guide pages are written after the code has passed, and a wrong page never sends the ticket back to the builder.

## ACH-82: Mission control opens only for somebody who is signed in

Merged: 2027-01-01 · Short name: Signed in only · Change: improved · Pull request: #114

Only you can open mission control, and it shows only the machine Achentic runs on.

- Mission control opens in three ways only: on the machine itself, over your private Tailscale network, or at a public address after a Cloudflare sign-in.
- The access word is an extra lock on top and lets nobody in by itself.
- Mission control shows only the machine it runs on, and the program that reported from other computers is gone.

## ACH-86: The queue starts by itself, and you steer it

Merged: 2027-01-01 · Short name: The queue starts by itself · Change: new · Pull request: #116

Tickets start by themselves, and one can be moved up or paused.

- Tickets now start by themselves through a small service of their own, which has to be installed once after the release.
- A pause lets the agent at work finish its step and keeps everything done so far, and nothing is merged by itself until you press Resume, except a merge or pull request that was already under way.
- Breaking bugs always go first, then tickets you moved up, then tickets others wait for, then the oldest.

## ACH-81: Your records are kept in one folder you choose

Merged: 2027-01-01 · Short name: Records in one folder · Change: new · Pull request: #115

Your records are kept in one folder you choose.

- Your records move to the folder you choose one project at a time, and only when you say so; until then nothing changes for a project.
- While that folder cannot be reached, new tickets and releases wait and you get one alert, but a breaking bug is still fixed and its record is written when the folder is back.
- The folder keeps its own history beside it on the same disk and is not sent anywhere, so a broken disk would still lose it until the backup is built.

## ACH-76: Achentic sets the number of agents by itself

Merged: 2027-01-01 · Short name: Number of agents · Change: new · Pull request: #113

Achentic decides how many agents the machine can carry, and you divide them.

- Achentic now sets the total number of agents from the machine's memory, processor and disk, and you only divide that total over your projects.
- When the total drops, running agents finish and only new starts wait, and a borrowed place goes back when its ticket is done.
- How much of your Claude plan is used reads "not known" until Claude itself sends a percentage.

## ACH-77: The new look of mission control

Merged: 2027-01-01 · Short name: The new look · Change: improved · Pull request: #112

Mission control is now one calm page with only what matters, on your phone and on your computer.

- Mission control is now one calm column of text with Home, Queue, Projects and Settings, and Releases appears once its own ticket is built.
- The mine theme is gone completely, and the page follows the light or dark setting of your device.
- The use of the Claude plan is told in words, without a percentage, because no real number is available.

## ACH-78: Every agent has one file you can read and change

Merged: 2027-01-01 · Short name: One file per agent · Change: new · Pull request: #111

You can read and change what each agent is told, in one file per agent.

- Every agent on the line now has one file with its instructions, model, effort and tools, and a change to it counts from the next agent that starts.
- The builder may only start two small helpers, one that searches and one that writes code, and a ticket marked hard makes the builder think at extra high.
- A project's own file can change an agent's voice, model and effort but never its tools, and a setting on the machine wins over the built-in file only when it is set.

## ACH-73: The number of workers at work is right everywhere

Merged: 2026-12-31 · Short name: The right number of workers · Change: fixed · Pull request: #106

Mission control counts only workers that are really at work, and the total holds for every kind of helper.

- Mission control counts a worker only while it is really at work, and a ticket that waits shows which role comes next instead.
- A project's run is not counted under Logistics while all its open tickets are paused or wait for a free worker.
- A skill that starts an agent of its own counts toward the total and is refused when no worker is free, except skills built into Claude Code, which cannot be recognised.

## ACH-75: The place of a ticket that joined later is free as soon as it ends

Merged: 2026-12-31 · Short name: Late places free · Change: fixed · Pull request: #107

When a ticket that joined a run already going is finished, the next one starts at once, even while older tickets are still being built.

- When a ticket that joined a run later is finished, blocked or waiting for your review, the next ticket starts at once, even while older ones are still being built.
- After a pause for the account's limit nothing new starts, as before.
- A run that was already going when this is merged keeps the old behaviour until it ends.

## ACH-74: A new ticket is never lost while a merge is being checked

Merged: 2026-12-31 · Short name: No lost tickets · Change: fixed · Pull request: #105

A ticket filed at the moment another one is being merged stays in the queue, even when that merge is taken back.

- While filed tickets, notes and rejections are being taken in, no merge can start, so taking a merge back can no longer remove them.
- A finished ticket may wait while new work is taken in, usually for seconds, even when GitHub is slow to answer.
- That wait is not announced in the log or in mission control, and a merge you ask for at that same moment is not named to the tickets behind it.

## ACH-72: Try again carries on from the work that is there, and the log says where a request came from

Merged: 2026-12-31 · Short name: Try again keeps the work · Change: fixed · Pull request: #104

Try again on a blocked ticket carries on from the work that is already there instead of starting from zero, and the log shows when and from what kind of device each request came.

- Try again now always carries on from the work that is already there, and starts fresh only when that work's branch no longer exists.
- Starting from zero is a separate, quieter choice called Start over, which asks once and keeps the old work.
- Every request is logged with its time and the kind of device and browser it came from, never with an address or a device name.

## ACH-70: Closing a ticket takes you back to where you opened it

Merged: 2026-12-31 · Short name: Ticket closes back to its list · Change: fixed · Pull request: #103

A ticket you opened from All tickets or from the Overview closes back to that list, at the place you were, instead of jumping to the board.

- Closing a ticket takes you back to the list you opened it from, at the same place, and no longer always to the board.
- The list stays visible but dimmed behind an open ticket, which is how your place in it is kept.
- The logo always leads to the board, and a ticket opened from a saved link still closes to the board.

## ACH-71: Mission control stays quick while every builder is working

Merged: 2026-12-31 · Short name: Quick page under load · Change: fixed · Pull request: #102

The board answers in about a second also while all builders are working, instead of taking ten seconds and more.

- The mission control page now runs in the class for programs a person is waiting on, so the computer no longer holds it back while builders work.
- The status command shows which class the installed page service asks for, and prints the commands to change it when it is the slow one.
- Installed service files are never rewritten automatically, because some on the owner's machine were made by hand.

## ACH-69: A finished ticket no longer waits while another one is worked on again

Merged: 2026-12-31 · Short name: No waiting behind a clash · Change: improved · Pull request: #101

When one finished ticket clashes with work merged before it, the other finished tickets merge in the meantime instead of standing still.

- A finished ticket that has to be worked on again gives up its turn to merge, so the other finished tickets merge in the meantime.
- A ticket that keeps clashing gets one shared set of further attempts after its first lost turn, and is then blocked with the reason.
- A merge you decide on yourself takes a turn like any other, so it never runs at the same time as another merge.

## ACH-67: Mission control shows how the computer it runs on is doing

Merged: 2026-12-31 · Short name: Machine state · Change: new · Pull request: #100

You see in mission control, wherever you are, whether the computer that does all the building has enough memory left, and what is using it.

- Mission control always shows whether the build computer's memory is fine, tight or critical, using the Mac's own judgement and not a limit of our own.
- When no fresh reading has arrived for fifteen seconds, the colour goes away and the page says since when, so an old reading never looks like a good one.
- The memory state is only shown: it sends no alert and never holds back or stops a build.

## ACH-68: Each agent works at the effort its job needs

Merged: 2026-12-31 · Short name: Effort per job · Change: new · Pull request: #98

Everyday work costs less of the usage limit, and a ticket that needs deeper thinking gets it.

- Everyday agents now work at medium effort, the call that decides whether a ticket needs competing designs at low, and only the judge that picks a design at extra high.
- A ticket can ask for another level with an `Effort:` line, which counts for everyone working on it except the documentation writer.
- Mission control offers no effort choice when writing a ticket, because the page for writing tickets was taken out earlier and was not brought back.

## ACH-64: Set in mission control how much is worked on at once: one total for all workers, and a cap per project

Merged: 2026-12-31 · Short name: Worker limits · Change: new · Pull request: #96

You set in mission control how many workers may run in total and how many tickets each project may work on at once, and a change counts right away.

- You set one total of workers for the whole machine and a cap of tickets per project in mission control, and a change counts within seconds without a restart.
- Lowering a number never stops work under way, and zero pauses everything it covers until you raise it again.
- When the total is used up, an agent that wants a helper is told so at once and does the work itself.

## ACH-66: A new ticket is on the board the moment it is filed

Merged: 2026-12-31 · Short name: Tickets show at once · Change: improved · Pull request: #95

A new ticket is on the board within a minute of being created, however it was filed, and two tickets can no longer get the same number.

- A ticket filed by pull request appears on the board about a minute after the pull request is opened, and becomes an ordinary queued ticket by itself once that is merged.
- Mission control asks GitHub at most once a minute for each project, however many pages are open, and ignores pull requests from strangers' copies of the repository.
- New ticket numbers count the tickets in open pull requests, and if two still get the same number the board says so on the cards and under Needs you.

## ACH-65: Mission control answers at once, however many pages are open

Merged: 2026-12-31 · Short name: Fast loading · Change: fixed · Pull request: #94

Mission control fills its board in about a second instead of twelve, and stays that quick with several pages open and as finished tickets pile up.

- Mission control remembers what it has read and looks again only at what changed, so the board fills in well under a second after the first load.
- The page, its icons and wrong addresses are answered at once, even while mission control is still gathering its data.
- A live app that somebody changes by hand, without a release, may show its new version about five seconds late.

## ACH-63: A ticket waits for another only when it really needs its result, and Achentic checks that itself

Merged: 2026-12-31 · Short name: Only needed waits · Change: improved · Pull request: #93

Tickets no longer wait on each other without a real need, and mission control shows what each waiting ticket still needs and why.

- An agent that did not write a ticket now checks whether it really needs the ticket it waits for, and a wait that is not needed is taken out with the reason kept in the ticket.
- When the check is unsure or cannot be made, the wait stays, because starting too early costs a whole build and waiting costs only time.
- Checking waits never holds up other work: tickets that are ready, or filed while the check runs, start without waiting for it.

## ACH-62: The ticket board is always one click away

Merged: 2026-12-30 · Short name: Board always reachable · Change: fixed · Pull request: #92

You get back to the ticket board with one click from anywhere, also by clicking the logo, and a ticket opened from a link can be closed again.

- Closing the Overview, All tickets or a ticket always shows the ticket board of the chosen project, also for a ticket that was opened from one of those lists.
- The logo is now a link to the board, and an open ticket starts below the top strip so that the logo can always be clicked, which means a ticket no longer fills the whole phone screen.
- Until the first data has arrived the page says that it is loading instead of showing that nothing is running.

## ACH-61: The test run no longer fails because the machine is busy

Merged: 2026-12-26 · Short name: Steady tests · Change: fixed · Pull request: #86

Finished work is no longer sent back because a test ran at an unlucky moment while the machine was busy.

- Tests that depended on lucky timing now wait for the thing they are about to happen, so a busy machine should no longer send finished work back.
- Only the tests changed; how Achentic builds, checks and merges tickets stays exactly as it was.
- A few short time limits inside other tests stay as they are, because they passed every run on a fully busy machine.

## ACH-60: A change you took back never comes back unnoticed, and the live version shown is always the real one

Merged: 2026-12-26 · Short name: Honest releases · Pull request: #84

After "go back", the change you took back stays out until you agree to it, and Achentic always shows the version that is really live.

- A change you took back stays out until you say yes to it, and a full release that would bring it back is refused and names it.
- Naming a taken-back change in a release of single tickets counts as your yes to that change.
- When a release and the way back both fail, Achentic says it does not know what is live, and why, instead of naming a version.

## ACH-59: Every project can have a development copy that always shows the newest merged work

Merged: 2026-12-26 · Short name: Development copies · Version: minor · Pull request: #83

Each project has a development copy that moves to every merged ticket by itself, with its own data, so you can try the changes that wait before you release them.

- Each project can have a development copy that moves to the newest merged work by itself, on its own data, and keeps the last good state when a new one does not start.
- A release takes exactly what the development copy is running, and names the newer tickets that have to wait.
- Achentic's own development copy is a mission control that shows the real tickets but cannot change anything.

## ACH-58: A version is made only when the owner asks for a release, with release notes

Merged: 2026-12-26 · Short name: Releases on request · Version: minor · Pull request: #81

Merging a ticket no longer makes a version; when you say "release", everything since the last one goes live as one version with release notes, and "go back" puts the version before it live again.

- Merging a ticket no longer makes a version; everything merged collects until you ask for a release, which gets its own release notes.
- If a release does not come up, the version before it is put back by itself and the changes wait for the next release.
- After you go back a version, the next full release brings the backed-out changes live again, without listing them in its notes.

## ACH-57: A run that has stopped or ended leaves no process and no waiting ticket behind

Merged: 2026-12-24 · Short name: Nothing left behind · Version: fix · Pull request: #79

After a run has stopped or ended, nothing of it keeps running or spending, and a ticket that waits for a merge is still picked up.

- When a run stops, crashes or cannot write its log, it now ends everything it started before it goes away.
- Whatever an agent leaves running in its own folders is ended before the ticket's next step; when tickets are built one at a time, this can also end a program you detach in the project's folder meanwhile.
- The overnight keeper keeps looking every five minutes while a pull request is merging, so tickets that wait for it start by themselves.

## ACH-56: Stopping a run stops its agents, and each ticket carries on from its work at the next run

Merged: 2026-12-24 · Short name: Clean stop · Version: fix · Pull request: #78

When a run is stopped, the agents it started stop with it instead of working and spending on, and the next run continues each ticket from the work it had.

- Stopping a run now ends all its agents within seconds and saves each ticket's work, and the next run carries on from there without counting the interrupted try.
- A run that was killed or crashed is cleaned up by the next run before it builds, which ends only that run's own agents and undoes only merges whose checks had not passed.
- A run that fails on an error of its own still blocks its ticket when tickets are built one at a time, so that it does not keep spending on the same error.

## ACH-53: Tickets built side by side both merge by themselves, and a pull request that cannot merge is never left waiting silently

Merged: 2026-12-23 · Short name: No stuck merges · Version: fix · Pull request: #76

Two tickets built at the same time no longer block each other on the decision log or the changelog, and a pull request that cannot merge is brought up to date by the run or shown in mission control instead of waiting without a word.

- Tickets built side by side now merge one after the other by themselves, because the run joins their decision log entries and changelog lines instead of calling a builder.
- The build machine repeats its tests on a waiting pull request only when something arrived that can change the result, not for log, changelog or ticket files.
- A pull request that is stuck is named in the log and in mission control, and a conflict that lasts longer than ten minutes goes back to its builder or is blocked with the reason.

## ACH-54: Mission control carries the Achentic logo and name

Merged: 2026-12-23 · Short name: Logo on mission control · Version: minor · Pull request: #77

Mission control shows your Check logo with the name Achentic at the top, and the same mark is its icon in the browser tab and on a phone's home screen.

- Mission control now carries your Check logo and the name Achentic at the top, and the name Motherlode is gone.
- The browser tab and a phone's home screen use the same mark, and these three icon files can be fetched without the access word while everything else stays locked.
- The older test that refused every link in the page now allows exactly these three icon links and still refuses all others.

## ACH-49: Helper agents with their own personalities, paid from API credit

Merged: 2026-12-23 · Short name: Helper agents · Version: minor · Pull request: #73

Eleven helpers with their own personality can report on your tickets, explain what is stuck and answer your questions, and anything you build can show their answers.

- It passed its review, with minor notes.

## ACH-52: A merged ticket leaves nothing behind but one entry in a decision log

Merged: 2026-12-23 · Short name: Clean after merge · Version: minor · Pull request: #71

Once a ticket is merged, its branches, set-aside work, saved outputs and work files are removed from the machine and from the main branch, and one decision log keeps a short description of what each ticket did.

- It passed its review, with minor notes.

## ACH-51: Ticket work never fills the machine's disk

Merged: 2026-12-23 · Short name: Disk stays free · Version: fix · Pull request: #69

Test runs and checks remove what they put into the temporary folders, and a run stops taking tickets and says so before the disk is full, so the machine no longer runs out of room because of ticket work.

- It passed its review, with minor notes.

## ACH-50: A ticket that was paused or sent back continues with the work its builder had done

Merged: 2026-12-23 · Short name: Paused work is kept · Version: fix · Pull request: #68

When a builder is cut off by the account's usage limit, its ticket picks up where it was once the limit resets, and no longer starts again from an empty checkout.

- It passed its review, with minor notes.

## ACH-29: Mission control with a finger and on an iPad: nothing needs a mouse, and the wall fills the screen at every size

Merged: 2026-12-23 · Short name: Touch and iPad · Version: minor · Pull request: #67

Mission control now fills an iPad's screen, and everything on it works with a finger.

- It passed its review, with minor notes.

## ACH-48: The wall names the exact model every role ran on

Merged: 2026-12-23 · Short name: Exact models · Version: minor · Pull request: #66

Every role on a ticket shows the exact model it ran on, such as Sonnet 5.6, so the owner can see that the builds use the newest models.

- It passed its review, with minor notes.

## ACH-47: Achentic holds only guides that are true today and files that are used

Merged: 2026-12-23 · Short name: Achentic tidy-up · Version: fix · Pull request: #65

Achentic's guides describe how it works today, and the leftover files and unused code are gone.

- It passed its review, with minor notes.

## ACH-46: The wall shows a ticket as being worked on only while a run works on it

Merged: 2026-12-23 · Short name: Wall tells the truth · Version: fix · Pull request: #64

A finished ticket no longer jumps back into Deploy for a few seconds every time the hourly check of the live app runs.

- It passed its review, with minor notes.

## ACH-45: The public repository names no machine and no account of the owner's

Merged: 2026-12-23 · Short name: No private names · Version: fix · Pull request: #63

The repository on GitHub no longer shows the Mac mini's own address or the account's home folder, and a test keeps it that way.

- It passed its review, with minor notes.

## ACH-44: In a ticket's pop-up the Preview button looks like a button and shows the finished state, and the review checklist fits

Merged: 2026-12-23 · Short name: Pop-up finish · Version: fix · Pull request: #62

In a ticket's pop-up the Preview button now looks like a button and always shows the finished state, and the review checklist fits the pop-up.

- It passed its review, with minor notes.

## ACH-28: A ticket opens in a large pop-up with one Preview button that works once it is finished; Merge, Send back and Reject go; Needs you opens the right thing

Merged: 2026-12-23 · Short name: Ticket pop-up · Version: major · Pull request: #59

A ticket now opens in a large pop-up with one Preview button once it is finished, and Merge, Send back and Reject are gone.

- It passed its review, with minor notes.

## ACH-43: A builder that is sent back is told again how to have the check run, and checks its fix before it commits

Merged: 2026-12-22 · Short name: Check before recommit · Version: fix · Pull request: #58

A builder that is sent back after a failed check now has the check run on its fix before it commits again, instead of arguing from the code.

- It passed its review.

## ACH-42: A browser check cannot pass by comparing against a measurement that never arrived

Merged: 2026-12-22 · Short name: No empty measurements · Version: fix · Pull request: #57

A browser test can no longer pass without having measured anything, because the helper now refuses a page object instead of handing back an empty one.

- It passed its review.

## ACH-41: Version numbers and the New version card work against the real GitHub, and a ticket that is only filed never counts as done

Merged: 2026-12-22 · Short name: Versions switched on · Version: fix · Pull request: #56

Learn Japanese and Achentic now get their version numbers, and a ticket that was only written down is no longer announced as finished.

- It passed its review.

## ACH-40: A builder's try is never lost to a helper that was still working when the builder stopped

Merged: 2026-12-22 · Short name: No lost tries · Version: fix · Pull request: #55

A try is no longer thrown away when the builder hands the work to a helper and ends its turn before the helper has finished.

- It passed its review, with minor notes.

## ACH-39: The wall says truthfully why a ticket is not building

Merged: 2026-12-22 · Short name: True waiting state · Version: fix · Pull request: #54

A ticket that is only waiting for its turn shows as queued, and a ticket held by a usage limit says until when, so nothing looks stopped when it is not.

- It passed its review, with minor notes.

## ACH-38: A builder sees what the check says: every failure first, and the check on request while it builds

Merged: 2026-12-22 · Short name: Builders see the check · Version: minor · Pull request: #53

A builder who is sent back is told every failing line first, and a builder can have the project's check run while it builds, so a page ticket no longer burns a whole try for every look at the page.

- It passed its review, with minor notes.

## ACH-35: Every app has a version number, and Discord says when a new version is up

Merged: 2026-12-22 · Short name: App versions · Version: minor · Pull request: #52

Every finished ticket now gives its app a new version number, and Discord tells you when that version is up and what is new in it.

- It passed its review, with minor notes.

## ACH-36: Achentic runs the same from a fresh clone on another machine: the scripts that start and keep runs going ship with the repository, and every new project gets the standing rules

Merged: 2026-12-22 · Short name: Runs from any machine · Version: minor · Pull request: #50

A fresh clone of Achentic on another machine now starts runs and keeps them going the way the Mac mini does, and every new project gets your standing rules.

- It passed its review, with minor notes.

## ACH-34: A run starts the next ready ticket the moment a place is free, and opens a pull request the moment a ticket passes

Merged: 2026-12-22 · Short name: No waiting for the round · Version: minor · Pull request: #48

A ready ticket now starts as soon as a builder's place is free, instead of waiting until every ticket of the round has finished.

- It passed its review.

## ACH-27: Mission control on an iPhone: the wall becomes one column and the four places move to a bar at the bottom

Merged: 2026-12-22 · Short name: Phone layout · Version: minor · Pull request: #47

Mission control now fits an iPhone: the wall is one column and the four places are a bar at the bottom.

- It passed its review, with minor notes.

## ACH-32: Fewer, bigger tickets: one ticket per goal, and a follow-up joins a waiting ticket instead of getting a new number

Merged: 2026-12-22 · Short name: Bigger tickets · Version: minor · Pull request: #39

Tickets are now grouped by goal, and a follow-up can join a waiting ticket instead of becoming a new one.

- It passed its review, with minor notes.

## ACH-37: The clone and GitHub stay level by themselves: a merge never stops the run, and a ticket that has not reached GitHub is never thrown away

Merged: 2026-12-22 · Short name: Level after a merge · Version: fix · Pull request: #44

A run no longer stops after a merge just because ticket files had been edited more than once on the machine, and it never throws away a ticket that has not reached GitHub yet.

- It passed its review, with minor notes.

## ACH-33: Discord alerts look like a card, link to their own project, and show the right time all year

Merged: 2026-12-22 · Short name: Discord cards · Version: minor · Pull request: #40

Discord alerts are now cards with the facts in columns, and their links and times are right.

- It passed its review, with minor notes.

## ACH-30: The run watches its waiting pull requests all the time, and says what failed

Merged: 2026-12-21 · Short name: Pull request watch · Version: fix · Pull request: #38

A run now notices a failed or merged pull request while another ticket is still being built, and says which test failed.

- It passed its review, with minor notes.

## ACH-31: Builders keep their own Claude sign-in, and the cleanup after an attempt ends only what the attempt left behind

Merged: 2026-12-21 · Pull request: #34

ACH-25 (merged on 2026-12-21, pull request #32) went too far in two places.

- It passed its review, with minor notes.

## ACH-26: Discord gets a message only when a ticket is blocked, its work is merged on GitHub, or something is down

Merged: 2026-12-21 · Pull request: #33

The owner, 2026-12-21: "I wanted to have more structure and I wanted to push less things.

- It passed its review, with minor notes.

## ACH-25: Nothing a ticket's build starts can take over the live mission control or outlive the build

Merged: 2026-12-21 · Pull request: #32

On 2026-12-21 the builder of ACH-24 started `node mission-control/server.mjs` in its worktree to look at the page.

- It passed its review, with minor notes.

## ACH-24: Mission control's own check drives a ticket that waits in its pull request

Merged: 2026-12-21 · Pull request: #31

ACH-22 made the page show a ticket whose pull request is open on GitHub.

- It passed its review, with minor notes.

## ACH-23: An open mission control tab picks up an update by itself

Merged: 2026-12-21 · Pull request: #30

A tab that was opened before mission control was updated shows the new page without the person doing anything.

- It passed its review, with minor notes.

## ACH-22: Mission control shows a ticket that is waiting in its pull request

Merged: 2026-12-21 · Pull request: #29

A ticket whose own pull request is open on GitHub (status `merging`, from ACH-21) reads on the page as what it is: built, verified, waiting for GitHub's checks.

- It passed its review, with minor notes.

## ACH-21: A ticket reaches the base branch through its own pull request, merged by GitHub when its checks pass

Merged: 2026-12-21 · Pull request: #29

With the setting on, nothing is merged into the base branch on the machine and nothing is pushed to it.

- It passed its review, with minor notes.

## ACH-20: Auto publish never throws away tickets that are merged on the machine

Merged: 2026-12-21 · Pull request: #29

With `ACHENTIC_PUBLISH` set, the start of a run brings the base branch in line with the default branch without ever losing a ticket that is merged locally and not yet on GitHub.

- It passed its review.

## ACH-19: A project's name is not cut short in the Done chamber

Merged: 2026-12-21 · Pull request: #29

In the Done chamber each group shows its project's whole name.

- It passed its review, with minor notes.

## ACH-17: A usage limit met by the verifier pauses the ticket instead of blocking it

Merged: 2026-12-21 · Pull request: #28

When the verifier's own run stops at the account's limit, the ticket waits and is verified again when the limit is over.

- It passed its review, with minor notes.

## ACH-16: The check after a build is whatever the project declares, not only a browser drive

Merged: 2026-12-20 · Pull request: #27

Every project can have its real behaviour checked after each build, whatever kind of project it is: a web app is clicked through in a browser, a command-line tool has its commands run, a game has its screen compared.

- It passed its review, with minor notes.

## ACH-15: A preview link on a built ticket's tile, one click to the app with that change

Merged: 2026-12-20 · Pull request: #25

The person can try a built change in the running app with one click from the ticket's tile, without first opening the panel, and can still do so after the ticket has merged.

- It passed its review, with minor notes.

## ACH-14: A live view of what each builder is doing, with its log

Merged: 2026-12-20 · Pull request: #24

While agents work, the person can watch what each one is doing step by step, and afterwards read back what a finished run did, without opening files on the machine.

- It passed its review, with minor notes.

## ACH-13: Mission control shows a run that is waiting, and a run that stopped with work left

Merged: 2026-12-20 · Pull request: #24

When nothing is being built although tickets are ready, the page says so and says why: the run is waiting and goes on by itself at a stated time, or the run has stopped and someone has to start it.

- It passed its review, with minor notes.

## ACH-12: An idea shows the id it will get from the moment it is filed

Merged: 2026-12-20 · Pull request: #24

A ticket that was filed but not yet numbered reads on the page as what it is going to be, for example ACH-12, with its title.

- It passed its review, with minor notes.

## ACH-18: The publish tests pass on a machine that has no git identity

Merged: 2026-12-20 · Pull request: #23

The check "Orchestrator pipeline tests" is green on GitHub again, so the pull request that carries ACH-6 to ACH-9 can merge.

- It passed its review, with minor notes.

## ACH-11: Give Achentic its own browser check of the mission control page

Merged: 2026-12-20 · Pull request: #23

After every build of an Achentic ticket the mission control page is opened in a real browser and clicked through, so a change that reads right in the code but is wrong on the screen is caught before the verdict.

- It passed its review, with minor notes.

## ACH-10: A run waits out the account's limit and the daily cap, and says that it is waiting

Merged: 2026-12-20 · Pull request: #23

A run that meets the account's limit or the daily cap goes on by itself when the limit is over, and anyone can read from the project's folder why nothing is being built right now.

- It passed its review, with minor notes.

## ACH-9: Show each project under the name its repository has on GitHub

Merged: 2026-12-20 · Pull request: #23

A project reads on the page the way its repository is spelled, capitals included, without renaming any folder on the machine.

- It passed its review, with minor notes.

## ACH-8: Take + New ticket out of mission control

Merged: 2026-12-20 · Pull request: #23

Mission control shows the work and takes the person's decisions.

- It passed its review, with minor notes.

## ACH-7: A finished run puts its merged tickets on GitHub as a pull request by itself

Merged: 2026-12-20 · Pull request: #23

After a run nobody has to push, open the pull request, mark it ready or tidy up after its merge.

- It passed its review, with minor notes.

## ACH-6: The last chamber is Done: finished tickets grouped by project, with what each project has cost

Merged: 2026-12-20 · Pull request: #23

The sixth chamber says what it holds, stays the same size however many tickets land in it, and shows what each project has cost so far.

- It passed its review, with minor notes.

## ACH-5: Keep the chosen project across a reload, and keep the top bar above Overview on a phone

Merged: 2026-12-20 · Pull request: #22

An address that names a project opens on that project, and on a narrow screen the person can always get from Overview or All tickets back to the chambers without the browser's back button.

- It passed its review, with minor notes.

## ACH-4: No Needs you notice for what was already waiting when the page loaded

Merged: 2026-12-20 · Pull request: #22

Opening or reloading mission control never announces as new the things that were already waiting for the person.

- It passed its review, with minor notes.

## ACH-3: Make the template's documentation check pass a project's own lint

Merged: 2026-12-20 · Pull request: #22

The documentation check that new projects get from the template passes the lint of a project that lints its scripts folder, so adopting the standard never needs a hand-edited copy of the check.

- It passed its review, with minor notes.

## ACH-2: Project tabs and an Overview page instead of the footer Details

Merged: 2026-12-20 · Pull request: #22

The person switches project with one click on a row of tabs, and sees projects, monitoring, money, machines and activity drawn on an Overview page instead of read from a drawer of text in the footer.

- It passed its review, with minor notes.

## ACH-1: Needs you and New ticket move into the top bar, and the page is always the wall

Merged: 2026-12-20 · Pull request: #22

The six chambers fill the whole width of mission control all the time, and what needs the person drops down from a button in the top bar instead of taking a column on the left.

- It passed its review, with minor notes.
