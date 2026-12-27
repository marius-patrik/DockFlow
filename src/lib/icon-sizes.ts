/**
 * Canonical icon sizes: at most three shared sizes for literally
 * everything in the UI (Patrik, 2026-12-27). The tokens are adjustable
 * (theme editor / `appearance.iconSize` for the medium base, with
 * small/large deriving from it in index.css), but the count stays
 * three — no per-surface icon-size variables, no XS/XL steps.
 *
 * Legacy per-surface/step variables are read aliases only: saved
 * overrides migrate onto the nearest canonical token via
 * `theme-var-aliases.ts` (which spreads LEGACY_ICON_SIZE_VAR_ALIASES),
 * and the registry no longer offers them. New code picks one of the
 * three tokens; `snapIconSizeToken` maps a legacy pixel size onto
 * its token.
 */

export const ICON_SIZE_TOKENS = [
  {
    id: 'sm',
    name: '--icon-size-sm',
    label: 'Icon size (small)',
    /** Size relative to the medium base. */
    ratio: 0.875,
    defaultRem: 0.875,
  },
  {
    id: 'md',
    name: '--icon-size',
    label: 'Icon size (medium)',
    ratio: 1,
    defaultRem: 1,
  },
  {
    id: 'lg',
    name: '--icon-size-lg',
    label: 'Icon size (large)',
    ratio: 1.25,
    defaultRem: 1.25,
  },
] as const;

export type IconSizeToken = (typeof ICON_SIZE_TOKENS)[number];
export type IconSizeTokenId = IconSizeToken['id'];

export const ICON_SIZE_TOKEN_NAMES: readonly string[] = ICON_SIZE_TOKENS.map(
  (token) => token.name,
);

export function isIconSizeTokenName(name: string): boolean {
  return ICON_SIZE_TOKEN_NAMES.includes(name);
}

/**
 * Retired icon-size variables -> canonical token. Values snap to the
 * token whose default matches the retired default (activity-bar 20px
 * is large; search/tab/layout 1rem is medium); XS (0.75rem) snaps up
 * to small, XL (1.5rem) and empty-state (40px) snap down to large.
 */
export const LEGACY_ICON_SIZE_VAR_ALIASES: Readonly<Record<string, string>> = {
  '--icon-size-xs': '--icon-size-sm',
  '--icon-size-xl': '--icon-size-lg',
  '--activitybar-icon-size': '--icon-size-lg',
  '--activitybar-horizontal-icon-size': '--icon-size-lg',
  '--search-icon-size': '--icon-size',
  '--tabbar-control-icon-size': '--icon-size',
  '--layout-controls-icon-size': '--icon-size',
  '--empty-state-icon-size': '--icon-size-lg',
};

/** Nearest canonical token for a pixel size at the given medium base. */
export function snapIconSizeToken(px: number, basePx = 16): IconSizeToken {
  let best: IconSizeToken = ICON_SIZE_TOKENS[1];
  for (const token of ICON_SIZE_TOKENS) {
    if (Math.abs(token.ratio * basePx - px) < Math.abs(best.ratio * basePx - px)) {
      best = token;
    }
  }
  return best;
}

/**
 * The three token values derived from the `appearance.iconSize`
 * setting (medium base, px). Clamped to the 10-32px range settings.ts
 * already accepts for the setting; the settings slider is 12-24.
 */
export function iconSizeVarsForBasePx(basePx: number): Record<string, string> {
  const clamped = Math.min(32, Math.max(10, basePx));
  return Object.fromEntries(
    ICON_SIZE_TOKENS.map((token) => [
      token.name,
      `${Number(((clamped * token.ratio) / 16).toFixed(4))}rem`,
    ]),
  );
}
