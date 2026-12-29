import type { KeybindingJsonEntry, ParseKeybindingsJsonResult } from './keybindings-json-types';
import { stripJsonc } from './strip-jsonc';
import { validateKeybindingEntry } from './validate-keybinding-entry';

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
  const seenBound = new Set<string>();
  parsed.forEach((raw, index) => {
    const result = validateKeybindingEntry(raw, index, knownCommandIds);
    errors.push(...result.errors);
    warnings.push(...result.warnings);
    if (!result.entry) return;
    // Only bind-after-bind is a duplicate: the VS Code idiom of a
    // removal entry followed by a rebind of the same command applies
    // both entries in order and must not warn.
    if (!result.entry.remove && seenBound.has(result.entry.commandId)) {
      warnings.push(
        `[${index}].command: duplicate entry for "${result.entry.commandId}", last one wins`,
      );
    }
    if (!result.entry.remove) seenBound.add(result.entry.commandId);
    entries.push(result.entry);
  });
  return { entries, errors, warnings };
}
