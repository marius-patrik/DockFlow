export function substituteProperties(text: string, properties: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_match, key: string) => properties[key] ?? `{${key}}`);
}
