import { contextKeys } from './context-keys';

/** Test helper: drop every published key. */
export function clearContextKeys(): void {
  for (const name of Object.keys(contextKeys)) delete contextKeys[name];
}
