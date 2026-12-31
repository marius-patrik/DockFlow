import { parseCommandStringMap } from './parse-command-string-map';

/** When-clause layer value: bounded {commandId: expression} string map. */
export function parseKeybindingWhenClauses(raw: unknown): Record<string, string> {
  return parseCommandStringMap(raw, 256);
}
