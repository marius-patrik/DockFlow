/** Word Ctrl+1/2/5 line-spacing multiples. */
export function lineSpacingForSlug(slug: string): number | null {
  if (slug === 'line-spacing-single') return 1;
  if (slug === 'line-spacing-double') return 2;
  if (slug === 'line-spacing-15') return 1.5;
  return null;
}
