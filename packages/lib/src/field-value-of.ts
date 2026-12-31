import type { ProjectFieldValue, ProjectItem } from '@dockflow/lib/github-projects';

export function fieldValueOf(item: ProjectItem, fieldId: string): ProjectFieldValue | null {
  return item.fieldValues.find((value) => value.fieldId === fieldId) ?? null;
}
