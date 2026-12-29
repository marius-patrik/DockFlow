/** Normalise a label for voice-control comparison: fold case, diacritics
 * and punctuation so "Save…" spoken as "save" matches its visible text. */
export function normalizeLabelText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}
