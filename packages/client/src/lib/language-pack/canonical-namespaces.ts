import { canonicalNamespaceForKey } from './canonical-namespace-for-key';

/** Namespaces a canonical payload carries, sorted (manifest projection). */
export function canonicalNamespaces(messages: Record<string, string>): string[] {
  return [...new Set(Object.keys(messages).map(canonicalNamespaceForKey))].sort();
}
