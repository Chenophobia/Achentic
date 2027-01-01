I judged commit f806b6a. I started with the builder's "Since the last verdict", then tried the new key search and the newly merged push code. The project has no try-out skill, so I worked out how to run it from `orchestrator/README.md` and the tests.

What I ran (evidence is in `.verify-evidence/judge/`):
- **Checks:** the quick gates and the private-names test pass. 235 of 235 tests in the files covering the change pass (`tests.txt`). The project check passed 41 of 41 flows.
- **Real trial:** I ran a copy of `examples/tiny-notes-ts` with its real Biome 2.6.8, real `npm audit` and a stand-in agent, on the new and the old version.

**Blast radius**
- **What it depends on:** no branch content leaves the machine without passing `guardPush`. I read every push in `orchestrator/lib`. The pushes that send content are guarded, and the rest only delete branches or send a tag whose commit was checked just before.
- **Proof:** I ran the draft push that came in with master against a real bare remote. It was refused twice, and nothing arrived there.
- **Cleared:**
  - The unsafe-code and package files have not changed since the last judged commit.
  - The new key rule added no finding on 2409 files of installed packages or 378 files of the old checkout.

**Notes (none fails the ticket)**
1. If the guard refuses the draft push, the ticket pauses with "GitHub could not be reached, so the tests could not start:" in front of the real reason (`orchestrator/lib/pipeline.mjs:304`). The key is still stopped. From reading the code, this needs a key in base commits that were not pushed yet. A block with the plain reason would be clearer.
2. I added 2 forms to the private file `.verify-evidence/not-covered.md`. It also holds my larger measurement beside the report's "200 in 200".
3. A UUID directly after the word "token" is reported, even when it is only an id.
4. The `security` command could not write its report into this sandbox's home folder. I ran the function behind it with a throwaway folder instead.

LINE 1: PASS - in a real run on the example project the log shows branch checks, gates, then security checks, with nothing set up in the project (`whole.txt`)
LINE 2: PASS - a planted key, unsafe code and lodash 4.17.11 sent the ticket back with file, line and rule; after three tries it was blocked, while the old version passed the same change on to "ready to merge" (`whole.txt`, `old.txt`)
LINE 3: PASS - 46 spellings with 11 kinds of random value tried 200 times each, and the spellings the README names are found (`matrix.txt`); the tests for each key form and the harmless list pass, and 371155 lines of history gave no finding from the new rule (`real.txt`)
LINE 4: PASS - the draft push was refused with a key removed in a later commit, and the remote kept only main (`push.txt`); 0 files outside the repository held the value (`whole.txt`); the test that no connection is opened passes
LINE 5: PASS - real Biome and our own rules both reported the planted code with the accepted forms in the message (`whole.txt`); the found, not-found and accepted-form tests pass, including `new URL("/login", request.url)`, and these rules are unchanged since the last judged commit
LINE 6: PASS - with packages untouched nothing was asked; adding another package gave "0 found, 4 known before this ticket" and passed; a newly brought hole stopped the ticket (`e2e.txt`, `whole.txt`)
LINE 7: PASS - the allow file is read from the base branch and is on the protected list; the test in which an agent adds its own line ends blocked, and the owner's line on the base branch works (`tests.txt`)
LINE 8: PASS - with the registry unreachable the real check answered "Security checks could not run: packages: npm audit gave no answer" and blocked (`e2e.txt`)
LINE 9: PASS - I measured 0.5 to 3.5 seconds for all three on the example project, far under a minute (`e2e.txt`, `whole.txt`); the report gives 984-1205 ms
LINE 10: PASS - the function behind the `security` command gave 0, 0 and 0 on Achentic itself and only numbers on the example project (`e2e.txt`); the test shows a private file readable by the owner only
POINT 1: PASS - all ten lines hold, with the proof above
POINT 2: PASS - quick gates, private-names, 235 of 235 covering tests and 41 of 41 flows pass; a harmless change still passes (`e2e.txt`)
POINT 3: PASS - 18 kinds of hostile line up to 400 KB each took under 0.6 seconds, and time grew about in step with size (`speed.txt`); no run crashed or got stuck
POINT 4: PASS - the three check lists are one, `command()` and `check()` are one function, the separate key patterns named in the report are gone, and the unused-code gate passes
POINT 5: PASS - plain Node, no new package, no comments, no gate or protected file changed, and no outside text glued into a command
POINT 6: PASS - the report's claims match what I saw, including times, counts and its "Not verified" list; my larger sample is in note 2
ATTACKS: on throwaway copies I tried a key in a page, in a commit message and in a commit deleted later, code built from input, a package with known holes, an unreachable registry and very long hostile lines; each was stopped or handled and no key value was shown. Sign-in and other people's data do not fit, because the change adds no page or address.
DECIDED: Every ticket of every project is now checked for keys, unsafe code and packages with known holes before it can merge.
DECIDED: A key is stopped before anything is sent to GitHub, and only its kind and place are shown.
DECIDED: A false alarm can only be allowed by you, and 2 more forms for a later ticket are in the private file.
VERDICT: PASS
