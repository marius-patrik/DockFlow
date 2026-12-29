import type { ContextKeys, ContextKeyValue } from './when-clause-types';

/**
 * Context-key registry for when-clauses: surfaces publish named
 * values (`editorTextFocus`, `activePanelId`, …), keybinding
 * when-clauses read them. The shell republishes its keys on every
 * keydown so they are always current; panels may publish their own.
 */
const contextKeys: ContextKeys = {};

export function setContextKey(name: string, value: ContextKeyValue): void {
  if (value === undefined) delete contextKeys[name];
  else contextKeys[name] = value;
}

export function getContextKeys(): ContextKeys {
  return contextKeys;
}

/** Test helper: drop every published key. */
export function clearContextKeys(): void {
  for (const name of Object.keys(contextKeys)) delete contextKeys[name];
}
