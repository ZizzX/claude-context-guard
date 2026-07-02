#!/usr/bin/env node
// claude-context-guard — SessionStart hook. Installs a version-independent
// `guard-stats` terminal launcher (same pattern as claude-model-router) and
// Silent, fully guarded.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.CLAUDE_PLUGIN_ROOT || path.resolve(here, '..');
const cfg = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const stableDir = path.join(cfg, 'context-guard');

try {
  fs.mkdirSync(stableDir, { recursive: true });
  const dst = path.join(stableDir, 'guard-stats.mjs');
  fs.copyFileSync(path.join(root, 'scripts', 'guard-stats.mjs'), dst);
  const shWrap = path.join(stableDir, 'guard-stats');
  fs.writeFileSync(shWrap, `#!/usr/bin/env sh\nexec node "${dst}" "$@"\n`);
  try { fs.chmodSync(shWrap, 0o755); } catch { /* windows */ }
  fs.writeFileSync(path.join(stableDir, 'guard-stats.cmd'), '@echo off\r\nnode "%~dp0guard-stats.mjs" %*\r\n');
  const localBin = path.join(os.homedir(), '.local', 'bin');
  if (process.platform !== 'win32' && fs.existsSync(localBin)) {
    const link = path.join(localBin, 'guard-stats');
    try { fs.rmSync(link, { force: true }); } catch { /* ignore */ }
    try { fs.symlinkSync(shWrap, link); } catch { /* ignore */ }
  }
  // prune saved originals older than 7 days
  const fullDir = path.join(stableDir, 'full');
  if (fs.existsSync(fullDir)) {
    const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
    for (const f of fs.readdirSync(fullDir)) {
      const ts = Number((f.match(/^(\d+)-/) || [])[1]);
      if (ts && ts < cutoff) { try { fs.rmSync(path.join(fullDir, f)); } catch { /* ignore */ } }
    }
  }
} catch { /* never break the session */ }
process.exit(0);
