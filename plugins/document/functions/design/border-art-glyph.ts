export function borderArtGlyph(art: string): string {
  const glyphs: Record<string, string> = {
    stars: '★',
    diamonds: '◆',
    leaves: '❦',
    hearts: '♥',
    waves: '∿',
    checks: '✓',
  };
  return glyphs[art] ?? '★';
}
