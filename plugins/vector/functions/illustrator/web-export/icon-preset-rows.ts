import type { ExportFormatRow } from '../model';

/** Icon export preset sets (favicon / app icon / PWA) as width rows. */
export function iconPresetRows(preset: 'favicon' | 'app-icon' | 'pwa'): ExportFormatRow[] {
  const sizes =
    preset === 'favicon'
      ? [16, 32, 48, 180, 192, 512]
      : preset === 'app-icon'
        ? [40, 58, 60, 80, 87, 120, 152, 167, 180, 1024]
        : [72, 96, 128, 144, 152, 192, 384, 512];
  return sizes.map((size) => ({
    format: 'png' as const,
    scaleMode: 'width' as const,
    scale: 1,
    width: size,
    height: size,
    suffix: `-${size}x${size}`,
  }));
}
