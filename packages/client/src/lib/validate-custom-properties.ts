import type { SheetCustomProperty } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Validate + normalise custom properties (unique names, typed values). */
export function validateCustomProperties(
  properties: SheetCustomProperty[],
): { ok: true; properties: SheetCustomProperty[] } | { ok: false; error: string } {
  const seen = new Set<string>();
  const out: SheetCustomProperty[] = [];
  for (const prop of properties) {
    const name = prop.name.trim();
    if (!name) return { ok: false, error: 'Custom property name must not be empty' };
    if (seen.has(name.toLowerCase()))
      return { ok: false, error: `Duplicate custom property “${name}”` };
    seen.add(name.toLowerCase());
    if (prop.type === 'number') {
      const value = typeof prop.value === 'number' ? prop.value : Number(prop.value);
      if (!Number.isFinite(value))
        return { ok: false, error: `Custom property “${name}” must be a number` };
      out.push({ name, type: prop.type, value });
    } else if (prop.type === 'boolean') {
      const value =
        typeof prop.value === 'boolean'
          ? prop.value
          : /^(true|yes)$/i.test(String(prop.value))
            ? true
            : /^(false|no)$/i.test(String(prop.value))
              ? false
              : null;
      if (value === null)
        return { ok: false, error: `Custom property “${name}” must be yes or no` };
      out.push({ name, type: prop.type, value });
    } else if (prop.type === 'date') {
      const date = new Date(String(prop.value));
      if (Number.isNaN(date.getTime()))
        return { ok: false, error: `Custom property “${name}” must be a date` };
      out.push({ name, type: prop.type, value: date.toISOString().slice(0, 10) });
    } else {
      out.push({ name, type: prop.type, value: String(prop.value) });
    }
  }
  return { ok: true, properties: out };
}
