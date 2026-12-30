import { normalizeProtect } from './normalize-protect';
import type { RestrictEditingSettings } from './restrict-editing';
import { arr } from './restrict-editing-arr';
import { cleanList } from './restrict-editing-clean-list';

const position = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;

function rangePrincipals(range: Record<string, unknown>): string[] {
  const listed = cleanList(arr(range.principals), 50);
  if (listed.length > 0) return listed;
  // Legacy single-principal shape from review.ts (`who`), comma-split so
  // a stored "ada, group:editors" keeps working as two exceptions.
  return typeof range.who === 'string' ? cleanList(range.who.split(','), 50) : [];
}

export function normalizeRestrictEditing(raw: unknown): RestrictEditingSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const base = normalizeProtect(raw);
  const editableRanges = arr(r.editableRanges)
    .slice(0, 500)
    .map((v) => {
      const range = (v ?? {}) as Record<string, unknown>;
      return {
        from: position(range.from),
        to: position(range.to),
        principals: rangePrincipals(range),
      };
    })
    .sort((a, b) => a.from - b.from || a.to - b.to);
  return {
    ...base,
    allowedStyles: cleanList(base.allowedStyles, 200),
    editableRanges,
    blockedAuthors: cleanList(arr(r.blockedAuthors), 200),
  };
}
