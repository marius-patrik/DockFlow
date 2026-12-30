import type { PathVariable } from './project-lifecycle';

/** Path variables editor model: global + project scope, project wins. */
export function mergePathVariables(
  globalVars: Record<string, string>,
  projectVars: Record<string, string>,
): { variables: PathVariable[]; effective: Record<string, string>; errors: string[] } {
  const errors: string[] = [];
  const validName = /^[A-Z][A-Z0-9_]*$/;
  const variables: PathVariable[] = [];
  const effective: Record<string, string> = {};
  for (const [name, value] of Object.entries(globalVars)) {
    if (!validName.test(name)) errors.push(`Invalid path variable name: ${name}`);
    variables.push({ name, value, scope: 'global', shadowsGlobal: false });
    effective[name] = value;
  }
  for (const [name, value] of Object.entries(projectVars)) {
    if (!validName.test(name)) errors.push(`Invalid path variable name: ${name}`);
    variables.push({
      name,
      value,
      scope: 'project',
      shadowsGlobal: name in globalVars,
    });
    effective[name] = value;
  }
  variables.sort((a, b) => a.name.localeCompare(b.name) || a.scope.localeCompare(b.scope));
  return { variables, effective, errors };
}
