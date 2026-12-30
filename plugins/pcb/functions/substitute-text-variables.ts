/** Substitute `${VAR}` text variables; unknown names stay literal. */
export function substituteTextVariables(text: string, vars: Record<string, string>): string {
  return text.replace(/\$\{([^}]+)\}/g, (whole, name: string) => vars[name] ?? whole);
}
