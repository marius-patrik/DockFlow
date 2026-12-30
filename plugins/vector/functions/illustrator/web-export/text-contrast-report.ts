import { contrastRatio } from '../colour-contrast-ratio';

/** Contrast checker: text colour against background fills (WCAG). */
export function textContrastReport(
  pairs: { label: string; foreground: string; background: string }[],
): { label: string; ratio: number; passesAA: boolean; passesAAA: boolean }[] {
  return pairs.map((pair) => {
    const ratio = contrastRatio(pair.foreground, pair.background);
    return { label: pair.label, ratio, passesAA: ratio >= 4.5, passesAAA: ratio >= 7 };
  });
}
