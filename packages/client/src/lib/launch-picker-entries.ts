import type { LaunchFile } from '@dockflow/plugin-code/functions/debug-launch';

/** Picker order: presentation group/order, hidden entries excluded. */
export function launchPickerEntries(
  file: LaunchFile,
): Array<{ name: string; kind: 'configuration' | 'compound' }> {
  const entries = [
    ...file.configurations.map((config) => ({
      name: config.name,
      kind: 'configuration' as const,
      group: config.presentation?.group ?? '',
      order: config.presentation?.order ?? 0,
      hidden: config.presentation?.hidden ?? false,
    })),
    ...file.compounds.map((compound) => ({
      name: compound.name,
      kind: 'compound' as const,
      group: compound.presentation?.group ?? '',
      order: compound.presentation?.order ?? 0,
      hidden: compound.presentation?.hidden ?? false,
    })),
  ];
  return entries
    .filter((entry) => !entry.hidden)
    .sort(
      (a, b) => a.group.localeCompare(b.group) || a.order - b.order || a.name.localeCompare(b.name),
    )
    .map(({ name, kind }) => ({ name, kind }));
}
