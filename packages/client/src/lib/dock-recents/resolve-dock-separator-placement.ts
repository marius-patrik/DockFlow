export type DockSeparatorPlacement = 'before-settings' | 'before-recents' | 'both' | 'none';

export function resolveDockSeparatorPlacement(value: unknown): DockSeparatorPlacement {
  return value === 'before-recents' || value === 'both' || value === 'none'
    ? value
    : 'before-settings';
}
