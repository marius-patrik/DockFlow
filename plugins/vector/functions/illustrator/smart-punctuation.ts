/** Smart punctuation: curly quotes, em/en dashes, ellipsis, fractions. */
export function smartPunctuation(text: string): string {
  return text
    .replace(/\.\.\./g, '…')
    .replace(/--/g, '—')
    .replace(/(\d)\s*-\s*(\d)/g, '$1–$2')
    .replace(/(^|[\s([{])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s([{])'/g, '$1‘')
    .replace(/(\p{L})'(\p{L})/gu, '$1’$2')
    .replace(/'/g, '’')
    .replace(/\b1\/2\b/g, '½')
    .replace(/\b1\/4\b/g, '¼')
    .replace(/\b3\/4\b/g, '¾');
}
