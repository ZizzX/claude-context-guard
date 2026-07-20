# claude-context-guard

Advisory guards for Claude Code context hygiene. Two silent context-killers get flagged the moment they're about to happen — **advisory only, never blocks**:

1. **Read-range guard** — a `Read` of a large file (default > 48 KB) with no `limit`/`offset` gets a nudge: *grep first, then read the relevant range*. A whole-file read of a 100 KB file is ~29k tokens that stay in context and are re-sent on **every subsequent turn**.
2. **Cache-bust guard** — an `Edit`/`Write` touching prompt-prefix files mid-session (`CLAUDE.md`, `AGENTS.md`, `.claude/settings.json`, `.mcp.json`, agent definitions) gets a warning: this shifts the stable prefix and forces a **full prompt-cache re-write** on the next request. If the edit can wait, do it at the end of the session or right before `/clear`.

> **Runtime: Node.js** (already required by Claude Code) — macOS, Linux, native Windows.

## Report

```bash
guard-stats                                  # if ~/.local/bin is on PATH (auto-symlinked)
node ~/.claude/context-guard/guard-stats.mjs # always works
```

Shows how often each guard fired and the top flagged files.

## Install

```
/plugin marketplace add ZizzX/claude-context-guard
/plugin install context-guard@claude-context-guard
```

Restart Claude Code (or start a new session) — hooks are snapshotted at session start.
No further setup: the guards are fully passive, they fire on their own when a risky
`Read`/`Edit`/`Write` is about to happen.

## Update

```
/plugin marketplace update claude-context-guard
```

then restart Claude Code (or start a new session) so the updated hooks are picked up.
To remove: `/plugin uninstall context-guard@claude-context-guard`.

## Tuning (env vars)

| Var | Default | Meaning |
|---|---|---|
| `GUARD_READ_KB` | `48` | Read-size threshold for the range advisory |
| `GUARD_DISABLE` | — | `1` → no-op |

## Companions

- [claude-model-router](https://github.com/ZizzX/claude-model-router) — routes subagent work to cheaper models, reports real per-model spend.
- [claude-output-trim](https://github.com/ZizzX/claude-output-trim) — losslessly shrinks oversized tool outputs.
- [claude-image-offload](https://github.com/ZizzX/claude-image-offload) — keeps images out of the main context (vision subagent + persistent text handoff).

The quartet covers the four token leaks: model price (router), output bloat (trim), context habits (guard), image cache-busts (image-offload).
