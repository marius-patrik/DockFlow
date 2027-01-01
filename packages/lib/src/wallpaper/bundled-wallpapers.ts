/**
 * Bundled wallpaper choices for `appearance.wallpaper`. Each entry is
 * pure CSS gradient data (no image assets ship with the app), so a
 * profile layer can select one by id — or ship its own gradient/URL
 * through `appearance.wallpaperCustom` — with no profile special
 * cases. The settings.yaml select options mirror these ids.
 */
export interface BundledWallpaper {
  id: string;
  /** CSS background-image value (gradient layers). */
  image: string;
}

export const BUNDLED_WALLPAPERS: readonly BundledWallpaper[] = [
  {
    id: 'aurora',
    image:
      'radial-gradient(120% 90% at 15% 0%, oklch(0.55 0.16 165 / 55%) 0%, transparent 55%), radial-gradient(110% 90% at 85% 10%, oklch(0.5 0.18 290 / 50%) 0%, transparent 55%), linear-gradient(180deg, oklch(0.22 0.06 260) 0%, oklch(0.13 0.04 270) 100%)',
  },
  {
    id: 'dunes',
    image:
      'radial-gradient(90% 70% at 80% 15%, oklch(0.85 0.12 75 / 65%) 0%, transparent 50%), linear-gradient(165deg, oklch(0.72 0.11 60) 0%, oklch(0.55 0.13 45) 45%, oklch(0.38 0.1 35) 100%)',
  },
  {
    id: 'meadow',
    image:
      'radial-gradient(80% 55% at 50% 108%, oklch(0.62 0.17 140) 0%, oklch(0.45 0.15 145) 55%, transparent 78%), linear-gradient(180deg, oklch(0.68 0.13 235) 0%, oklch(0.8 0.09 220) 45%, oklch(0.55 0.14 150) 100%)',
  },
  {
    id: 'bloom',
    image:
      'radial-gradient(100% 80% at 20% 90%, oklch(0.6 0.19 350 / 55%) 0%, transparent 55%), radial-gradient(100% 80% at 85% 85%, oklch(0.65 0.16 45 / 50%) 0%, transparent 55%), linear-gradient(200deg, oklch(0.3 0.09 320) 0%, oklch(0.18 0.06 300) 100%)',
  },
  {
    // Windows-bloom-style: layered blue/teal petals over deep blue.
    id: 'windows-bloom',
    image:
      'radial-gradient(70% 90% at 72% 18%, oklch(0.72 0.14 215 / 75%) 0%, transparent 55%), radial-gradient(65% 85% at 30% 78%, oklch(0.55 0.17 245 / 70%) 0%, transparent 58%), radial-gradient(55% 70% at 58% 55%, oklch(0.8 0.11 190 / 55%) 0%, transparent 55%), linear-gradient(155deg, oklch(0.38 0.13 250) 0%, oklch(0.2 0.09 260) 100%)',
  },
  {
    // macOS-horizon-style: warm horizon glow over violet dusk.
    id: 'macos-horizon',
    image:
      'radial-gradient(90% 60% at 50% 88%, oklch(0.78 0.15 55 / 80%) 0%, transparent 58%), radial-gradient(80% 55% at 18% 12%, oklch(0.55 0.16 330 / 55%) 0%, transparent 55%), radial-gradient(75% 55% at 85% 20%, oklch(0.5 0.15 275 / 55%) 0%, transparent 55%), linear-gradient(180deg, oklch(0.3 0.1 300) 0%, oklch(0.42 0.12 340) 55%, oklch(0.55 0.13 35) 100%)',
  },
  {
    id: 'grid',
    image:
      'repeating-linear-gradient(0deg, oklch(0.7 0.05 250 / 18%) 0 1px, transparent 1px 48px), repeating-linear-gradient(90deg, oklch(0.7 0.05 250 / 18%) 0 1px, transparent 1px 48px), linear-gradient(180deg, oklch(0.24 0.04 255) 0%, oklch(0.15 0.03 260) 100%)',
  },
];
