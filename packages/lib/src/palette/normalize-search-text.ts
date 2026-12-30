/**
 * Letters NFD does not decompose into base + combining mark, folded to
 * the spelling people type without that keyboard layout (UX §19).
 */
const FOLDED_LETTERS: Record<string, string> = {
  æ: 'ae',
  œ: 'oe',
  ß: 'ss',
  ø: 'o',
  đ: 'd',
  ð: 'd',
  ł: 'l',
  þ: 'th',
  ŋ: 'n',
  ħ: 'h',
  ŧ: 't',
  ı: 'i',
};

/**
 * Lowercase + strip diacritics so "pruzkumnik" matches "Průzkumník"
 * and "strasse" matches "Straße". One shared normaliser: palette,
 * settings search, help search, theme editor and shortcut sheet all
 * fold the same way.
 */
export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[æœßøđðłþŋħŧı]/g, (letter) => FOLDED_LETTERS[letter] ?? letter)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}
