// Golden tests for the guard hook. Run: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const HOOK = path.join(here, '..', 'scripts', 'guard.mjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-test-'));

const BIG = path.join(TMP, 'big.txt');
fs.writeFileSync(BIG, 'x'.repeat(100 * 1024)); // 100 KB
const SMALL = path.join(TMP, 'small.txt');
fs.writeFileSync(SMALL, 'tiny');

function run(toolName, toolInput, env = {}) {
  const out = execFileSync('node', [HOOK], {
    input: JSON.stringify({ tool_name: toolName, tool_input: toolInput }),
    env: { ...process.env, CLAUDE_CONFIG_DIR: TMP, GUARD_LOG: path.join(TMP, 'e.jsonl'), ...env },
    encoding: 'utf8',
  }).trim();
  return out ? JSON.parse(out).hookSpecificOutput.additionalContext : null;
}

test('big Read without range → advisory', () => {
  assert.match(run('Read', { file_path: BIG }), /no limit\/offset/);
});

test('big Read WITH limit → silent', () => {
  assert.equal(run('Read', { file_path: BIG, limit: 100 }), null);
});

test('small Read → silent', () => {
  assert.equal(run('Read', { file_path: SMALL }), null);
});

test('missing file → silent', () => {
  assert.equal(run('Read', { file_path: path.join(TMP, 'nope.txt') }), null);
});

test('Edit CLAUDE.md → cache-bust advisory', () => {
  assert.match(run('Edit', { file_path: '/some/project/CLAUDE.md' }), /prompt-cache/);
});

test('Write .claude/settings.json → cache-bust advisory', () => {
  assert.match(run('Write', { file_path: '/p/.claude/settings.json' }), /prompt-cache/);
});

test('Edit ordinary source file → silent', () => {
  assert.equal(run('Edit', { file_path: '/p/src/app.ts' }), null);
});

test('GUARD_DISABLE=1 → no-op', () => {
  assert.equal(run('Read', { file_path: BIG }, { GUARD_DISABLE: '1' }), null);
});

test('events are logged', () => {
  const log = fs.readFileSync(path.join(TMP, 'e.jsonl'), 'utf8').trim().split('\n');
  assert.ok(log.length >= 3);
  assert.ok(log.some((l) => JSON.parse(l).kind === 'read-range'));
  assert.ok(log.some((l) => JSON.parse(l).kind === 'cache-bust'));
});
