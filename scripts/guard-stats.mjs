#!/usr/bin/env node
// claude-context-guard — report. How often each guard fired and roughly what
// following the advice is worth. Env: GUARD_LOG.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const cfg = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const logPath = process.env.GUARD_LOG || path.join(cfg, 'context-guard', 'events.jsonl');

let events = [];
try { events = fs.readFileSync(logPath, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { events = []; }

if (!events.length) {
  console.log('claude-context-guard — no advisories logged yet.');
  console.log('log: ' + logPath);
  process.exit(0);
}

const byKind = {};
const files = {};
for (const e of events) {
  byKind[e.kind] = (byKind[e.kind] || 0) + 1;
  if (e.file) files[e.file] = (files[e.file] || 0) + 1;
}
const padS = (s, n) => ' '.repeat(Math.max(0, n - String(s).length)) + String(s);

const L = [];
L.push('══════ CONTEXT-GUARD SUMMARY ══════');
L.push('  advisories fired   ' + padS(events.length, 8));
L.push('  read-range         ' + padS(byKind['read-range'] || 0, 8) + '   (large whole-file Reads flagged)');
L.push('  cache-bust         ' + padS(byKind['cache-bust'] || 0, 8) + '   (mid-session prompt-prefix edits flagged)');
L.push('');
const top = Object.entries(files).sort((a, b) => b[1] - a[1]).slice(0, 8);
if (top.length) {
  L.push('top flagged files');
  for (const [f, n] of top) L.push('  ' + padS(n, 3) + '×  ' + f);
}
L.push('');
L.push('(Advisory only — savings depend on the advice being followed. A skipped 100 KB');
L.push(' whole-file Read is ~29k tokens that would be re-sent every turn afterwards.)');
console.log(L.join('\n'));
