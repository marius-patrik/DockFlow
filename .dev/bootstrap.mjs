#!/usr/bin/env node
// Materialize generated config files from repo.dfconfig.
//
// repo.dfconfig is the only canonical config definition. The files it
// declares under repo.environment.native_files are projections: they are
// gitignored, never committed, and carry no seal/header comments. Run this
// once after cloning (and whenever repo.dfconfig changes), before
// `bun install`:
//
//   node .dev/bootstrap.mjs           write the projections
//   node .dev/bootstrap.mjs --check   fail if a projection is missing/stale
//
// DarkFactory's `df ci native-config --write` does the same thing with the
// full inventory/drift gate; this script exists so a fresh clone and the
// committed release workflows can materialize without a df binary for the
// host platform. Rendering is deliberately trivial and identical in both:
// json = JSON.stringify(content, null, 2) + newline, text = verbatim.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const config = JSON.parse(readFileSync(join(root, 'repo.dfconfig'), 'utf8'));
const files = config.repo.environment.native_files;

let tracked = new Set();
try {
  tracked = new Set(
    execFileSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8' })
      .split('\0')
      .filter(Boolean),
  );
} catch {
  // Not a git checkout: materialize anyway, tracked-file guard unavailable.
}

let failures = 0;
for (const [path, declaration] of Object.entries(files)) {
  if (tracked.has(path)) {
    console.error(
      `bootstrap: ${path} is generated from repo.dfconfig but tracked in git; remove it from the repo`,
    );
    failures++;
    continue;
  }
  const expected =
    declaration.format === 'json'
      ? JSON.stringify(declaration.content, null, 2) + '\n'
      : declaration.content;
  if (typeof expected !== 'string') {
    console.error(`bootstrap: ${path} has unsupported format ${declaration.format}`);
    failures++;
    continue;
  }
  const target = join(root, path);
  const current = existsSync(target) ? readFileSync(target, 'utf8') : null;
  if (current === expected) continue;
  if (check) {
    console.error(
      `bootstrap: ${path} is ${current === null ? 'missing' : 'stale'}; run node .dev/bootstrap.mjs`,
    );
    failures++;
    continue;
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, expected);
  if (declaration.mode === '100755' && process.platform !== 'win32') chmodSync(target, 0o755);
}
if (failures > 0) process.exit(1);
if (!check)
  console.log(
    `bootstrap: materialized ${Object.keys(files).length} generated files from repo.dfconfig`,
  );
