import { jsonValueInput } from './bounded-json';
import { serializedBytes } from './bounded-json-serialized-bytes';

/** Bounded JSON value whose serialized form fits `maxBytes`. */
export function jsonValueWithinBytes(maxBytes: number) {
  return jsonValueInput.refine(
    (value) => serializedBytes(value) <= maxBytes,
    `JSON value exceeds ${maxBytes} bytes`,
  );
}
