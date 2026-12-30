/**
 * Smart cut-and-paste: when pasting mid-sentence, ensure exactly one
 * space at each seam that joins two word characters, and never add
 * space before closing punctuation.
 */
export function smartPasteSpacing(before: string, pasted: string, after: string): string {
  let text = pasted;
  const word = /[\p{L}\p{N}]/u;
  if (before && word.test(before.slice(-1)) && word.test(text.slice(0, 1))) text = ` ${text}`;
  if (
    after &&
    word.test(text.slice(-1)) &&
    word.test(after.slice(0, 1)) &&
    !/^[.,;:!?)]/.test(after)
  )
    text = `${text} `;
  return text;
}
