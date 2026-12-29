/**
 * `general.switcherRecents` setting → closed-recents cap in the MRU
 * switcher: `open-only` hides the recents section, `recent-5/10/20`
 * caps it. Junk values fall back to the default cap.
 */
export function resolveSwitcherRecentLimit(value: unknown): number {
  switch (value) {
    case 'open-only':
      return 0;
    case 'recent-5':
      return 5;
    case 'recent-20':
      return 20;
    default:
      return 10;
  }
}
