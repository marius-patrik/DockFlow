import { normalizeStoryboard } from '@dockflow/client/lib/cad/normalize-storyboard';
import type { CadDesign, CadStoryboard } from '@dockflow/client/lib/cad-types';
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
