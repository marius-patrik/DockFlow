import type { SelectionValue } from './core-editing';

/** Selection formatting readout: ribbon value or mixed state. */
export function selectionReadout<T>(values: (T | undefined)[]): SelectionValue<T> {
  const present = values.filter((v): v is T => v !== undefined);
  if (!present.length) return { state: 'none' };
  return present.every((v) => v === present[0])
    ? { state: 'uniform', value: present[0]! }
    : { state: 'mixed' };
}
