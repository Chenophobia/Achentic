# The wall names the exact model every role ran on

Short name: Exact models
In one sentence: Every role on a ticket shows the exact model it ran on, such as Sonnet 5.6, so the owner can see that the builds use the newest models.
Version: minor
Preview: /#learn-japanese/LJA-1

## Goal
The owner asked on 2026-12-23 that tickets are built with the newest models, and looked at a ticket on the wall to see which model was building it. For a role that is working the wall shows the exact model, read from its session. For a run that has finished it shows only the short name Achentic asked for, "sonnet" or "opus", and that says nothing: for weeks "sonnet" had meant a model two releases old while the owner assumed the newest. After this ticket every run on a ticket, working or finished, shows the model it was really billed on, and the status output and the setup guide say which models the short names mean on a machine.

## Done-check (must be able to pass or fail)
1. A run record keeps the exact models of the run next to the name that was asked for: the model names from the Claude program's own output for that run, the one with the largest cost first. This holds for every role that is recorded: builder, continued builder, reviewer, documentation writer, researcher and judge. A test with a made-up output that holds two models, a builder's and a helper's, fails before the change and passes after.
2. In a ticket's pop-up every run shows its exact model in words the owner reads, in the list of who worked on it and in the run rows of the phase story: "Sonnet 5.6", "Opus 5.6", "Opus 4.8". A second model of the same run is named after it as the helpers' model. A large-context marker in a name does not make a second model. A name the page does not know is shown as it is.
3. For a run recorded before this change, mission control reads the exact models from that run's saved output in the project's folder (`logs/<ID>-<role>-<attempt>.json`) when the record has none. A run without a saved output shows the asked name, as today. Tests cover both.
4. A role that is working shows its exact model as today, written the same way as in item 2.
5. `setup/status.sh` prints, for each project, the exact model of its last builder run and of its last reviewer run, and once the version of the Claude program that the builds start.
6. The setup guide says in its part about the machine's settings: that `ANTHROPIC_DEFAULT_SONNET_MODEL` and `ANTHROPIC_DEFAULT_OPUS_MODEL` in the machine's settings file decide which models "sonnet" and "opus" mean for every role and every helper; that a run reads its settings once, when it starts; that a Claude program installed with Homebrew does not update itself, so without the two settings the short names keep meaning the models of the day it was installed; and the per-role settings (`ACHENTIC_BUILDER_MODEL`, `ACHENTIC_VERIFIER_MODEL`, `ACHENTIC_DOCS_MODEL`, `ACHENTIC_ARENA_MODEL`, `ACHENTIC_JUDGE_MODEL`, `ACHENTIC_ROUTER_MODEL`) with what each falls back to.
7. The flow `ticket-popup`, or a flow beside it, opens a finished ticket on the made-up home whose builder run was billed on two models and finds both names in the pop-up, at a computer size and at a phone size, with a screenshot of each. The whole check stays under ten minutes.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The new tests' output before and after.
- The two screenshots of item 7.

## Known
- Measured on 2026-12-23 from the saved outputs of the last 60 runs of two projects: builders and documentation writers were billed on `claude-sonnet-5`, reviewers on `claude-opus-4-8`, and about one builder run in ten also on `claude-opus-4-8[1m]`, which is a helper the builder started. The run records of the same runs say only `sonnet` and `opus`.
- The saved output of a run is one JSON object. Its `modelUsage` is an object keyed by the exact model name, each with `costUSD`.
- Records are written by `record` in `orchestrator/lib/pipeline.mjs`, `orchestrator/lib/arena.mjs` and `orchestrator/lib/docs.mjs`, through `recordRun` in `orchestrator/lib/state.mjs`.
- The page writes `run.model` in the run rows of `mission-control/public/index.html`; `mission-control/lib/crew.mjs` takes `run.model` for a finished run and the session's first model for a working one.
- The defaults are in `orchestrator/orchestrator.mjs`: the builder asks for `sonnet`, the reviewer for `opus`, and the other roles fall back to one of the two. They stay short names. On the owner's machine both short names were set to the 5.6 models on 2026-12-23 through the two settings of item 6, and a test call for a builder, a reviewer and a helper each ran on 5.6.
- ACH-29 and ACH-44 change the same pop-up. Where lines clash, their layout wins and this ticket only adds the model's name to it. If the ticket that rewrites the guides has merged, item 6 goes into its version of the setup guide.


## Added 2026-12-23: The newest models are the default wherever Achentic runs

### Goal
Added on 2026-12-23, an hour after this ticket was filed. The owner's machine now has the two settings that make "sonnet" and "opus" mean the 5.6 models, but they live only in that machine's settings file. The owner wants Achentic to know its rules wherever it runs. It is the same result as this ticket: tickets are built with the newest models, and the wall shows it.

### Done-check (must be able to pass or fail)
A. With no model setting on the machine, every Claude program the orchestrator starts gets `ANTHROPIC_DEFAULT_SONNET_MODEL=claude-sonnet-5-6` and `ANTHROPIC_DEFAULT_OPUS_MODEL=claude-opus-5-6` in its environment: builder, continued builder, reviewer, documentation writer, researcher, judge and router. So the short names, and every helper a role starts, run on the 5.6 models whatever the installed Claude program's own short names mean. The two model names stand in one place in the code. A test fails before the change and passes after.
B. A machine that sets one of the two variables itself keeps its own value for that one. A test covers it.
C. The roles' own defaults stay the short names `sonnet` and `opus`, and the per-role settings still win over them.
D. The setup guide says where the two names stand in the code, that a new release of models means changing them there by a ticket, and that a machine needs the two settings only to differ from the repository.
E. The status output of item 5 says for each short name which model it is set to and whether that comes from the repository or from the machine.

### Known
- Tested on 2026-12-23 with the Claude program version 2.1.212, which is older than both models: with the two variables set, `--model sonnet` ran on `claude-sonnet-5-6` and used a tool, `--model opus` ran on `claude-opus-5-6`, and a helper started with the model `opus` ran on `claude-opus-5-6[1m]`. Without them the same program runs `sonnet` on `claude-sonnet-5` and `opus` on `claude-opus-4-8`.
- The environment of a started Claude program is built by `portEnv` in `orchestrator/lib/proc.mjs` and handed over by `claude` in `orchestrator/lib/agents.mjs`.
- The owner's machine keeps its two lines; they say the same as the repository will.
- The standing rule itself ("ticket builds use the newest models") goes into `CLAUDE.md` by its own pull request, since a ticket may not touch that file.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-48`. Do not push.
