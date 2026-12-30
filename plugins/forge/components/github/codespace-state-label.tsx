import { STATE_KEYS } from './codespaces-copilot';

/** Localise a GitHub codespace state; unknown values pass through raw. */
export function codespaceStateLabel(t: (key: string) => string, state: string): string {
  const key = STATE_KEYS[state];
  return key ? t(`repository.codespaces.${key}`) : state;
}
