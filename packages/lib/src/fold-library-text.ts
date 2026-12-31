/** Lowercase + strip diacritics so "yzomandias" matches "Yzomandias" and
 *  Czech/Slovak titles match without accents. */
export function foldLibraryText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
