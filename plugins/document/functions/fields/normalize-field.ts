import type { DocumentField } from './field-types';

export function normalizeField(raw: unknown): DocumentField {
  const obj = (raw ?? {}) as Record<string, unknown>;
  return {
    instruction: typeof obj.instruction === 'string' ? obj.instruction.slice(0, 2000) : '',
    result: typeof obj.result === 'string' ? obj.result.slice(0, 100_000) : '',
    locked: obj.locked === true,
  };
}
