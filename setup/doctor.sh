#!/bin/sh
set -u

here=$(cd "$(dirname "$0")/.." && pwd)
missing=0

ok() { printf '  ok       %s\n' "$1"; }
need() {
  printf '  MISSING  %s\n           fix: %s\n' "$1" "$2"
  missing=$((missing + 1))
}
warn() { printf '  warn     %s\n           %s\n' "$1" "$2"; }

kernel=$(uname -s)
wsl=0
case "$kernel" in
  Darwin)
    system="$(sw_vers -productName 2>/dev/null) $(sw_vers -productVersion 2>/dev/null)"
    node_fix="$node_fix"
    git_fix="$git_fix"
    chrome_fix="brew install --cask google-chrome"
    ;;
  Linux)
    system=$(sed -n 's/^PRETTY_NAME="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p' /etc/os-release 2>/dev/null)
    if grep -qi microsoft /proc/version 2>/dev/null; then
      wsl=1
      system="${system:-Linux} on WSL"
    fi
    node_fix="install Node 22 from https://nodejs.org/en/download (nvm or NodeSource; the distribution's own package is often older)"
    git_fix="sudo apt install git"
    chrome_fix="curl -fsSLO https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb && sudo apt install ./google-chrome-stable_current_amd64.deb"
    ;;
  MINGW* | MSYS* | CYGWIN*)
    echo "Achentic doctor: this is a Windows shell ($kernel)."
    echo "Achentic does not run on Windows itself: the sandbox, the process handling and these scripts need Linux or macOS."
    echo "Run it inside WSL 2 instead. Steps: setup/WINDOWS.md"
    exit 1
    ;;
  *)
    system=$kernel
    node_fix="install Node 22 from https://nodejs.org/en/download"
    git_fix="install git"
    chrome_fix="install Google Chrome and set CHROME_BIN to its path"
    ;;
esac

echo "Achentic doctor: ${system:-$kernel}, $(uname -m)"
echo
echo "Required to run the loop"

if command -v node >/dev/null 2>&1; then
  if node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 6) ? 0 : 1)'; then
    ok "Node $(node -v)"
  else
    need "Node 22.6 or newer (found $(node -v))" "$node_fix"
  fi
else
  need "Node 22.6 or newer" "$node_fix"
fi

if command -v git >/dev/null 2>&1; then
  ok "git"
else
  need "git" "$git_fix"
fi

if [ -n "$(git config --global user.name 2>/dev/null)" ] && [ -n "$(git config --global user.email 2>/dev/null)" ]; then
  ok "git identity"
else
  need "git identity (the orchestrator commits verdict files)" "git config --global user.name '<name>' && git config --global user.email '<email>'"
fi

if command -v claude >/dev/null 2>&1; then
  ok "Claude Code $(claude --version 2>/dev/null | head -1)"
  if [ -n "${CLAUDE_CODE_OAUTH_TOKEN:-}" ]; then
    ok "Claude login: token from the environment"
  elif claude auth status 2>/dev/null | grep -q '"loggedIn": *true'; then
    plan=$(claude auth status 2>/dev/null | sed -n 's/.*"subscriptionType": *"\([^"]*\)".*/\1/p')
    ok "Claude login: plan ${plan:-unknown}"
    warn "check it is the personal account" "claude auth status   (a work login would bill the wrong organization)"
  else
    need "Claude login" "claude auth login   (a person has to do this; on a server: claude setup-token)"
  fi
else
  need "Claude Code" "see https://code.claude.com/docs for the installer"
fi

if [ -n "${CHROME_BIN:-}" ]; then
  chrome=$CHROME_BIN
elif [ "$kernel" = Darwin ]; then
  chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
else
  chrome=/usr/bin/google-chrome
fi
if [ -x "$chrome" ]; then
  ok "Google Chrome (browser checks)"
else
  need "Google Chrome at $chrome" "$chrome_fix   (or set CHROME_BIN to another Chrome or Chromium)"
fi

if [ "$kernel" = Linux ]; then
  if command -v bwrap >/dev/null 2>&1 && command -v socat >/dev/null 2>&1; then
    ok "bubblewrap and socat (ACHENTIC_SANDBOX=1)"
  else
    need "bubblewrap and socat (ACHENTIC_SANDBOX=1 fails without them)" "sudo apt install bubblewrap socat"
  fi
  for tool in lsof pgrep curl; do
    if command -v "$tool" >/dev/null 2>&1; then
      ok "$tool"
    else
      need "$tool (agents use it to find and stop what they start)" "sudo apt install lsof procps curl"
    fi
  done
fi

if [ "$wsl" -eq 1 ]; then
  if grep -q WSL2 /proc/version 2>/dev/null; then
    ok "WSL 2"
  else
    need "WSL 2 (this looks like WSL 1, where the sandbox does not work)" "in PowerShell: wsl --set-version <distribution> 2"
  fi
  case "$here" in
    /mnt/*) warn "this checkout is on a Windows drive ($here)" "git and npm are slow there and file modes get lost. Clone into the Linux home, such as ~/work. Only a game project that Unreal has to open belongs on a Windows drive." ;;
  esac
fi

if [ -d "$HOME/.claude/plugins/cache/cursor-plugins/pstack" ]; then
  ok "pstack plugin downloaded"
else
  warn "pstack plugin not downloaded yet" "setup/new-project.sh downloads and installs it for each project"
fi

if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
  warn "ANTHROPIC_API_KEY is set in this shell" "headless runs would bill the API instead of the subscription. Unset it."
fi

echo
echo "Needed only for the uptime check and error collection"
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  ok "Docker is running"
else
  warn "Docker is not running" "install OrbStack or Docker Desktop (on WSL: Docker Desktop with WSL integration) when you want those two sensors"
fi

echo
echo "This checkout"
if node --test "$here"/orchestrator/test/*.test.mjs "$here"/sensors/test/*.test.mjs "$here"/intake/test/*.test.mjs "$here"/mission-control/test/*.test.mjs >/dev/null 2>&1; then
  ok "orchestrator and sensor tests pass"
else
  need "orchestrator and sensor tests" "node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs"
fi

echo
if [ "$missing" -eq 0 ]; then
  echo "Ready. Next: sh setup/new-project.sh <name>"
else
  echo "$missing thing(s) missing. Fix them and run this again."
  exit 1
fi
