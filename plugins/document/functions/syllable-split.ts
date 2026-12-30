/** Split a word into syllable-ish chunks for Immersive Reader. */
export function syllableSplit(word: string): string[] {
  const clean = word.trim();
  if (clean.length <= 3) return clean ? [clean] : [];
  const parts = clean.match(
    /[^aeiouyáéíóúýäëïöüàèìòùâêîôû]*[aeiouyáéíóúýäëïöüàèìòùâêîôû]+(?:[^aeiouyáéíóúýäëïöüàèìòùâêîôû](?![aeiouyáéíóúýäëïöüàèìòùâêîôû]))?/gi,
  );
  return parts && parts.join('') === clean ? parts : [clean];
}
