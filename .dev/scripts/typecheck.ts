/**
 * Typecheck without the local OOM (2026-12-28, lever C).
 *
 * Full `tsc --noEmit` over src+.dev/scripts+.dev/tests (4,561 TS files at
 * adoption) peaks past the VM's free RAM under parallel agent load
 * and gets OOM-killed, so agents skipped it and CI found the type
 * errors instead. Locally this runs the SAME compiler options
 * (extends tsconfig.json, nothing relaxed) over a partition of the
 * root files, one shard at a time, each incremental
 * (.cache/typecheck/<shard>.tsbuildinfo): peak memory is one shard's
 * program, repeat runs only recheck what changed. Coverage is the
 * union of the shards = tsconfig.json's include, unit-tested
 * (.dev/tests/unit/typecheck.test.ts) so a new packages/client/src/ area cannot silently
 * fall out of typechecking.
 *
 *   bun run typecheck              # local: sharded + incremental
 *   bun run typecheck -- --full    # one tsc over everything
 *   bun run typecheck -- --shard server
 *   bun run typecheck -- --list
 *
 * CI (CI=true) runs --full: runners have the RAM, cold caches make
 * shards pure overhead, and the required Typecheck check stays the
 * exact single-program gate it always was.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseLoadThresholds } from './parse-load-thresholds';
import { waitForLoad } from './wait-for-load';

const root = path.resolve(import.meta.dir, '../..');

/** Root-file partition of tsconfig.json's include (pure, tested). */
export const SHARDS: Record<string, string[]> = {
  components: ['packages/client/src/components'],
  'client-lib': ['packages/client/src/lib'],
  lib: ['packages/lib/src'],
  plugins: ['plugins'],
  server: ['packages/server/src', 'packages/client/src/db'],
  app: [
    'packages/client/src/panels',
    'packages/client/src/i18n',
    'packages/client/src/hooks',
    'packages/client/src/store',
    'packages/client/src/App.tsx',
    'packages/client/src/index.tsx',
    'packages/client/src/rsbuild-env.d.ts',
    'packages/client/src/untyped-packages.d.ts',
  ],
  scripts: ['.dev/scripts'],
  tests: ['.dev/tests', 'rsbuild.config.ts', 'drizzle.config.ts'],
};

/** tsconfig.json include roots the shards must jointly cover. */
export const FULL_INCLUDE = [
  'packages',
  'plugins',
  '.dev/scripts',
  '.dev/tests',
  'rsbuild.config.ts',
  'drizzle.config.ts',
];

/** Ambient declarations every shard program needs (full include
 * pulls them in as roots; a shard that imports the untyped packages
 * without them fails TS7016 — measured). */
export const AMBIENT = [
  'packages/client/src/rsbuild-env.d.ts',
  'packages/client/src/untyped-packages.d.ts',
];

/** Generated per-shard tsconfig body (pure, tested). */
export function shardConfig(name: string): object {
  return {
    extends: '../../tsconfig.json',
    compilerOptions: {
      noEmit: true,
      incremental: true,
      tsBuildInfoFile: `./${name}.tsbuildinfo`,
    },
    include: [...new Set([...(SHARDS[name] ?? []), ...AMBIENT])].map((p) => `../../${p}`),
  };
}

/** Dedupe identical diagnostic lines across shards (a lib error is
 * reported by every shard that imports it); order preserved. */
export function dedupeDiagnostics(lines: string[]): string[] {
  const seen = new Set<string>();
  return lines.filter((l) => {
    if (!/error TS\d+/.test(l)) return true;
    if (seen.has(l)) return false;
    seen.add(l);
    return true;
  });
}

function tscBin(): string {
  const local = path.join(root, 'node_modules', '.bin', 'tsc');
  return existsSync(local) ? local : 'tsc';
}

