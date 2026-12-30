/** KiCad calculator setups: per-calculator field values by id. */
export type CalculatorSetups = Record<string, Record<string, string>>;

/** Validate an unknown synced/mirrored value; null when unusable. */
export function parseCalculatorSetups(value: unknown): CalculatorSetups | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const setups: CalculatorSetups = {};
  for (const [calculatorId, fields] of Object.entries(value)) {
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return null;
    const parsedFields: Record<string, string> = {};
    for (const [fieldKey, fieldValue] of Object.entries(fields)) {
      if (typeof fieldValue !== 'string') return null;
      parsedFields[fieldKey] = fieldValue;
    }
    setups[calculatorId] = parsedFields;
  }
  return setups;
}
