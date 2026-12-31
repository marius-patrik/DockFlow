/**
 * Expand path variables in KiCad syntax: `${KICAD9_3DMODEL_DIR}/x`,
 * `${KIPRJMOD}` (project dir), plus caller-supplied environment.
 */
export function expandPathVariables(
  path: string,
  vars: Record<string, string>,
  projectDir = '',
): string {
  return path.replace(/\$\{([^}]+)\}/g, (whole, name: string) => {
    if (name === 'KIPRJMOD') return projectDir;
    return vars[name] ?? whole;
  });
}
