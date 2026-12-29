import { denormalizeVscodeKey } from './denormalize-vscode-key';
import type { KeybindingsLayer } from './keybindings-json-types';

/**
 * Export the user layer as a keybindings.json document: one entry per
 * override (removal form for an unbind of a bound stack/default
 * binding), plus entries for when-clause-only overrides so the
 * document round-trips through parse + apply.
 */
export function serializeKeybindingsJson(
  layer: KeybindingsLayer,
  base: {
    stack: Record<string, string>;
    defaults: Record<string, string>;
    effectiveWhenClauses: Record<string, string>;
  },
  isMac: boolean,
): string {
  const entries: Record<string, string>[] = [];
  const commandIds = [
    ...new Set([...Object.keys(layer.overrides), ...Object.keys(layer.whenClauses)]),
  ].sort();
  for (const commandId of commandIds) {
    const fallback = base.stack[commandId] ?? base.defaults[commandId] ?? '';
    const binding = commandId in layer.overrides ? layer.overrides[commandId] : fallback;
    if (!binding) {
      if (fallback) {
        const removal: Record<string, string> = {
          key: denormalizeVscodeKey(fallback, isMac),
          command: `-${commandId}`,
        };
        // Retain a clause override (including a cleared '') while
        // unbound, so export -> parse -> apply reproduces the layer.
        if (commandId in layer.whenClauses) removal.when = layer.whenClauses[commandId] ?? '';
        entries.push(removal);
      }
      continue;
    }
    const entry: Record<string, string> = {
      key: denormalizeVscodeKey(binding, isMac),
      command: commandId,
    };
    const when = base.effectiveWhenClauses[commandId] ?? layer.whenClauses[commandId] ?? '';
    if (when) entry.when = when;
    entries.push(entry);
  }
  return `${JSON.stringify(entries, null, 2)}\n`;
}
