import type { ProjectField } from '@dockflow/lib/github-projects';

/** The field a roadmap buckets by: first iteration, else first date field. */
export function roadmapField(fields: ProjectField[]): ProjectField | null {
  return (
    fields.find((field) => field.dataType === 'ITERATION') ??
    fields.find((field) => field.dataType === 'DATE') ??
    null
  );
}
