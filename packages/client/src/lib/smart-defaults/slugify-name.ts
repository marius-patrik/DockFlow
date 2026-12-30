/**
 * Diacritics-folded lowercase slug for suggested names
 * (.agents/requirements/ux-phase33.md). Junk in, empty string out — callers
 * fall back to their generic base name.
 */
export function slugifyName(text: string, separator: '-' | '_' = '-'): string {
  if (typeof text !== 'string') return '';
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, separator)
    .replace(new RegExp(`^\\${separator}+|\\${separator}+$`, 'g'), '');
}
