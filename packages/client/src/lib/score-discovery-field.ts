import { editDistance } from './music-discovery-edit-distance';

/** Score one folded field against folded query tokens; 0 = no match. */
export function scoreDiscoveryField(field: string, tokens: string[]): number {
  if (!field || !tokens.length) return 0;
  const words = field.split(' ');
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    if (field === token) best = 100;
    else if (words.includes(token)) best = 80;
    else if (words.some((word) => word.startsWith(token))) best = 60;
    else if (field.includes(token)) best = 45;
    else if (token.length >= 4) {
      // Typo tolerance: one edit for short tokens, two for long ones.
      const allowed = token.length >= 7 ? 2 : 1;
      for (const word of words) {
        const distance = editDistance(token, word);
        if (distance <= allowed) best = Math.max(best, 40 - distance * 8);
      }
    }
    if (!best) return 0;
    total += best;
  }
  return total / tokens.length;
}
