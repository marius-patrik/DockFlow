import { PIN_CONFLICTS } from './schematic-checks';

/** Default pin-conflict verdict for a pair of electrical types. */
export function defaultPinConflict(a: string, b: string): 'error' | 'warning' | 'ok' {
  return PIN_CONFLICTS[a]?.includes(b) || PIN_CONFLICTS[b]?.includes(a) ? 'error' : 'ok';
}
