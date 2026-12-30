import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { Artboard, VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

/** Options-dialog edit: reference point 0..8 (reading order) stays fixed. */
export function updateArtboard(
  doc: VectorDocument,
  id: string,
  patch: PartialUndefined<Artboard> & {
    referencePoint?: number | undefined;
    constrainProportions?: boolean | undefined;
  },
): VectorDocument {
  const next = cloneDoc(doc);
  const board = next.artboards.find((b) => b.id === id);
  if (!board) return doc;
  const { referencePoint = 0, constrainProportions, ...fields } = patch;
  const old = { ...board };
  Object.assign(board, omitUndefined(fields));
  board.width = Math.max(1, board.width);
  board.height = Math.max(1, board.height);
  if (constrainProportions && fields.width !== undefined && fields.height === undefined)
    board.height = Math.max(1, (board.width * old.height) / old.width);
  if (constrainProportions && fields.height !== undefined && fields.width === undefined)
    board.width = Math.max(1, (board.height * old.width) / old.height);
  if (fields.x === undefined)
    board.x = old.x + ((referencePoint % 3) / 2) * (old.width - board.width);
  if (fields.y === undefined)
    board.y = old.y + (Math.floor(referencePoint / 3) / 2) * (old.height - board.height);
  return next;
}
