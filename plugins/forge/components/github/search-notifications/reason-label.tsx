import { REASON_KEYS, type Translate } from './search-notifications-types';

export function reasonLabel(t: Translate, reason: string): string {
  const key = REASON_KEYS[reason];
  return key ? t(key) : reason.replaceAll('_', ' ');
}
