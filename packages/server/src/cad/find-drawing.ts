import type { CadDesign, CadDrawing } from '@dockflow/plugin-cad/functions/cad-types';
import { TRPCError } from '@trpc/server';

export function findDrawing(
  document: CadDesign,
  drawing: CadDrawing | undefined,
  drawingId: string | undefined,
): CadDrawing {
  if (drawing) return drawing;
  const found =
    (document.drawings ?? []).find((entry) => entry.id === drawingId) ?? document.drawings?.[0];
  if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'design has no drawing' });
  return found;
}
