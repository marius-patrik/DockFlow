import { jsonObjectInput } from './bounded-json';
import { serializedBytes } from './bounded-json-serialized-bytes';

/** Bounded JSON object whose serialized form fits `maxBytes`. */
export function jsonObjectWithinBytes(maxBytes: number) {
  return jsonObjectInput.refine(
    (value) => serializedBytes(value) <= maxBytes,
    `JSON object exceeds ${maxBytes} bytes`,
  );
}
