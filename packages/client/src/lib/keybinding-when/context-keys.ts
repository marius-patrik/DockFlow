import type { ContextKeys } from './when-clause-types';

/**
 * Context-key registry for when-clauses: surfaces publish named
 * values (`editorTextFocus`, `activePanelId`, …), keybinding
 * when-clauses read them. The shell republishes its keys on every
 * keydown so they are always current; panels may publish their own.
 */
export const contextKeys: ContextKeys = {};
