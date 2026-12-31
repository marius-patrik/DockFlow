import type { AccountLocale } from './account-locale';
import { current } from './set-account-locale';

export function getAccountLocale(): AccountLocale {
  return current;
}
