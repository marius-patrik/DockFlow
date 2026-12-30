import type { Board, FootprintInstance } from './board';
import type { FootprintPropertiesPatch } from './placement-depth';
import { sourceFootprint } from './placement-depth-source-footprint';

/** Reference/value/custom fields + DNP/exclude flags (the Properties dialog). */
export function setFootprintProperties(
  board: Board,
  uuid: string,
  patch: FootprintPropertiesPatch,
): { board: Board; footprint: FootprintInstance } {
  const source = sourceFootprint(board, uuid);
  if (source.locked) throw new Error(`${source.reference} is locked`);
  const reference = patch.reference?.trim();
  if (reference !== undefined) {
    if (!reference) throw new Error('reference must not be empty');
    if (board.footprints.some((fp) => fp.uuid !== uuid && fp.reference === reference))
      throw new Error(`reference ${reference} is already used`);
  }
  const fields = { ...(source.fields ?? {}) };
  for (const [key, value] of Object.entries(patch.fields ?? {})) {
    const name = key.trim();
    if (!name || name === 'Reference' || name === 'Value')
      throw new Error(`field name ${key} is reserved or empty`);
    if (value === null) delete fields[name];
    else fields[name] = value;
  }
  const flag = (value: boolean | undefined, current: boolean | undefined) =>
    value === undefined ? current : value || undefined;
  const footprint: FootprintInstance = {
    ...source,
    ...(reference === undefined ? {} : { reference }),
    ...(patch.value === undefined ? {} : { value: patch.value }),
    fields: Object.keys(fields).length ? fields : undefined,
    dnp: flag(patch.dnp, source.dnp),
    excludeFromBom: flag(patch.excludeFromBom, source.excludeFromBom),
    excludeFromPos: flag(patch.excludeFromPos, source.excludeFromPos),
    excludeFromSim: flag(patch.excludeFromSim, source.excludeFromSim),
    boardOnly: flag(patch.boardOnly, source.boardOnly),
  };
  return {
    board: {
      ...board,
      footprints: board.footprints.map((fp) => (fp.uuid === uuid ? footprint : fp)),
    },
    footprint,
  };
}
