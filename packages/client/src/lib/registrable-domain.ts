import { PUBLIC_SUFFIXES } from '@dockflow/plugin-keychain/functions/keychain-bridge-validation';
import { normalizeHost } from './normalize-host';

/** Registrable domain: public suffix + one label. */
export function registrableDomain(host: string): string {
  const normalized = normalizeHost(host) ?? host.toLowerCase();
  const labels = normalized.split('.').filter(Boolean);
  if (labels.length <= 2) return labels.join('.');
  const lastTwo = labels.slice(-2).join('.');
  const lastThree = labels.slice(-3).join('.');
  if (PUBLIC_SUFFIXES.has(lastThree)) return labels.slice(-4).join('.');
  return PUBLIC_SUFFIXES.has(lastTwo) ? lastThree : lastTwo;
}
