import type { SmokeReport } from './client-smoke-plan';
import { dedupeBlockers } from './dedupe-blockers';

export function smokeVerdict(report: SmokeReport): { ok: boolean; summary: string } {
  const blockers = dedupeBlockers(report.blockers);
  const ok = blockers.length === 0 && report.signedIn;
  const summary =
    `client-smoke: ${report.panelsChecked.length} panels, ` +
    `${report.menusOpened.length} menus (${report.menuItemsSeen} items), ` +
    `${report.buttonsClicked} buttons clicked, ` +
    `${Object.values(report.buttonsSkipped).reduce((a, b) => a + b, 0)} skipped, ` +
    `${blockers.length} blockers`;
  return { ok, summary };
}
