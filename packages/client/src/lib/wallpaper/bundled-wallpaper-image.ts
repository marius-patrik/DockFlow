import { BUNDLED_WALLPAPERS } from './bundled-wallpapers';

/** CSS background-image for a bundled wallpaper id, or null. */
export function bundledWallpaperImage(id: unknown): string | null {
  if (typeof id !== 'string') return null;
  return BUNDLED_WALLPAPERS.find((wallpaper) => wallpaper.id === id)?.image ?? null;
}
