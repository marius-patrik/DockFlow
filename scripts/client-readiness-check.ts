/**
 * Mechanical client handoff check (PLAN TODO row 13).
 *
 *   bun scripts/client-readiness-check.ts <base-url> \
 *     --expected-version 0.1.4772 --signed-in \
 *     --panels-checked 24 --console-errors 0 --latency-ms 42
 *
 * Fetches root + /api/health itself; signed-in panel/console/latency
 * evidence comes from the e2e run that measured it. Exit 1 with the
 * named blockers while any exit criterion lacks positive evidence.
 */
import { clientReadinessVerdict } from './client-readiness';
import { E2E_PANELS } from './e2e-panels';

function flag(name: string): string | null {
  const index = process.argv.indexOf(name);
  return index >= 0 ? (process.argv[index + 1] ?? null) : null;
}

function numberFlag(name: string): number | null {
  const raw = flag(name);
  const value = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(value) ? value : null;
}

async function main(): Promise<void> {
  const base = (process.argv[2] ?? '').replace(/\/$/, '');
  if (!base.startsWith('http')) {
    console.error('usage: client-readiness-check.ts <base-url> [evidence flags]');
    process.exit(2);
  }
  const [root, health] = await Promise.all([
    fetch(`${base}/`).catch(() => null),
    fetch(`${base}/api/health`).catch(() => null),
  ]);
  const rootText = root === null ? '' : await root.text().catch(() => '');
  const healthBody =
    health === null ? null : ((await health.json().catch(() => null)) as { ok?: boolean } | null);
  const version = rootText.match(/\b0\.1\.\d+\b/)?.[0] ?? flag('--version');
  const verdict = clientReadinessVerdict({
    healthOk: health?.status === 200 && healthBody?.ok === true,
    rootStatus: root?.status ?? 0,
    version,
    expectedVersion: flag('--expected-version'),
    signedIn: process.argv.includes('--signed-in'),
    panelsChecked: numberFlag('--panels-checked') ?? 0,
    panelsTotal: E2E_PANELS.length,
    consoleErrors: numberFlag('--console-errors') ?? 1,
    latencyMedianMs: numberFlag('--latency-ms'),
    latencyBudgetMs: numberFlag('--latency-budget-ms') ?? 100,
  });
  console.log(verdict.summary);
  if (!verdict.ready) process.exit(1);
}

if (import.meta.main) await main();
