# Set up a Windows PC

Achentic does not run on Windows itself. It runs inside WSL 2, the Linux that ships with Windows, and from there it can start Windows programs such as Unreal Engine and Blender. This page is the Windows version of [SETUP.md](SETUP.md) level 1. **You** means the person; **Claude** means Claude Code running inside WSL.

## Why not Windows itself

| Part | On Windows itself | In WSL 2 |
|---|---|---|
| `setup/*.sh`, `scripts/gates.sh`, the preview command (`sh -c`) | No `sh` unless Git Bash is installed, and then only partly | Works |
| `ACHENTIC_SANDBOX=1` | Claude Code has no Bash sandbox on Windows, and Achentic sets `failIfUnavailable`, so every run fails | Works once `bubblewrap` and `socat` are installed |
| Stopping an agent that runs too long (`orchestrator/lib/proc.mjs`, `mission-control/lib/preview.mjs`) | Kills by process group, which Windows does not have. Timed-out agents and previews would be left running | Works |
| Tools the agents are allowed (`lsof`, `pgrep`, `kill`, `grep`, `cat`) | Missing | Works |
| Orchestrator, mission control, sensors, intake (plain Node) | Mostly fine | Works; this is what CI runs on Ubuntu |
| Scheduled jobs and the agent user (`install-launchd.sh`, `setup/agent-user/`) | macOS only | macOS only. Level 2 on Linux would need systemd timers, which nobody has written |

## Level 1 on Windows

| # | Who | Step |
|---|---|---|
| 1 | You | PowerShell as administrator: `wsl --install -d Ubuntu-24.04`, restart if asked, then pick a Linux user name and password |
| 2 | You | In the Ubuntu terminal: `sudo apt update && sudo apt install -y git curl bubblewrap socat lsof` |
| 3 | You | Node 22: `curl -fsSL https://deb.nodesource.com/setup_22.x \| sudo -E bash - && sudo apt install -y nodejs` |
| 4 | You | Chrome for the browser checks: `curl -fsSLO https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb && sudo apt install -y ./google-chrome-stable_current_amd64.deb` |
| 5 | You | Claude Code: `curl -fsSL https://claude.ai/install.sh \| bash`, open a new terminal, `claude auth login` with the personal account |
| 6 | You | `git config --global user.name '<name>'` and `user.email`, then sign git in to GitHub (`sudo apt install gh && gh auth login`) |
| 7 | You | `mkdir -p ~/work && cd ~/work && git clone https://github.com/Chenophobia/Achentic.git` |
| 8 | Claude | `cd ~/work/Achentic && claude`, then say "set this machine up". From here it is SETUP.md level 1 from step 1 |

Keep Achentic and web projects in the Linux home (`~/work`), not under `/mnt/c`. On a Windows drive git and npm are several times slower and file modes are lost.

If `ACHENTIC_SANDBOX=1` runs fail on Ubuntu 24.04 with a bubblewrap permission error, Ubuntu's AppArmor is blocking it. The fix is in Claude Code's sandbox troubleshooting page under "Add an AppArmor profile for bubblewrap"; it is a `sudo` step, so yours.

Mission control started in WSL (`node mission-control/server.mjs`) opens in the Windows browser at http://localhost:4400.

## Driving Unreal Engine and Blender

Nothing in this repository does this yet: the template and its gates are for TypeScript web apps. What follows is the shape a game project would take, and none of it has been run.

- Unreal and Blender are installed on Windows, by you: Epic Games Launcher and an engine version, Visual Studio 2022 with "Game development with C++", Blender.
- The game repository lives on a Windows drive, such as `C:\Dev\<game>`, because Unreal has to open it. WSL sees it as `/mnt/c/Dev/<game>`, and that is the `--repo` the orchestrator gets. Unreal's binary assets need Git LFS.
- WSL can start Windows programs directly. The agents are allowed `sh scripts/*`, so each engine action is a small script in the game repository:

| Script | What it runs |
|---|---|
| `scripts/ue-build.sh` | `Engine/Build/BatchFiles/Build.bat <Game>Editor Win64 Development <project>.uproject` |
| `scripts/ue-test.sh` | `UnrealEditor-Cmd.exe <project>.uproject -ExecCmds="Automation RunTests <filter>; Quit" -unattended -nullrhi -nosplash -log` |
| `scripts/ue-python.sh <file>` | `UnrealEditor-Cmd.exe <project>.uproject -run=pythonscript -script=<file>`, for creating and editing assets and levels |
| `scripts/ue-package.sh` | `RunUAT.bat BuildCookRun -project=<project>.uproject -platform=Win64 -build -cook -stage -pak -archive` |
| `scripts/blender.sh <file>` | `blender.exe --background --python <file>`, exporting FBX or glTF into the project |

- Paths handed to a Windows program must be Windows paths: `wslpath -w <path>`.
- `scripts/gates.sh` in a game repository is its own: compile, the automation tests, a check that the level loads. `ACHENTIC_GATES` already lets a project name another gates command.
- Run game projects without `ACHENTIC_SANDBOX=1` until someone has tested it: the sandbox confines Linux commands to the repository, and whether a Windows program started through it works at all is unknown.
- What stays yours: judging how the game looks and feels, polished art and animation, and anything in Blueprints, which are binary files an agent cannot read or review.

## Not checked

Nothing on this page was run on a Windows machine. The doctor was run on Ubuntu 24.04 outside WSL; its WSL branch (the WSL 1 and Windows-drive warnings) and its Git Bash refusal were not run. The sandbox under WSL 2, the AppArmor note, and every Unreal and Blender command come from their documentation.
