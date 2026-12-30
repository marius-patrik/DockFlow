import { normalizeExtendedMetadata } from './normalize-extended-metadata';
import type { ExtendedMusicMetadata } from './types';

/** Merge a patch over a stored record, preserving explicit clears. */
export function mergeExtendedMetadata(
  current: unknown,
  patch: Record<string, unknown>,
): ExtendedMusicMetadata {
  const merged: Record<string, unknown> = { ...normalizeExtendedMetadata(current), ...patch };
  // A patched raw genre re-derives the path unless the patch sets it too.
  if (typeof patch.genre === 'string' && !('genrePath' in patch)) delete merged.genrePath;
  return normalizeExtendedMetadata(merged);
}
