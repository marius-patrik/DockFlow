import { parseCommandStringMap } from './parse-command-string-map';

/** Keybinding layer value: bounded {commandId: binding} string map. */
export function parseKeybindingOverrides(raw: unknown): Record<string, string> {
  return parseCommandStringMap(raw, 64);
}
