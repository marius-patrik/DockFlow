/** Lowercase + strip diacritics so "pruzkumnik" matches "Průzkumník". */
export function normalizeSearchText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
