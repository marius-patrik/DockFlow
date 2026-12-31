import type { Board } from './board';
import type { FootprintTemplateInput, SwapReport } from './placement-depth';
import { swapOne } from './placement-depth-swap-one';

/**
 * Update footprints from library templates (per footprint via `uuids`,
 * or every footprint whose libId has a template). Locked are skipped
 * and reported, never silently refreshed.
 */
export function updateFootprintsFromLibrary(
  board: Board,
  templates: FootprintTemplateInput[],
  uuids?: string[],
): { board: Board; reports: SwapReport[]; unmatched: string[] } {
  const byLibId = new Map(templates.map((template) => [template.libId, template]));
  const wanted = uuids ? new Set(uuids) : null;
  const reports: SwapReport[] = [];
  const unmatched: string[] = [];
  const footprints = board.footprints.map((fp) => {
    if (wanted && !wanted.has(fp.uuid)) return fp;
    const template = byLibId.get(fp.libId);
    if (!template) {
      if (wanted) unmatched.push(fp.uuid);
      return fp;
    }
    if (fp.locked) {
      reports.push({
        uuid: fp.uuid,
        reference: fp.reference,
        fromLibId: fp.libId,
        toLibId: template.libId,
        padsKept: 0,
        padsAdded: [],
        padsRemoved: [],
        netsDropped: [],
        skippedLocked: true,
      });
      return fp;
    }
    const swapped = swapOne(fp, template);
    reports.push(swapped.report);
    return swapped.footprint;
  });
  return { board: { ...board, footprints }, reports, unmatched };
}
