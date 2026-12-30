import type { DocumentObject, ObjectArrange } from './arrange';
import { normalizeObjectArrange } from './normalize-object-arrange';

let groupCounter = 0;

/** Group the selected objects; ungroup clears; regroup reuses last id. */
export function groupObjects(
  objects: DocumentObject[],
  indexes: number[],
  mode: 'group' | 'ungroup' | 'regroup',
  lastGroupId?: string | null,
): { arranges: ObjectArrange[]; groupId: string | null } {
  const groupId =
    mode === 'ungroup'
      ? null
      : mode === 'regroup' && lastGroupId
        ? lastGroupId
        : `group-${++groupCounter}`;
  return {
    groupId,
    arranges: objects.map((object) =>
      indexes.includes(object.index)
        ? normalizeObjectArrange({ ...object.arrange, groupId })
        : object.arrange,
    ),
  };
}
