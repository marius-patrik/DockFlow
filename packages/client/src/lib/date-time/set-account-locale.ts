import type { AccountLocale } from './account-locale';

export let current: AccountLocale = {
  locale: 'en',
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
};

export function setAccountLocale(next: AccountLocale): void {
  current = next;
}
