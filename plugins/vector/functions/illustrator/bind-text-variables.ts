/** Text variables: {{name}} bound from a variable map (§19 bridge). */
export function bindTextVariables(
  text: string,
  variables: Record<string, string>,
): { text: string; missing: string[] } {
  const missing: string[] = [];
  const bound = text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, name: string) => {
    const value = variables[name];
    if (value !== undefined) return value;
    missing.push(name);
    return `{{${name}}}`;
  });
  return { text: bound, missing };
}
