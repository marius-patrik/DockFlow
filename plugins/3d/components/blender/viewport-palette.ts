import { themeColorHex } from '@/lib/theme-color-hex';

/** Viewport chrome colours from the theme stack (customisation audit:
 * no hardcoded canvas palette — profiles/themes recolour the viewport
 * like Monaco/xterm; fallbacks only for unparseable vars). */
export function viewportPalette() {
  const v = (name: string, fallback: string) => themeColorHex(name, fallback);
  return {
    background: v('--background', '#1a1a1a'),
    gridMajor: v('--muted-foreground', '#444444'),
    gridMinor: v('--border', '#2c2c2c'),
    foreground: v('--foreground', '#e5e5e5'),
    selection: v('--highlight-color', '#ff8c1a'),
    lightHelper: v('--warning', '#ffdd88'),
    cameraHelper: v('--info', '#88aaff'),
  };
}
