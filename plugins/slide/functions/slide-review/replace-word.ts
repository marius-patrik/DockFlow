export function replaceWord(text: string, from: string, to: string, all: boolean): string {
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, all ? 'giu' : 'iu');
  return text.replace(re, to);
}
