import type { Schematic } from './schematic';

export function removeNetClassDirective(
  schematic: Schematic,
  uuid: string,
): { schematic: Schematic; removed: boolean; message: string } {
  const existing = schematic.labels.find(
    (label) => label.uuid === uuid && label.kind === 'netclass_flag',
  );
  if (!existing) return { schematic, removed: false, message: 'Directive not found.' };
  return {
    schematic: { ...schematic, labels: schematic.labels.filter((label) => label.uuid !== uuid) },
    removed: true,
    message: `Removed ${existing.netClass ?? existing.text} directive.`,
  };
}
