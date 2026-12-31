import type { ProjectField } from '@dockflow/lib/github-projects';

/** The field a board groups by: Status when present, else first single-select. */
export function boardGroupField(fields: ProjectField[]): ProjectField | null {
  return (
    fields.find((field) => field.dataType === 'SINGLE_SELECT' && field.name === 'Status') ??
    fields.find((field) => field.dataType === 'SINGLE_SELECT') ??
    null
  );
}
