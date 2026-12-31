import type { ProjectColumn, ProjectField, ProjectItem } from '@dockflow/lib/github-projects';
import { fieldValueOf } from './field-value-of';

/**
 * Board columns for a single-select field (Status by default): one
 * column per option in field order, plus a trailing "No value" column
 * when any item is unset. Without a field, one column holds everything.
 */
export function groupItemsBySingleSelect(
  items: ProjectItem[],
  field: ProjectField | null,
): ProjectColumn[] {
  if (field?.dataType !== 'SINGLE_SELECT') {
    return [{ key: 'all', label: 'Items', color: 'GRAY', items: [...items] }];
  }
  const columns: ProjectColumn[] = field.options.map((option) => ({
    key: option.id,
    label: option.name,
    color: option.color,
    items: [],
  }));
  const byOption = new Map(columns.map((column) => [column.key, column]));
  const unset: ProjectItem[] = [];
  for (const item of items) {
    const optionId = fieldValueOf(item, field.id)?.optionId;
    const column = optionId ? byOption.get(optionId) : undefined;
    if (column) column.items.push(item);
    else unset.push(item);
  }
  if (unset.length) columns.push({ key: '', label: 'No value', color: 'GRAY', items: unset });
  return columns;
}
