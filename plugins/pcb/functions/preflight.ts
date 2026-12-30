import { type Board, ratsnest, runDrc } from './board';
import { boardFingerprint } from './board-fingerprint';
import type { PreflightReport } from './manufacturing';

export function preflight(board: Board, lastPlottedFingerprint?: string): PreflightReport {
  const fingerprint = boardFingerprint(board);
  const stale = lastPlottedFingerprint !== undefined && lastPlottedFingerprint !== fingerprint;
  const markers = runDrc(board);
  const errors = markers.filter((marker) => marker.severity === 'error').length;
  const warnings = markers.length - errors;
  const unrouted = [...new Set(ratsnest(board).map((line) => line.net))];
  const hasOutline = board.graphics.some((graphic) => graphic.layer === 'Edge.Cuts');
  const checks = [
    { name: 'DRC errors', ok: errors === 0, detail: `${errors} error(s), ${warnings} warning(s)` },
    {
      name: 'Nets routed',
      ok: unrouted.length === 0,
      detail: unrouted.length ? `Unrouted: ${unrouted.join(', ')}` : 'All nets connected',
    },
    {
      name: 'Board outline',
      ok: hasOutline,
      detail: hasOutline ? 'Edge.Cuts present' : 'No Edge.Cuts outline',
    },
    {
      name: 'Outputs current',
      ok: !stale,
      detail: stale
        ? `Board changed since last plot (${lastPlottedFingerprint} -> ${fingerprint})`
        : `Fingerprint ${fingerprint}`,
    },
    {
      name: 'Footprints placed',
      ok: board.footprints.length > 0,
      detail: `${board.footprints.length} footprint(s)`,
    },
  ];
  return {
    ok: checks.every((check) => check.ok),
    fingerprint,
    stale,
    drcErrors: errors,
    drcWarnings: warnings,
    unroutedNets: unrouted,
    zones: board.zones.length,
    footprints: board.footprints.length,
    checks,
  };
}
