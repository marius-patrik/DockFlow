/**
 * Declared contrast pairs over theme vars (STYLING-ENGINE §A/§K): every
 * `*-foreground` var sits on its matching surface — `<base>-background`
 * when it exists, else an opaque `<base>-button-background`, else `<base>`
 * itself, else `--background` (inactive activity-bar icons sit on the
 * activity-bar surface). Thresholds follow WCAG 2.2 AA by what the var
 * paints: text 4.5:1 (1.4.3); inactive/muted/placeholder/disabled tiers,
 * the focus ring, and non-text graphical objects — symbol/progress
 * icons (`symbol-icon-*`, `*-icon-foreground`) and overview-ruler marks
 * (`*-overview-*-foreground`) — 3:1 (1.4.11); decorative vars that carry
 * no information of their own (window-control glyphs on their disc,
 * `*-separator-foreground` divider lines, `*-ruler-foreground` editor
 * column-ruler guide lines) are exempt, as 1.4.3/1.4.11
 * exempt incidental/decorative presentation. The same declaration
 * drives the theme-editor warnings and the verify audit
 * (`.dev/scripts/contrast-audit.ts`), so the two never disagree.
 */
export interface ContrastPair {
  foreground: string;
  background: string;
  /** Minimum WCAG contrast ratio for this pair. */
  threshold: number;
}

/** Decorative foregrounds exempt from contrast pairs: window-control
 * glyphs sit on a coloured disc (the close-hover pair already covers
 * that surface); a separator foreground is a divider line and a ruler
 * foreground is an editor column guide — the adjacent text carries
 * the information. */
function isDecorativeForeground(foreground: string): boolean {
  return (
    foreground.includes('-glyph-') ||
    foreground.endsWith('-separator-foreground') ||
    foreground.endsWith('-ruler-foreground')
  );
}

export function contrastPairs(varNames: Iterable<string>): ContrastPair[] {
  const names = new Set(varNames);
  const pairs: ContrastPair[] = [];
  for (const foreground of names) {
    if (foreground !== '--foreground' && !foreground.endsWith('-foreground')) continue;
    if (isDecorativeForeground(foreground)) continue;
    const base =
      foreground === '--foreground' ? '--background' : foreground.slice(0, -'-foreground'.length);
    const background =
      foreground === '--activitybar-inactive-foreground' && names.has('--activitybar-background')
        ? '--activitybar-background'
        : names.has(`${base}-background`)
          ? `${base}-background`
          : names.has(`${base}-button-background`)
            ? `${base}-button-background`
            : names.has(base)
              ? base
              : '--background';
    const soft =
      /inactive|muted|placeholder|disabled/.test(foreground) ||
      foreground.startsWith('--symbol-icon-') ||
      foreground.endsWith('-icon-foreground') ||
      /-overview-[a-z-]+-foreground$/.test(foreground);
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
