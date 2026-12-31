import { matchesSearch } from '@dockflow/lib/matches-search';
import type { ThemeVariable } from '@dockflow/lib/theme';

export function groupThemeVariables(
  variables: ThemeVariable[],
  query: string,
): { group: string; variables: ThemeVariable[] }[] {
  const groups = new Map<string, ThemeVariable[]>();
  for (const variable of variables) {
    if (!matchesSearch(query, [variable.label, variable.name, variable.group])) continue;
    const list = groups.get(variable.group) ?? [];
    list.push(variable);
    groups.set(variable.group, list);
  }
  return [...groups.entries()].map(([group, vars]) => ({ group, variables: vars }));
}
