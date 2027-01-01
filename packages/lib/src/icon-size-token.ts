/**
 * The three shared Dockflow icon-size tokens
 * (.agents/requirements/icon-size-tokens.md). Numeric icon props bucket into
 * small / base / large; the rendered size always comes from CSS:
 * --icon-size-sm, --icon-size or --icon-size-lg.
 */
export type IconSizeToken = 'sm' | 'base' | 'lg';

export const ICON_SIZE_TOKEN_CLASS: Record<IconSizeToken, string> = {
  sm: 'size-3.5',
  base: 'size-4',
  lg: 'size-5',
};

export function iconSizeToken(size: number | undefined): IconSizeToken {
  if (size === undefined) return 'base';
  if (size <= 14) return 'sm';
  if (size <= 17) return 'base';
  return 'lg';
}

export function iconSizeTokenClass(size: number | undefined): string {
  return ICON_SIZE_TOKEN_CLASS[iconSizeToken(size)];
}
