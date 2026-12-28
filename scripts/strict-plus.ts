/**
 * Strict-plus TypeScript ratchet (docs/plans/autonomy.md phase 2):
 * flags beyond `strict` are adopted per-flag behind error-count
 * baselines, never big-bang. Each flag not yet in tsconfig.json is
 * measured by running tsc with only that flag added; its error
 * count may only shrink (strict-plus-baseline.yaml). When a flag
 * reaches zero, enable it in tsconfig.json and delete its baseline
 * entry — from then on the normal typecheck enforces it.
 *
 * Heavy: one tsc run per unadopted flag. Run through the semaphore:
 *   bun scripts/heavy-gate.ts -- bun scripts/strict-plus.ts
 * Usage: bun scripts/strict-plus.ts [--write-baseline] [--flag <name>]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../src/lib/parse-yaml';
import { stringifyYaml } from '../src/lib/stringify-yaml';

const root = path.resolve(import.meta.dir, '..');
const baselinePath = path.join(root, 'strict-plus-baseline.yaml');
export const STRICT_PLUS_FLAGS = [
  'verbatimModuleSyntax',
  'exactOptionalPropertyTypes',
  'noUncheckedIndexedAccess',
] as const;

export function adoptedFlags(tsconfigText: string): Set<string> {
  const adopted = new Set<string>();
  for (const flag of STRICT_PLUS_FLAGS) {
    if (new RegExp(`"${flag}"\\s*:\\s*true`).test(tsconfigText)) adopted.add(flag);
  }
  return adopted;
}

/** Count tsc diagnostics in output (lines like `src/x.ts(1,2): error TS1234:`). */
export function countDiagnostics(output: string): number {
  return output.match(/: error TS\d+:/g)?.length ?? 0;
}

async function measure(flag: string): Promise<number> {
  const tsc = path.join(root, 'node_modules/.bin/tsc');
  // Single-threaded: parallel checkers OOM-kill tsc on the shared VM
  // (measured 2026-12-28, exit 137); one checker completes the tree.
  // noUncheckedIndexedAccess is measured on tsconfig.app.json: flag on
  // for src/scripts/tests, vendored hairline/react-bits excluded
  // (12,412 of 19,486 diagnostics; tsconfig.vendor.json checks them
  // without the flag). Other flags measure on the root config.
  const args =
    flag === 'noUncheckedIndexedAccess'
      ? [tsc, '-p', 'tsconfig.app.json', '--singleThreaded', '--checkers', '1']
      : [tsc, '--noEmit', `--${flag}`, '--singleThreaded', '--checkers', '1'];
  const proc = Bun.spawn(args, {
    cwd: root,
    stdout: 'pipe',
    stderr: 'pipe',
    // Native tsc is memory-hungry; cap it so parallel slots do not
    // OOM the VM (an OOM-killed tsc must never read as zero errors).
    env: { ...process.env, GOMEMLIMIT: process.env.GOMEMLIMIT ?? '1536MiB', GOGC: '50' },
  });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  const count = countDiagnostics(out + err);
  // tsc exits 0 clean, 2 with diagnostics. Anything else (OOM kill,
  // crash, config error with no diagnostics) is not a measurement.
  if (code !== 0 && code !== 2)
    throw new Error(
      `strict-plus ${flag}: tsc exited ${code}, not a measurement — retry via heavy-gate`,
    );
  if (code === 2 && count === 0)
    throw new Error(
      `strict-plus ${flag}: tsc failed with no diagnostics: ${(out + err).slice(0, 200)}`,
    );
  return count;
}

if (import.meta.main) {
  const adopted = adoptedFlags(readFileSync(path.join(root, 'tsconfig.json'), 'utf8'));
  const only = process.argv.includes('--flag')
    ? process.argv[process.argv.indexOf('--flag') + 1]
    : null;
  const flags = STRICT_PLUS_FLAGS.filter((f) => !adopted.has(f) && (!only || f === only));
  for (const flag of adopted) console.log(`ok strict-plus ${flag}: adopted in tsconfig.json`);
  const baseline: Record<string, number> = existsSync(baselinePath)
    ? parseYaml<Record<string, number>>(readFileSync(baselinePath, 'utf8'))
    : {};
  const current: Record<string, number> = {};
  let failed = false;
  for (const flag of flags) {
    current[flag] = await measure(flag);
    const base = baseline[flag];
    if (base === undefined) {
      console.log(
        `new strict-plus ${flag}: ${current[flag]} error(s) — write baseline to adopt the ratchet`,
      );
    } else if (current[flag] > base) {
      console.log(`FAIL strict-plus ${flag}: ${current[flag]} > baseline ${base}`);
      failed = true;
    } else if (current[flag] < base) {
      console.log(
        `warn strict-plus ${flag}: ${current[flag]} < baseline ${base} — shrink baseline` +
          (current[flag] === 0 ? '; at zero: enable in tsconfig.json' : ''),
      );
    } else {
      console.log(`ok strict-plus ${flag}: ${current[flag]}`);
    }
  }
  if (process.argv.includes('--write-baseline')) {
    writeFileSync(baselinePath, stringifyYaml({ ...baseline, ...current }));
    console.log(`strict-plus baseline written: ${JSON.stringify(current)}`);
  }
  process.exit(failed ? 1 : 0);
}
