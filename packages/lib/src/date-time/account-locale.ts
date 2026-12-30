/**
 * Live account-locale registry (anyone programme): `applySettings`
 * resolves `general.language` + `general.region` + `general.timeZone`
 * into the locale and zone every formatter uses, so plain lib and
 * component code formats through the account settings instead of
 * the browser or server defaults. Defaults match a first run before
 * settings apply: English, device zone.
 */
export interface AccountLocale {
  locale: string;
  timeZone: string;
}

let current: AccountLocale = {
  locale: 'en',
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
};

export function setAccountLocale(next: AccountLocale): void {
  current = next;
}

export function getAccountLocale(): AccountLocale {
  return current;
}
