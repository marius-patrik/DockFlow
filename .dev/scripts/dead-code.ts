/**
 * Dead-code zero gate: any knip dead file/dep/export fails
 * (2026-12-29: no ratchets/baselines, CI requires zero). Single source
 * of truth — `.dev/scripts/verify.ts` and the CI "Dead code" job both run
 * this file, so local and CI results match.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../..');
// Spawn knip's JS entry with this Bun executable: node_modules/.bin/knip
// is a POSIX symlink and does not exist on Windows (bun install creates
// .exe shims there), which made the gate report "knip missing" on the
// Windows desktop runner while passing on Linux.
const knip = path.join(root, 'node_modules/knip/bin/knip.js');

if (!existsSync(knip)) {
  console.error('dead code (knip): knip missing');
  process.exit(1);
}

const proc = Bun.spawn([process.execPath, knip, '--no-progress', '--reporter', 'json'], {
  cwd: root,
  stdout: 'pipe',
  stderr: 'pipe',
});
const [out, err] = await Promise.all([
  new Response(proc.stdout).text(),
  new Response(proc.stderr).text(),
  proc.exited,
]);

try {
  const current: string[] = [];
  for (const issue of JSON.parse(out).issues ?? []) {
    for (const k of ['files', 'exports', 'types', 'dependencies', 'devDependencies']) {
      for (const e of issue[k] ?? []) current.push(`${k}:${issue.file}:${e.name ?? ''}`);
    }
  }
  if (current.length) {
    console.error(`dead code (knip): ${current.length} item(s) (must be 0)`);
    for (const f of current) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log('dead code (knip): 0 items');
} catch (e) {
  console.error(`dead code (knip): knip output unparseable: ${String(e)}`);
  if (err.trim()) console.error(err.trim().split('\n').slice(-10).join('\n'));
  process.exit(1);
}
