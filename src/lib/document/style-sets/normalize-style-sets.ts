import { normalizeCustomStyles } from '../styles';
import type { DocumentStyleSet, StyleDocDefaults } from './style-set-types';

function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function finiteOrNull(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : null;
}

function normalizeDocDefaults(raw: unknown): StyleDocDefaults {
  const source = recordOf(raw);
  return {
    fontFamily:
      typeof source.fontFamily === 'string' && source.fontFamily.trim()
        ? source.fontFamily.trim().slice(0, 100)
        : null,
    fontSizePt: finiteOrNull(source.fontSizePt, 1, 1638),
    lineSpacingMultiple: finiteOrNull(source.lineSpacingMultiple, 0.1, 10),
    spaceAfterPt: finiteOrNull(source.spaceAfterPt, 0, 500),
    color:
      typeof source.color === 'string' && /^#[0-9a-f]{6}$/i.test(source.color)
        ? source.color.toLowerCase()
        : null,
  };
}

/**
 * Validate user-saved style sets from storage. Only `user-set-*` ids
 * persist (built-in sets ship in code); junk entries are dropped.
 */
export function normalizeStyleSets(input: unknown): DocumentStyleSet[] {
  if (!Array.isArray(input)) return [];
  const sets: DocumentStyleSet[] = [];
  const seen = new Set<string>();
  for (const entry of input.slice(0, 50)) {
    const raw = recordOf(entry);
    const id = typeof raw.id === 'string' ? raw.id : '';
    if (!/^user-set-[a-z0-9][a-z0-9-]{0,60}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    sets.push({
      id,
      name:
        typeof raw.name === 'string' && raw.name.trim()
          ? raw.name.trim().slice(0, 80)
          : 'My style set',
      description: typeof raw.description === 'string' ? raw.description.slice(0, 200) : '',
      docDefaults: normalizeDocDefaults(raw.docDefaults),
      overrides: normalizeCustomStyles(raw.overrides),
      custom: true,
    });
  }
  return sets;
}
