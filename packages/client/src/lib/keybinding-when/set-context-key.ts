import { contextKeys } from './context-keys';
import type { ContextKeyValue } from './when-clause-types';

export function setContextKey(name: string, value: ContextKeyValue): void {
  if (value === undefined) delete contextKeys[name];
  else contextKeys[name] = value;
}
