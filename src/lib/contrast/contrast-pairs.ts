/**
 * Declared contrast pairs over theme vars (STYLING-ENGINE §A/§K): every
 * `*-foreground` var is text on its matching surface — `<base>-background`
 * when it exists, else an opaque `<base>-button-background`, else `<base>`
 * itself, else `--background`. Text pairs must meet WCAG AA 4.5:1;
 * inactive/muted/placeholder/disabled tiers and the focus ring meet 3:1.
 * The same declaration drives the theme-editor warnings and the verify
 * audit (`.dev/scripts/contrast-audit.ts`), so the two never disagree.
 */
export interface ContrastPair {
  foreground: string;
  background: string;
  /** Minimum WCAG contrast ratio for this pair. */
  threshold: number;
}

export function contrastPairs(varNames: Iterable<string>): ContrastPair[] {
  const names = new Set(varNames);
  const pairs: ContrastPair[] = [];
  for (const foreground of names) {
    if (foreground !== '--foreground' && !foreground.endsWith('-foreground')) continue;
    // Window-control glyphs sit on a coloured disc; the close-hover pair
    // already covers that surface.
    if (foreground.includes('-glyph-')) continue;
    const base =
      foreground === '--foreground' ? '--background' : foreground.slice(0, -'-foreground'.length);
    const background = names.has(`${base}-background`)
      ? `${base}-background`
      : names.has(`${base}-button-background`)
        ? `${base}-button-background`
        : names.has(base)
          ? base
          : '--background';
    const soft = /inactive|muted|placeholder|disabled/.test(foreground);
    pairs.push({ foreground, background, threshold: soft ? 3 : 4.5 });
    if (foreground === '--muted-foreground') {
      pairs.push({ foreground, background: '--background', threshold: 4.5 });
    }
  }
  if (names.has('--ring') && names.has('--background')) {
    pairs.push({ foreground: '--ring', background: '--background', threshold: 3 });
  }
  return pairs.sort(
    (a, b) => a.foreground.localeCompare(b.foreground) || a.background.localeCompare(b.background),
  );
}
