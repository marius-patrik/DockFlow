import { STATE_KEYS } from './security-sections';

/** Localise a GitHub security state value; unknown values pass through raw. */
export function securityStateLabel(t: (key: string) => string, value: string): string {
  const key = STATE_KEYS[value];
  return key ? t(key) : value;
}
