import { EDITABLE_TAG_KEYS } from './video-metadata';

export function normalizeTagPatch(
  patch: Record<string, string>,
): Array<{ key: string; value: string }> {
  const allowed = new Set<string>(EDITABLE_TAG_KEYS);
  return Object.entries(patch)
    .filter(([key]) => allowed.has(key.toLowerCase()))
    .map(([key, value]) => ({ key: key.toLowerCase(), value: value.slice(0, 1024) }));
}
