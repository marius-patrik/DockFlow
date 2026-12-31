/**
 * Ribbon keytips: unique 1–2 letter sequences per label, Word style —
 * first free letter of the label, then letter pairs from the label.
 */
export function keytipsFor(labels: string[]): string[] {
  const used = new Set<string>();
  return labels.map((label) => {
    const letters = label.toUpperCase().replace(/[^A-Z]/g, '');
    for (const letter of letters) {
      if (!used.has(letter)) {
        used.add(letter);
        return letter;
      }
    }
    for (let i = 0; i < letters.length; i += 1) {
      for (let j = 0; j < letters.length; j += 1) {
        const pair = `${letters[i]}${letters[j]}`;
        if (!used.has(pair)) {
          used.add(pair);
          return pair;
        }
      }
    }
    let fallback = 1;
    while (used.has(`K${fallback}`)) fallback += 1;
    const tip = `K${fallback}`;
    used.add(tip);
    return tip;
  });
}
