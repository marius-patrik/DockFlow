import { accentInk } from '@/lib/contrast/accent-ink';

/**
 * Theme variables derived from the accent colour setting
 * (appearance.accentColor). The accent drives primary/active surfaces:
 * primary buttons, switches/sliders/checkboxes/progress (bg-primary),
 * focus rings (--ring), menu + pinned-item hover/active
 * tints (--accent / --sidebar-accent), text selection, chart-1 and group
 * controls. Tints are color-mix()ed against the mode's own surfaces
 * (var(--background) / var(--sidebar) / var(--secondary)), so they follow
 * light/dark and any surface overrides. Foreground ink is measured
 * against the accent (packages/client/src/lib/contrast/accent-ink) so saturated
 * mid-lightness hues keep AA text; the focus ring keeps the accent hue
 * with lightness clamped into the band that stays visible on the
 * mode's background (a near-black accent in dark mode, or near-white
 * in light, would otherwise paint an invisible ring).
 * --dockflow-accent / -foreground / -hover expose the raw
 * setting for components; prefer --primary in new code so theme presets
 * that override --primary keep control of the look.
 */
export function accentDerivedVars(accent: string, mode: 'dark' | 'light'): Record<string, string> {
  const dark = mode === 'dark';
  const contrastInk = accentInk(accent);
  const ring = dark
    ? `oklch(from ${accent} clamp(0.62, l, 0.88) min(c, 0.18) h)`
    : `oklch(from ${accent} clamp(0.32, l, 0.52) min(c, 0.18) h)`;
  return {
    '--dockflow-accent': accent,
    '--dockflow-accent-foreground': contrastInk,
    // --dockflow-accent-hover is defined in index.css from --primary, so a
    // --primary theme override re-derives the hover shade too.
    '--primary': accent,
    '--primary-foreground': contrastInk,
    '--ring': ring,
    '--sidebar-primary': accent,
    '--sidebar-primary-foreground': contrastInk,
    '--sidebar-ring': ring,
    // Hover/active tints: strong enough to read as "the accent", weak
    // enough that --accent-foreground / --sidebar-accent-foreground (left
    // untouched) stay readable on top.
    '--accent': `color-mix(in oklch, ${accent} ${dark ? 26 : 16}%, var(--background))`,
    '--sidebar-accent': `color-mix(in oklch, ${accent} ${dark ? 30 : 18}%, var(--sidebar))`,
    '--group-control-active-background': `color-mix(in oklch, ${accent} ${
      dark ? 28 : 18
    }%, var(--secondary))`,
    '--selection': `color-mix(in oklch, ${accent} ${dark ? 45 : 35}%, transparent)`,
    '--chart-1': accent,
  };
}
