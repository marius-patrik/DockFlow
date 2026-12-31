import { type Board, ratsnest } from './board';
import type { RatsnestLine, RatsnestViewOptions } from './placement-depth';
import { sourceFootprint } from './placement-depth-source-footprint';

/** Ratsnest lines annotated with net-class colour/visibility, optionally local. */
export function ratsnestView(board: Board, options: RatsnestViewOptions): RatsnestLine[] {
  let lines = ratsnest(board);
  if (options.mode === 'net') lines = lines.filter((line) => line.netId === options.netId);
  if (options.mode === 'footprint') {
    const fp = sourceFootprint(board, options.footprintUuid ?? '');
    const prefix = `${fp.reference}.`;
    lines = lines.filter(
      (line) => line.fromRef.startsWith(prefix) || line.toRef.startsWith(prefix),
    );
  }
  return lines.map((line) => {
    const netClass = options.netClassOf?.(line.net);
    return {
      ...line,
      netClass: netClass?.name ?? 'Default',
      colour:
        netClass?.colour && /^#[0-9a-f]{6}$/i.test(netClass.colour)
          ? netClass.colour.toLowerCase()
          : null,
      visible: netClass?.visible !== false,
    };
  });
}
