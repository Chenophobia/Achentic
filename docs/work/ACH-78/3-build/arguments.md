# What each agent was started with (fake Claude, one arena ticket), before (57e5ef0) and after

## routing call

Before:
```
--model sonnet
--effort -, CLAUDE_CODE_EFFORT_LEVEL=low
--permission-mode default
--max-budget-usd 3
--tools -
--allowedTools Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *), WebSearch, WebFetch
--strict-mcp-config no
--agents -
```
After:
```
--model sonnet
--effort low, CLAUDE_CODE_EFFORT_LEVEL=low
--permission-mode default
--max-budget-usd 3
--tools Read, Glob, Grep, Bash, WebSearch, WebFetch
--allowedTools Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *), WebSearch, WebFetch
--strict-mcp-config yes
--agents -
```

## researcher

Before:
```
--model sonnet
--effort -, CLAUDE_CODE_EFFORT_LEVEL=medium
--permission-mode default
--max-budget-usd 3
--tools -
--allowedTools Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *), WebSearch, WebFetch
--strict-mcp-config no
--agents -
```
After:
```
--model opus
--effort medium, CLAUDE_CODE_EFFORT_LEVEL=medium
--permission-mode default
--max-budget-usd 8
--tools Read, Glob, Grep, Bash, WebSearch, WebFetch
--allowedTools Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *), WebSearch, WebFetch
--strict-mcp-config yes
--agents -
```

## researcher critique

Before:
```
--model sonnet
--effort -, CLAUDE_CODE_EFFORT_LEVEL=medium
--permission-mode default
--max-budget-usd 3
--tools -
--allowedTools Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *), WebSearch, WebFetch
--strict-mcp-config no
--agents -
```
After:
```
--model opus
--effort medium, CLAUDE_CODE_EFFORT_LEVEL=medium
--permission-mode default
--max-budget-usd 8
--tools Read, Glob, Grep, Bash, WebSearch, WebFetch
--allowedTools Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *), WebSearch, WebFetch
--strict-mcp-config yes
--agents -
```

## arena judge

Before:
```
--model opus
--effort -, CLAUDE_CODE_EFFORT_LEVEL=xhigh
--permission-mode default
--max-budget-usd 8
--tools -
--allowedTools Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *), WebSearch, WebFetch
--strict-mcp-config no
--agents -
```
After:
```
--model opus
--effort xhigh, CLAUDE_CODE_EFFORT_LEVEL=xhigh
--permission-mode default
--max-budget-usd 8
--tools Read, Glob, Grep, Bash, WebSearch, WebFetch
--allowedTools Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *), WebSearch, WebFetch
--strict-mcp-config yes
--agents -
```

## builder

Before:
```
--model sonnet
--effort -, CLAUDE_CODE_EFFORT_LEVEL=medium
--permission-mode acceptEdits
--max-budget-usd 25
--tools -
--allowedTools Bash(node *), Bash(npm *), Bash(npx *), Bash(curl *), Bash(sh scripts/*), Bash(PORT=* node *), Bash(PORT=* npm *), Bash(lsof *), Bash(pgrep *), Bash(kill *), Bash(sleep *), Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git *)
--strict-mcp-config no
--agents -
```
After:
```
--model sonnet
--effort medium, CLAUDE_CODE_EFFORT_LEVEL=
--permission-mode acceptEdits
--max-budget-usd 25
--tools Read, Write, Edit, NotebookEdit, Glob, Grep, Agent, Skill, TodoWrite, TaskCreate, TaskGet, TaskList, TaskUpdate, TaskOutput, TaskStop, Monitor, ToolSearch, Bash
--allowedTools Bash(node *), Bash(npm *), Bash(npx *), Bash(curl *), Bash(sh scripts/*), Bash(PORT=* node *), Bash(PORT=* npm *), Bash(lsof *), Bash(pgrep *), Bash(kill *), Bash(sleep *), Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git *)
--strict-mcp-config yes
--agents searcher (haiku, low; Read, Glob, Grep); coder (sonnet, low; Read, Write, Edit, Glob, Grep, Bash)
```

## docs writer

Before:
```
--model sonnet
--effort -, CLAUDE_CODE_EFFORT_LEVEL=medium
--permission-mode acceptEdits
--max-budget-usd 5
--tools -
--allowedTools Bash(node *), Bash(npm *), Bash(npx *), Bash(curl *), Bash(sh scripts/*), Bash(PORT=* node *), Bash(PORT=* npm *), Bash(lsof *), Bash(pgrep *), Bash(kill *), Bash(sleep *), Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git add *), Bash(git mv *), Bash(git rm *), Bash(git commit *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *)
--strict-mcp-config no
--agents -
```
After:
```
--model sonnet
--effort low, CLAUDE_CODE_EFFORT_LEVEL=low
--permission-mode acceptEdits
--max-budget-usd 5
--tools Read, Write, Edit, Glob, Grep, TodoWrite, Bash
--allowedTools Bash(node *), Bash(npm *), Bash(npx *), Bash(curl *), Bash(sh scripts/*), Bash(PORT=* node *), Bash(PORT=* npm *), Bash(lsof *), Bash(pgrep *), Bash(kill *), Bash(sleep *), Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git add *), Bash(git mv *), Bash(git rm *), Bash(git commit *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *)
--strict-mcp-config yes
--agents -
```

## judge

Before:
```
--model opus
--effort -, CLAUDE_CODE_EFFORT_LEVEL=medium
--permission-mode default
--max-budget-usd 8
--tools -
--allowedTools Bash(node *), Bash(npm *), Bash(npx *), Bash(curl *), Bash(sh scripts/*), Bash(PORT=* node *), Bash(PORT=* npm *), Bash(lsof *), Bash(pgrep *), Bash(kill *), Bash(sleep *), Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *)
--strict-mcp-config no
--agents -
```
After:
```
--model opus
--effort medium, CLAUDE_CODE_EFFORT_LEVEL=medium
--permission-mode default
--max-budget-usd 8
--tools Read, Glob, Grep, Agent, Skill, TodoWrite, TaskCreate, TaskGet, TaskList, TaskUpdate, TaskOutput, TaskStop, Monitor, ToolSearch, Bash
--allowedTools Bash(node *), Bash(npm *), Bash(npx *), Bash(curl *), Bash(sh scripts/*), Bash(PORT=* node *), Bash(PORT=* npm *), Bash(lsof *), Bash(pgrep *), Bash(kill *), Bash(sleep *), Bash(cat *), Bash(ls *), Bash(grep *), Bash(wc *), Bash(diff *), Bash(git diff *), Bash(git log *), Bash(git show *), Bash(git status *)
--strict-mcp-config yes
--agents -
```
