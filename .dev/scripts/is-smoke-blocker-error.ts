import { IGNORED_ERROR } from './client-smoke-plan';

export function isSmokeBlockerError(text: string): boolean {
  return !IGNORED_ERROR.test(text);
}
