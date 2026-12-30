import type { VideoAccessibility } from './video-interface';

export function resolveAccessibility(
  prefs: { reducedMotion?: unknown; highContrast?: unknown; colourBlindSafe?: unknown },
  mediaReducedMotion: boolean,
): VideoAccessibility {
  const reducedMotion =
    prefs.reducedMotion === 'on' || (prefs.reducedMotion !== 'off' && mediaReducedMotion);
  const highContrast = prefs.highContrast === true;
  const colourBlindSafe = prefs.colourBlindSafe === true;
  const classes: string[] = [];
  if (reducedMotion) classes.push('video-reduced-motion');
  if (highContrast) classes.push('video-high-contrast');
  if (colourBlindSafe) classes.push('video-colour-blind-safe');
  return { reducedMotion, highContrast, colourBlindSafe, classes };
}
