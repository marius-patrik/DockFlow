import type { Board } from './board';
import type { FootprintTemplateInput, SwapReport } from './placement-depth';
import { sourceFootprint } from './placement-depth-source-footprint';
import { swapOne } from './placement-depth-swap-one';

/**
 * Change one footprint to another library footprint, keeping position,
 * angle, side, reference, value, fields, flags and pad nets (by number).
 */
export function swapFootprint(
  board: Board,
  uuid: string,
  template: FootprintTemplateInput,
): { board: Board; report: SwapReport } {
  const source = sourceFootprint(board, uuid);
  if (source.locked) throw new Error(`${source.reference} is locked`);
  if (!template.libId.trim()) throw new Error('libId must not be empty');
  const { footprint, report } = swapOne(source, template);
  return {
    board: {
      ...board,
      footprints: board.footprints.map((fp) => (fp.uuid === uuid ? footprint : fp)),
    },
    report,
  };
}
