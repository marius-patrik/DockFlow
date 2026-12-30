import { type NormalizedRlsContext, rlsContextStorage } from './rls-context';

/** The ambient RLS context, or undefined outside a verified entry point. */
export function currentRlsContext(): NormalizedRlsContext | undefined {
  return rlsContextStorage.getStore();
}
