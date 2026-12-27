import { parseWhenClause } from '../keybinding-when/parse-when-clause';
import type {
  KeybindingJsonEntry,
  ParseKeybindingsJsonResult,
} from './keybindings-json-types';
import { normalizeVscodeKey } from './normalize-vscode-key';
import { stripJsonc } from './strip-jsonc';

const MAX_ENTRIES = 2000;

/**
 * Parse + validate a keybindings.json document against the schema in
 * `keybindings-json-schema.ts`. Errors block applying; warnings
 * (unknown command, ignored `args`, duplicate command) do not.
 * `knownCommandIds` is the live registry (commands + aliases).
 */
export function parseKeybindingsJson(
  text: string,
  knownCommandIds: ReadonlySet<string>,
): ParseKeybindingsJsonResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const entries: KeybindingJsonEntry[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonc(text));
  } catch (error) {
    return {
      entries,
      errors: [`Invalid JSON: ${error instanceof Error ? error.message : String(error)}`],
      warnings,
    };
  }
  if (!Array.isArray(parsed)) {
    return { entries, errors: ['Document must be an array of keybinding entries'], warnings };
  }
  if (parsed.length > MAX_ENTRIES) {
    return { entries, errors: [`Too many entries (max ${MAX_ENTRIES})`], warnings };
  }
  const seen = new Set<string>();
  parsed.forEach((raw, index) => {
    const at = `[${index}]`;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push(`${at}: entry must be an object`);
      return;
    }
    const record = raw as Record<string, unknown>;
    for (const field of Object.keys(record)) {
      if (!['key', 'command', 'when', 'args'].includes(field)) {
        warnings.push(`${at}.${field}: unknown field, ignored`);
      }
    }
    const key = record.key;
    const command = record.command;
    const when = record.when;
    if (typeof key !== 'string' || !key.trim()) {
      errors.push(`${at}.key: required string, e.g. "ctrl+shift+p"`);
      return;
    }
    const binding = normalizeVscodeKey(key);
    if (!binding) {
      errors.push(`${at}.key: "${key}" is not a valid key or chord`);
      return;
    }
    if (typeof command !== 'string' || !command.trim()) {
      errors.push(`${at}.command: required command id string`);
      return;
    }
    const remove = command.trim().startsWith('-');
    const commandId = remove ? command.trim().slice(1) : command.trim();
    if (!commandId) {
      errors.push(`${at}.command: removal form needs a command id after "-"`);
      return;
    }
    let whenClause = '';
    if (when !== undefined) {
      if (typeof when !== 'string') {
        errors.push(`${at}.when: must be a string when-clause`);
        return;
      }
      whenClause = when.trim();
      if (whenClause) {
        const result = parseWhenClause(whenClause);
        if (!result.ok) {
          errors.push(`${at}.when: ${result.error}`);
          return;
        }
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
    if (seen.has(commandId)) {
      warnings.push(`${at}.command: duplicate entry for "${commandId}", last one wins`);
    }
    seen.add(commandId);
    entries.push({ binding, commandId, remove, whenClause });
  });
  return { entries, errors, warnings };
}
