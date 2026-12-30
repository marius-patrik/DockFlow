import {
  type AssemblyVariant,
  STANDARD_FIELD_NAMES,
  type VariantOverride,
} from './schematic-fields';

const isStandard = (name: string) =>
  STANDARD_FIELD_NAMES.some((standard) => standard.toLowerCase() === name.toLowerCase());

/** Junk-tolerant variant list normalisation (panel persistence + API input). */
export function normalizeVariants(input: unknown): AssemblyVariant[] {
  if (!Array.isArray(input)) return [];
  const variants: AssemblyVariant[] = [];
  const seen = new Set<string>();
  for (const entry of input.slice(0, 64)) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name.trim().slice(0, 80) : '';
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const overrides: Record<string, VariantOverride> = {};
    if (record.overrides && typeof record.overrides === 'object') {
      for (const [reference, raw] of Object.entries(
        record.overrides as Record<string, unknown>,
      ).slice(0, 10000)) {
        if (!raw || typeof raw !== 'object') continue;
        const source = raw as Record<string, unknown>;
        const override: VariantOverride = {};
        if (typeof source.dnp === 'boolean') override.dnp = source.dnp;
        if (typeof source.value === 'string') override.value = source.value.slice(0, 200);
        if (typeof source.footprint === 'string') {
          override.footprint = source.footprint.slice(0, 300);
        }
        if (source.fields && typeof source.fields === 'object') {
          const fields: Record<string, string> = {};
          for (const [field, value] of Object.entries(
            source.fields as Record<string, unknown>,
          ).slice(0, 64)) {
            if (typeof value === 'string' && !isStandard(field)) {
              fields[field.slice(0, 80)] = value.slice(0, 500);
            }
          }
          if (Object.keys(fields).length) override.fields = fields;
        }
        if (Object.keys(override).length) overrides[reference.slice(0, 64)] = override;
      }
    }
    variants.push({
      name,
      ...(typeof record.description === 'string' && record.description
        ? { description: record.description.slice(0, 500) }
        : {}),
      overrides,
    });
  }
  return variants;
}
