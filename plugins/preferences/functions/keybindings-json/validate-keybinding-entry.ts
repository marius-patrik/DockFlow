import { parseWhenClause } from '@dockflow/lib/keybinding-when/parse-when-clause';
import type { KeybindingJsonEntry } from './keybindings-json-types';
import { normalizeVscodeKey } from './normalize-vscode-key';

export interface ValidateKeybindingEntryResult {
  entry: KeybindingJsonEntry | null;
  errors: string[];
  warnings: string[];
}

/** Validate one raw keybindings.json entry (`[index]` paths in messages). */
export function validateKeybindingEntry(
  raw: unknown,
  index: number,
  knownCommandIds: ReadonlySet<string>,
): ValidateKeybindingEntryResult {
  const at = `[${index}]`;
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { entry: null, errors: [`${at}: entry must be an object`], warnings };
  }
  const record = raw as Record<string, unknown>;
  for (const field of Object.keys(record)) {
    if (!['key', 'command', 'when', 'args'].includes(field)) {
      warnings.push(`${at}.${field}: unknown field, ignored`);
    }
  }
  const { key, command, when } = record;
  if (typeof key !== 'string' || !key.trim()) {
    errors.push(`${at}.key: required string, e.g. "ctrl+shift+p"`);
    return { entry: null, errors, warnings };
  }
  const binding = normalizeVscodeKey(key);
  if (!binding) {
    errors.push(`${at}.key: "${key}" is not a valid key or chord`);
    return { entry: null, errors, warnings };
  }
  if (typeof command !== 'string' || !command.trim()) {
    errors.push(`${at}.command: required command id string`);
    return { entry: null, errors, warnings };
  }
  const remove = command.trim().startsWith('-');
  const commandId = remove ? command.trim().slice(1) : command.trim();
  if (!commandId) {
    errors.push(`${at}.command: removal form needs a command id after "-"`);
    return { entry: null, errors, warnings };
  }
  let whenClause = '';
  if (when !== undefined) {
    if (typeof when !== 'string') {
      errors.push(`${at}.when: must be a string when-clause`);
      return { entry: null, errors, warnings };
    }
    whenClause = when.trim();
    const result = whenClause ? parseWhenClause(whenClause) : null;
    if (result && !result.ok) {
      errors.push(`${at}.when: ${result.error}`);
      return { entry: null, errors, warnings };
    }
  }
  if ('args' in record) {
    warnings.push(`${at}.args: Dockflow commands take no arguments, ignored`);
  }
  if (!knownCommandIds.has(commandId)) {
    warnings.push(
      `${at}.command: "${commandId}" is not a registered command; kept, applies if it registers`,
    );
  }
  return {
    entry: { binding, commandId, remove, whenClause, hasWhenClause: when !== undefined },
    errors,
    warnings,
  };
}
