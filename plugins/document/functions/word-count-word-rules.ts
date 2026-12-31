/**
 * Word count matching Word: hyphenated compounds count once, numbers
 * count as words, standalone punctuation does not, text-box/footnote
 * text included when supplied.
 */
export function wordCountWordRules(
  text: string,
  extra: { textBoxes?: string[]; footnotes?: string[] } = {},
): number {
  const all = [text, ...(extra.textBoxes ?? []), ...(extra.footnotes ?? [])].join('\n');
  return all.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}
