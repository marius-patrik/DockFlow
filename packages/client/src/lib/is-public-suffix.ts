import { PUBLIC_SUFFIXES } from './keychain-bridge-validation';
import { normalizeHost } from './normalize-host';

export function isPublicSuffix(host: string): boolean {
  const normalized = normalizeHost(host);
  return normalized !== null && PUBLIC_SUFFIXES.has(normalized);
}
