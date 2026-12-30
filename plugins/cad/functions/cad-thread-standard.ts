import type { CadPreferences } from '../cad-types';

/** Thread-standard preference mapped to the hole/thread spec standard. */
export function cadThreadStandard(prefs: CadPreferences): 'iso-metric' | 'unc' | 'bsp' {
  if (prefs.threadStandard === 'ansi-unified') return 'unc';
  if (prefs.threadStandard === 'bspt') return 'bsp';
  return 'iso-metric';
}
