import { bundledWallpaperImage } from './bundled-wallpaper-image';

/**
 * Wallpaper settings (`appearance.wallpaper*`) resolved to the
 * `--window-backdrop-*` theme variables the shell backdrop layer
 * consumes (index.css `[data-window-backdrop]::before`). Explicit
 * theme-variable overrides win over these derived values per variable
 * (settings.ts skips names the theme itself sets), so profiles can
 * drive the backdrop either as settings data or as theme vars.
 *
 * Sources, in the order `appearance.wallpaper` selects them:
 * - `none` (default): stock shell background, no image layer.
 * - `color`: solid `appearance.wallpaperColor`, resolved to a flat
 *   gradient so every backdrop variable keeps one meaning.
 * - a bundled id: CSS gradient data from bundled-wallpapers.ts.
 * - `custom`: `appearance.wallpaperCustom` — an uploaded image
 *   reference (`/api/wallpaper/<sha256>`, see server/wallpaper), an
 *   http(s) image URL, a small `data:image/…` URL, or a CSS gradient
 *   (how a profile ships a wallpaper as data). Anything else resolves
 *   to no image: the value lands in a CSS variable, so it is
 *   fail-closed against breaking out of the declaration.
 */

export interface WallpaperValues {
  [key: string]: unknown;
}

/** Settings record cap is 256 KB total; a data-URL wallpaper must stay
 *  well under it (uploads go to the blob store instead). */
export const MAX_WALLPAPER_DATA_URL_CHARS = 180_000;

const UPLOAD_REF = /^\/api\/wallpaper\/[0-9a-f]{64}$/;
const HTTP_URL = /^https?:\/\/[^\s"'()<>;\\]+$/i;
const DATA_IMAGE = /^data:image\/(?:png|jpeg|webp|gif|avif|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const GRADIENT = /^(?:repeating-)?(?:linear|radial|conic)-gradient\([\s\S]*\)$/;

function customWallpaperImage(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value) return null;
  if (UPLOAD_REF.test(value) || HTTP_URL.test(value)) return `url("${value}")`;
  if (value.length <= MAX_WALLPAPER_DATA_URL_CHARS && DATA_IMAGE.test(value)) {
    return `url("${value}")`;
  }
  if (
    value.length <= 4096 &&
    GRADIENT.test(value) &&
    !/[;{}<>]/.test(value) &&
    !/url\s*\(/i.test(value)
  ) {
    return value;
  }
  return null;
}

const SOLID_COLOR =
  /^(?:#[0-9a-f]{3,8}|(?:rgb|hsl|oklch|oklab|lab|lch|color-mix)\([^;{}<>]*\))$/i;

function solidWallpaperImage(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value || value.length > 256 || !SOLID_COLOR.test(value)) return null;
  return `linear-gradient(${value}, ${value})`;
}

function clampNumber(raw: unknown, fallback: number, min: number, max: number): number {
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

const FIT_SIZE: Record<string, string> = {
  cover: 'cover',
  contain: 'contain',
  fill: '100% 100%',
  tile: 'auto',
};

const POSITIONS: Record<string, string> = {
  center: 'center',
  top: 'top center',
  bottom: 'bottom center',
  left: 'center left',
  right: 'center right',
  'top-left': 'top left',
  'top-right': 'top right',
  'bottom-left': 'bottom left',
  'bottom-right': 'bottom right',
};

export function resolveWallpaperVars(values: WallpaperValues): {
  active: boolean;
  vars: Record<string, string>;
} {
  const choice = values['appearance.wallpaper'];
  const image =
    choice === 'custom'
      ? customWallpaperImage(values['appearance.wallpaperCustom'])
      : choice === 'color'
        ? solidWallpaperImage(values['appearance.wallpaperColor'])
        : bundledWallpaperImage(choice);
  if (!image) {
    return {
      active: false,
      vars: {
        '--window-backdrop-image': 'none',
        '--window-backdrop-opacity': '1',
        '--window-backdrop-blur': '0px',
        '--window-backdrop-scrim': 'transparent',
      },
    };
  }
  const fit =
    typeof values['appearance.wallpaperFit'] === 'string'
      ? values['appearance.wallpaperFit']
      : 'cover';
  const position =
    typeof values['appearance.wallpaperPosition'] === 'string'
      ? values['appearance.wallpaperPosition']
      : 'center';
  const opacity = clampNumber(values['appearance.wallpaperOpacity'], 100, 0, 100);
  const blur = clampNumber(values['appearance.wallpaperBlur'], 0, 0, 64);
  const scrim = clampNumber(values['appearance.wallpaperScrim'], 35, 0, 100);
  return {
    active: true,
    vars: {
      '--window-backdrop-image': image,
      '--window-backdrop-size': FIT_SIZE[fit] ?? 'cover',
      '--window-backdrop-position': POSITIONS[position] ?? 'center',
      '--window-backdrop-repeat': fit === 'tile' ? 'repeat' : 'no-repeat',
      '--window-backdrop-opacity': String(opacity / 100),
      '--window-backdrop-blur': `${blur}px`,
      // Readability scrim: a wash of the shell background over the
      // image so chrome text keeps its contrast on any wallpaper.
      '--window-backdrop-scrim': `color-mix(in oklch, var(--shell-background) ${scrim}%, transparent)`,
    },
  };
}
