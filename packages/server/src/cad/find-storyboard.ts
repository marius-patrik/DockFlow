import { normalizeStoryboard } from '@dockflow/plugin-cad/functions/normalize-storyboard';
import type { CadDesign, CadStoryboard } from '@dockflow/plugin-cad/functions/cad-types';
import { TRPCError } from '@trpc/server';

export function findStoryboard(
  document: CadDesign,
  storyboard: CadStoryboard | undefined,
  storyboardId: string | undefined,
): CadStoryboard {
  if (storyboard) return normalizeStoryboard(storyboard);
  const found =
    (document.storyboards ?? []).find((entry) => entry.id === storyboardId) ??
    document.storyboards?.[0];
  if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'design has no storyboard' });
  return normalizeStoryboard(found);
}