async function runTsc(args: string[]): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn([tscBin(), ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { code, out: `${out}${err}` };
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--list')) {
    for (const [name, roots] of Object.entries(SHARDS)) console.log(`${name}: ${roots.join(', ')}`);
    return;
  }
  const shardIdx = argv.indexOf('--shard');
  const only = shardIdx >= 0 ? argv[shardIdx + 1] : undefined;
  if (only && !SHARDS[only]) {
    console.error(`typecheck: unknown shard "${only}" (have: ${Object.keys(SHARDS).join(', ')})`);
    process.exit(2);
  }
  const full = argv.includes('--full') || (!only && process.env.CI === 'true');
  const started = Date.now();
  // Vendor dirs (hairline/react-bits) are excluded from tsconfig.json
  // for noUncheckedIndexedAccess (strict-plus adoption) and checked
  // under tsconfig.vendor.json with that one flag relaxed.
  const vendor = only ? null : await runTsc(['-p', 'tsconfig.vendor.json', '--noEmit']);
  if (vendor && vendor.code !== 0) process.stdout.write(vendor.out);
  if (full) {
    const r = await runTsc(['--noEmit']);
    process.stdout.write(r.out);
    const ok = r.code === 0 && (vendor?.code ?? 0) === 0;
    console.log(
      `typecheck ${ok ? 'PASS' : 'FAIL'} (full + vendor, ${((Date.now() - started) / 1000).toFixed(1)}s)`,
    );
    process.exit(ok ? 0 : 1);
  }
  const cacheDir = path.join(root, '.cache', 'typecheck');
  mkdirSync(cacheDir, { recursive: true });
  const names = only ? [only] : Object.keys(SHARDS);
  const failures: string[] = [];
  const diagnostics: string[] = [];
  for (const name of names) {
    // Headroom gate: a shard started at <20% available RAM is the
    // measured OOM path; wait (bounded) instead of dying. Env
    // thresholds still apply; DOCKFLOW_LOAD_GATE=0 disables.
    if (!argv.includes('--no-load-gate')) {
      const thresholds = parseLoadThresholds();
      thresholds.minAvailableMemPct = Math.max(thresholds.minAvailableMemPct, 20);
      // Memory is the OOM mechanism; load1 8 on 4 cpus is normal
      // parallel-agent operation here, so only extreme load waits.
      if (!process.env.DOCKFLOW_LOAD_MAX_LOAD1_PER_CPU && !process.env.DOCKFLOW_LOAD_MAX_LOAD1) {
        thresholds.maxLoad1PerCpu = 4;
      }
      const waited = await waitForLoad({
        thresholds,
        timeoutMs: 600_000,
        onWait: (ev) => console.log(`typecheck: waiting for headroom (${ev.reasons.join('; ')})`),
      });
      if (!waited.ok) {
        console.error(
          'typecheck: no memory/load headroom after 600s — run via bun .dev/scripts/heavy-gate.ts or retry when quiet',
        );
        process.exit(75);
      }
    }
    const cfg = path.join(cacheDir, `tsconfig.${name}.json`);
    writeFileSync(cfg, `${JSON.stringify(shardConfig(name), null, 2)}\n`);
    const t0 = Date.now();
    const r = await runTsc(['-p', cfg]);
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`typecheck shard ${name}: ${r.code === 0 ? 'PASS' : 'FAIL'} (${secs}s)`);
    if (r.code !== 0) {
      failures.push(name);
      const lines = r.out.split('\n').filter(Boolean);
      if (lines.length === 0) {
        lines.push(
          `shard ${name}: tsc exited ${r.code} with no diagnostics (killed/OOM?) — retry via bun .dev/scripts/heavy-gate.ts -- bun run typecheck`,
        );
      }
      diagnostics.push(...lines);
    }
  }
  if (vendor && vendor.code !== 0) failures.push('vendor');
  if (failures.length > 0) {
    console.error(dedupeDiagnostics(diagnostics).join('\n'));
    console.error(
      `typecheck FAIL (shards: ${failures.join(', ')}; same options/coverage as --full)`,
    );
    process.exit(1);
  }
  console.log(
    `typecheck PASS (${names.length} shard(s), incremental, ${((Date.now() - started) / 1000).toFixed(1)}s)`,
  );
}

if (import.meta.main) await main();
