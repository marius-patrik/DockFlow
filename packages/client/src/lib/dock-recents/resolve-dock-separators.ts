export type DockSeparatorPlacement = 'before-settings' | 'before-recents' | 'both' | 'none';

export function resolveDockSeparatorPlacement(value: unknown): DockSeparatorPlacement {
  return value === 'before-recents' || value === 'both' || value === 'none'
    ? value
    : 'before-settings';
}

/**
 * Which dock separators render. A separator only renders where its
 * section renders: no recents -> no recents separator, Settings
 * hidden -> no settings separator. Stock (`before-settings`, no
 * recents, Settings shown) is exactly the old single separator.
 */
export function resolveDockSeparators(input: {
  placement: unknown;
  hasRecents: boolean;
  showSettings: boolean;
}): { beforeRecents: boolean; beforeSettings: boolean } {
  const placement = resolveDockSeparatorPlacement(input.placement);
  return {
    beforeRecents: input.hasRecents && (placement === 'before-recents' || placement === 'both'),
    beforeSettings: input.showSettings && (placement === 'before-settings' || placement === 'both'),
  };
}
