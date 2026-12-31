import { contrastRatio } from './accessibility-contrast-ratio';

export function validateGuideColour(colour: string): {
  ok: boolean;
  onLight: number | null;
  onDark: number | null;
  message: string;
} {
  const onLight = contrastRatio(colour, '#ffffff');
  const onDark = contrastRatio(colour, '#1a1a1a');
  if (onLight === null)
    return { ok: false, onLight, onDark, message: 'Colour must be a #rrggbb hex value.' };
  const ok = onLight >= 3 || (onDark ?? 0) >= 3;
  return {
    ok,
    onLight,
    onDark,
    message: ok
      ? `Contrast ${onLight}:1 on light canvas, ${onDark}:1 on dark canvas.`
      : `Contrast ${onLight}:1 on light and ${onDark}:1 on dark canvas is below 3:1 for guides/selection.`,
  };
}
