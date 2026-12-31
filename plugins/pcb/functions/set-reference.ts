import type { Schematic } from './schematic';
import { REFERENCE_EDIT_PATTERN } from './schematic-annotation-erc';

/**
 * Manual reference edit with duplicate detection. Renaming one unit of
 * a multi-unit package renames every unit sharing the reference.
 * Throws a plain error on an invalid or duplicate reference.
 */
export function setReference(schematic: Schematic, uuid: string, reference: string): Schematic {
  const target = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!target) throw new Error('Symbol not found');
  const next = reference.trim();
  if (target.reference.startsWith('#') || target.libId.startsWith('power:')) {
    throw new Error('Power symbol references are fixed');
  }
  if (next.startsWith('#')) throw new Error('References starting with # are power symbols');
  if (!REFERENCE_EDIT_PATTERN.test(next)) {
    throw new Error(`Reference "${next}" must be letters followed by a number, e.g. R12`);
  }
  const packageUuids = new Set(
    schematic.symbols
      .filter((symbol) => symbol.reference === target.reference && symbol.libId === target.libId)
      .map((symbol) => symbol.uuid),
  );
  const clash = schematic.symbols.find(
    (symbol) => symbol.reference === next && !packageUuids.has(symbol.uuid),
  );
  if (clash) {
    throw new Error(
      `Reference ${next} is already used by ${clash.value || clash.libId} — pick a free reference`,
    );
  }
  return {
    ...schematic,
    symbols: schematic.symbols.map((symbol) =>
      packageUuids.has(symbol.uuid) ? { ...symbol, reference: next } : symbol,
    ),
  };
}
