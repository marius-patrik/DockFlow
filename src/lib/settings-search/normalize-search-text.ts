/** Lowercase + strip diacritics so "tmavý", "TMÁVY" and "tmavy" agree. */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
