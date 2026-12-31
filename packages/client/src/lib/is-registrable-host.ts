import { PUBLIC_SUFFIXES } from '@dockflow/plugin-keychain/functions/keychain-bridge-validation';
import { normalizeHost } from './normalize-host';

/** True when the host is a registrable domain or a subdomain of one. */
export function isRegistrableHost(host: string): boolean {
  const normalized = normalizeHost(host);
  if (!normalized) return false;
  if (normalized === 'localhost') return true;
  if (!normalized.includes('.')) return false;
  return !PUBLIC_SUFFIXES.has(normalized);
}
