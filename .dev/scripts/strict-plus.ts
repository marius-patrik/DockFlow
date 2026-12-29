/**
 * Strict-plus TypeScript zero gate: flags beyond `strict` are either
 * adopted in tsconfig.json (normal typecheck enforces them) or their
 * error count must be zero, at which point they get adopted. No
 * baselines (2026-12-29: drop ratchets, CI requires zero).
 *
 * Heavy: one tsc run per unadopted flag. Run through the semaphore:
 *   bun .dev/scripts/heavy-gate.ts -- bun .dev/scripts/strict-plus.ts
 * Usage: bun .dev/scripts/strict-plus.ts [--flag <name>]
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../..');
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

/** Count tsc diagnostics in output (lines like `packages/client/src/x.ts(1,2): error TS1234:`). */
export function countDiagnostics(output: string): number {
  return output.match(/: error TS\d+:/g)?.length ?? 0;
}

async function measure(flag: string): Promise<number> {
  const tsc = path.join(root, 'node_modules/.bin/tsc');
  // Single-threaded: parallel checkers OOM-kill tsc on the shared VM
  // (measured 2026-12-28, exit 137); one checker completes the tree.
  // noUncheckedIndexedAccess is measured on tsconfig.app.json: flag on
  // for packages/client/src/.dev/scripts/.dev/tests, vendored hairline/react-bits excluded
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
  let failed = false;
  for (const flag of flags) {
    const count = await measure(flag);
    if (count > 0) {
      console.log(
        `FAIL strict-plus ${flag}: ${count} error(s) (must be 0, then adopt in tsconfig.json)`,
      );
      failed = true;
    } else {
      console.log(`ok strict-plus ${flag}: 0 errors — adopt in tsconfig.json`);
    }
  }
  process.exit(failed ? 1 : 0);
}
