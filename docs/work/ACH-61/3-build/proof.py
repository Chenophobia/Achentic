import os
import re
import shutil
import subprocess
import sys

which, clone = sys.argv[1], sys.argv[2]

shim = os.path.join(os.environ["TMPDIR"], "slow-git-" + which)
os.makedirs(shim, exist_ok=True)
with open(os.path.join(shim, "git"), "w") as f:
    f.write('#!/bin/sh\nsleep 0.15\nexec %s "$@"\n' % shutil.which("git"))
os.chmod(os.path.join(shim, "git"), 0o755)

PIPE = "orchestrator/lib/pipeline.mjs"
ARENA = "orchestrator/lib/arena.mjs"
FAKE = "orchestrator/test/fake-claude.mjs"
SHIP = "orchestrator/test/ship.test.mjs"

watch = [(PIPE, "function watchMerging(config, state, fillOnce) {\n", "function watchMerging(config, state, fillOnce) {\n  return async () => {};\n")]
catch_up = [(PIPE, '  if (contains(local.tree, local.base, "HEAD")) return result;\n', "  return result;\n")]
refill = [(PIPE, "      pool.delete(id);\n      await fillOnce();\n", "      pool.delete(id);\n")]
drain = [(PIPE, "  return ticker(() => config.poolPollMs ?? 60_000, fillOnce);\n", "  return async () => {};\n")]
landing = [(PIPE, "      const { id, result } = await Promise.race(waiting.values());\n", "      await Promise.all(waiting.values());\n      const { id, result } = await Promise.race(waiting.values());\n")]
serial = [
    (ARENA, "  return Promise.all(\n    entries.map(async (entry) => {\n", "  let previous = Promise.resolve();\n  return Promise.all(\n    entries.map((entry) => previous = previous.then(async () => {\n"),
    (ARENA, "      return { ...entry, result };\n    }),\n", "      return { ...entry, result };\n    })),\n"),
]
no_watch = [(PIPE, "const watching = line !== undefined ? watchRequests(config, state, job, tag, line, controller.signal) : undefined;", "const watching = undefined;")]
no_limit = [(PIPE, "const outcome = await runLine(config, asked, signal);", "const outcome = await runLine({ ...config, gatesTimeoutMs: 60_000 }, asked, signal);")]
no_abort = [(PIPE, "const outcome = await runLine(config, asked, signal);", "const outcome = await runLine(config, asked);")]

slow_poll = [(PIPE, "const REQUEST_POLL_MS = 300;", "const REQUEST_POLL_MS = 2000;")]
late_researcher = [(FAKE, 'const matched = plan.find', 'if (prompt.includes("lens is Scalability")) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);\nconst matched = plan.find')]
late_change = [(SHIP, '"the third build");\n', '"the third build");\n    await new Promise((resolve) => setTimeout(resolve, 3000));\n')]

tests = [
    ("ship", "a failed check and a closed pull request", watch, "git"),
    ("ship", "while another ticket's build still runs in its own worktree", watch, "git"),
    ("ship", "a ticket whose dependency merges while a second", watch, "git"),
    ("parallel", "with auto-merge, the second ticket is brought up to date", catch_up, "git"),
    ("parallel", "a ticket that conflicts with one merged before it", catch_up, "git"),
    ("parallel", "two changelog lines at one place", catch_up, "git"),
    ("parallel", "a ticket sent back for conflicting with the base", catch_up, "git"),
    ("parallel", "a clean merge that breaks the gates", catch_up, "git"),
    ("parallel", "a free place is filled at once", refill, "git"),
    ("parallel", "the inbox is drained", drain, "git"),
    ("parallel", "a ticket that passes merges into the base while", landing, "git"),
    ("parallel", "a ticket that starts in the middle of a run", refill, "git"),
    ("arena", "researchers of one round run at the same time", serial, late_researcher),
    ("check-request", "a check requested while the builder works", no_watch, slow_poll),
    ("check-request", "a requested check that outlasts the time limit", no_limit, slow_poll),
    ("check-request", "when the builder ends while its requested check", no_abort, slow_poll),
]


def run(name, title, edits, env):
    saved = {}
    try:
        for path, old, new in edits:
            full = os.path.join(clone, path)
            text = open(full).read()
            saved.setdefault(full, text)
            assert text.count(old) == 1, (path, old, text.count(old))
            open(full, "w").write(text.replace(old, new))
        out = subprocess.run(
            ["node", "--test", "--test-reporter=spec", "--test-name-pattern=^" + re.escape(title).replace("\\ ", " ").replace("\\-", "-").replace("\\'", "'"), "orchestrator/test/%s.test.mjs" % name],
            cwd=clone, env=env, capture_output=True, text=True, timeout=300,
        ).stdout
    finally:
        for full, text in saved.items():
            open(full, "w").write(text)
    ran = re.search(r"^ℹ tests (\d+)", out, re.M)
    assert ran and ran.group(1) == "1", (title, out[-2000:])
    if re.search(r"^ℹ pass 1$", out, re.M):
        return "passed"
    said = re.search(r"(AssertionError[^\n]*|Error: [^\n]*)\n?((?:[ \t]*[+\-'\"][^\n]*\n|[ \t]*\n){0,5})", out.split("failing tests:")[-1])
    return "FAILED  " + " | ".join(line.strip() for line in (said.group(0) if said else out[-300:]).splitlines() if line.strip())[:220]


slow_first = [(FAKE, 'const matched = plan.find', 'if (branch === "agent/T-1") Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);\nconst matched = plan.find')]
late_look = [(PIPE, "  return ticker(() => config.poolPollMs ?? 60_000, fillOnce);\n", "  return ticker(() => (config.poolPollMs ?? 60_000) * 40, fillOnce);\n")]

slow = dict(os.environ, PATH=shim + os.pathsep + os.environ["PATH"])
if sys.argv[3:] == ["ordering"]:
    for name, title, off, forced in tests:
        if name != "parallel":
            continue
        inbox = title == "the inbox is drained"
        label = "late periodic look" if inbox else "slow first ticket"
        print("%s: %s\n  %s, %s: %s" % (name, title, which, label, run(name, title, late_look if inbox else slow_first, dict(os.environ))), flush=True)
    print("done", flush=True)
    sys.exit()
for name, title, off, forced in tests:
    if sys.argv[3:] and name not in sys.argv[3:]:
        continue
    print("%s: %s" % (name, title), flush=True)
    print("  %s, behaviour off:   %s" % (which, run(name, title, off, dict(os.environ))), flush=True)
    if forced == "git":
        print("  %s, slow git:        %s" % (which, run(name, title, [], slow)), flush=True)
    else:
        label = "late researcher" if forced is late_researcher else "slow request poll"
        print("  %s, %s: %s" % (which, label, run(name, title, forced, dict(os.environ))), flush=True)
    if which == "after" and title.startswith("a failed check and a closed"):
        print("  after, change comes late: %s" % run(name, title, late_change, dict(os.environ)), flush=True)
print("done", flush=True)
