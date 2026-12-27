import { DOCUMENT_STYLES, type DocumentStyle, normalizeCustomStyles } from '../styles';
import type { DocumentStyleSet } from './style-set-types';

const BUILTIN_IDS = new Set(DOCUMENT_STYLES.map((style) => style.id));

/**
 * Apply a style set: the set's definitions replace the document's
 * built-in overrides (restyling every styled block coherently, direct
 * formatting still wins per property); user styles are kept. The
 * Default set carries no overrides, restoring Word defaults.
 */
export function applyStyleSet(
  custom: DocumentStyle[],
  set: DocumentStyleSet,
): DocumentStyle[] {
  const userStyles = custom.filter((style) => !BUILTIN_IDS.has(style.id));
  return normalizeCustomStyles([...set.overrides, ...userStyles]);
}
