import type { ThemeVariable } from '@dockflow/lib/theme';

/**
 * Registry chaining ("where used", styling §X): names of variables
 * whose dark/light defaults reference `name` via `var(--…)`, so
 * editing a base var shows which derived vars follow it.
 */
export function referencedBy(variables: ThemeVariable[], name: string): string[] {
  const pattern = new RegExp(`var\\(\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
  return variables
    .filter((variable) => variable.name !== name)
    .filter((variable) => pattern.test(variable.dark) || pattern.test(variable.light))
    .map((variable) => variable.name);
}
