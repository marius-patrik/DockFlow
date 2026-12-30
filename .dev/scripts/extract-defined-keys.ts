/** Defined keys from the parsed settings.yaml schema, in schema order. */
export function extractDefinedKeys(schema: unknown): string[] {
  const sections = (schema as { sections?: unknown }).sections;
  if (!Array.isArray(sections)) throw new Error('settings.yaml: sections must be an array');
  const keys: string[] = [];
  for (const section of sections) {
    const fields = (section as { fields?: unknown }).fields;
    if (!Array.isArray(fields)) throw new Error('settings.yaml: section.fields must be an array');
    for (const field of fields) {
      const key = (field as { key?: unknown }).key;
      if (typeof key !== 'string' || !key) {
        throw new Error('settings.yaml: every field needs a string key');
      }
      keys.push(key);
    }
  }
  return keys;
}
