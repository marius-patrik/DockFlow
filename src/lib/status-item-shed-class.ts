/**
 * Status-bar priority shedding (UX §20 Shell): as the window narrows,
 * panel-contributed status items hide lowest-priority first so the bar
 * never wraps or squeezes the shell. Priority is contribution data
 * (higher survives longer); the tiers are the one shedding mechanism
 * every profile shares. Items placed in the sidebar never shed — the
 * column has its own width contract.
 */
export function statusItemShedClass(priority: number | undefined, region: string): string {
  if (region === 'sidebar') return '';
  const value = priority ?? 0;
  if (value >= 80) return '';
  if (value >= 50) return 'max-status-shed-sm:hidden';
  if (value >= 20) return 'max-status-shed-md:hidden';
  return 'max-status-shed-lg:hidden';
}
