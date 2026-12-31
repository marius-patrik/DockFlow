import type { ContextItem } from './context-bus-core';

/** Sensitive sources never become context items. */
export function isSensitiveContextItem(item: ContextItem): boolean {
  if (item.source.targetType === 'keychain-item') return true;
  const path = item.ref?.path ?? '';
  const base = path.split('/').pop() ?? '';
  if (base === '.env' || (base.startsWith('.env.') && base !== '.env.example')) return true;
  if (path === 'data' || path.startsWith('data/')) return true;
  return false;
}
