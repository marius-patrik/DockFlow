/**
 * Dead-code gate: knip vs knip-baseline.json (Patrik 2026-12-27: CI runs
 * typecheck, lint, format and dead-code checks, required on main).
 * Single source of truth — `scripts/verify.ts` and the CI "Dead code"
 * job both run this file, so local and CI results match.
 * Baseline holds intentional exports (shadcn/ui primitives etc.). New dead
 * files/deps/exports beyond baseline fail; fewer warn (shrink the baseline).
 * Exit 1 on new dead code or missing knip/baseline, 0 otherwise.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '..');
const knip = path.join(root, 'node_modules/.bin/knip');
const baselinePath = path.join(root, 'knip-baseline.json');

if (!existsSync(knip) || !existsSync(baselinePath)) {
  console.error('dead code (knip): knip or knip-baseline.json missing');
  process.exit(1);
}

const proc = Bun.spawn([knip, '--no-progress', '--reporter', 'json'], {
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
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as {
    items: string[];
  };
  const known = new Set(baseline.items);
  const current: string[] = [];
  for (const issue of JSON.parse(out).issues ?? []) {
    for (const k of ['files', 'exports', 'types', 'dependencies', 'devDependencies']) {
      for (const e of issue[k] ?? []) current.push(`${k}:${issue.file}:${e.name ?? ''}`);
    }
  }
  const fresh = current.filter((i) => !known.has(i));
  const gone = baseline.items.filter((i) => !current.includes(i));
  if (fresh.length) {
    console.error(`dead code (knip): ${fresh.length} new beyond baseline`);
    for (const f of fresh) console.error(`  ${f}`);
    process.exit(1);
  }
  if (gone.length) {
    console.log(`dead code (knip): ${gone.length} baseline items gone — shrink knip-baseline.json`);
  } else {
    console.log(`dead code (knip): ${current.length} baseline items, no new dead code`);
  }
} catch (e) {
  console.error(`dead code (knip): knip output unparseable: ${String(e)}`);
  if (err.trim()) console.error(err.trim().split('\n').slice(-10).join('\n'));
  process.exit(1);
}
