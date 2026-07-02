#!/usr/bin/env node
// claude-context-guard — PreToolUse advisory hook. Two guards, both ADVISORY
// (never block; worst case = an ignored hint):
//
//   R. READ-RANGE: Read of a large file with no limit/offset → suggest grep
//      first + ranged reads. Whole-file reads of big files are a top silent
//      context eater, and the file body gets re-sent on every later turn.
//
//   C. CACHE-BUST: Edit/Write/MultiEdit touching prompt-prefix files
//      (CLAUDE.md anywhere, ~/.claude/settings.json, .mcp.json, agent defs)
//      → warn that this shifts the stable prefix and forces a full prompt-cache
//      re-write on the next request (expensive on big sessions).
//
// Env: GUARD_READ_KB (default 48), GUARD_DISABLE=1. Logs to events.jsonl.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// Drain stdin BEFORE any early exit (avoid EPIPE on the writer).
let raw = '';
try { raw = fs.readFileSync(0, 'utf8'); } catch { process.exit(0); }
if (process.env.GUARD_DISABLE === '1') process.exit(0);
let input;
try { input = JSON.parse(raw || '{}'); } catch { process.exit(0); }

const tool = String(input.tool_name || '');
const ti = input.tool_input || {};
const READ_KB = Number(process.env.GUARD_READ_KB || 48);

let kind = '';
let advice = '';

if (tool === 'Read') {
  const fp = String(ti.file_path || '');
  const hasRange = ti.limit != null || ti.offset != null;
  if (fp && !hasRange) {
    try {
      const st = fs.statSync(fp);
      if (st.isFile() && st.size > READ_KB * 1024) {
        const kb = Math.round(st.size / 1024);
        const estTok = Math.round(st.size / 3.5 / 1000);
        kind = 'read-range';
        advice = '[context-guard] This Read has no limit/offset and the file is ' + kb + ' KB (~' + estTok +
          'k tokens). It will occupy context for the whole session and be re-sent every turn. ' +
          'Prefer: Grep to locate the relevant part, then Read with offset/limit. ' +
          'Ignore this if you genuinely need the entire file.';
      }
    } catch { /* stat failed — stay silent */ }
  }
} else if (tool === 'Edit' || tool === 'Write' || tool === 'MultiEdit') {
  const fp = String(ti.file_path || '');
  const base = path.basename(fp);
  const cfgDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  const isPrefixFile =
    base === 'CLAUDE.md' || base === 'AGENTS.md' || base === '.mcp.json' ||
    fp === path.join(cfgDir, 'settings.json') ||
    /[\\/]\.claude[\\/]settings(\.local)?\.json$/.test(fp) ||
    /[\\/]\.claude[\\/]agents[\\/][^\\/]+\.md$/.test(fp);
  if (fp && isPrefixFile) {
    kind = 'cache-bust';
    advice = '[context-guard] ' + base + ' feeds the stable prompt prefix. Editing it mid-session shifts the ' +
      'prefix and forces a FULL prompt-cache re-write on the next request (the longer the session, the more ' +
      'expensive). If this edit can wait, do it at the end of the session or right before /clear. ' +
      'Proceed if the user asked for it now.';
  }
}

if (!kind) process.exit(0);

// Log (guarded).
try {
  const cfg = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  const logPath = process.env.GUARD_LOG || path.join(cfg, 'context-guard', 'events.jsonl');
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, JSON.stringify({ ts: new Date().toISOString(), kind, tool, file: String(ti.file_path || '') }) + '\n');
} catch { /* never break the tool call */ }

process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: advice },
}));
process.exit(0);
