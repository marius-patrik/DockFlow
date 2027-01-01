import { uniqueName } from './unique-name';

/**
 * Suggested name for a new table (.agents/requirements/ux-phase33.md):
 * `new_table`, uniquified snake_case against the schema's existing
 * tables (`new_table_2`, …) so Create never collides on submit.
 */
export function suggestTableName(existingTables?: string[] | undefined): string {
  const taken = (Array.isArray(existingTables) ? existingTables : []).filter(
    (name): name is string => typeof name === 'string',
  );
  return uniqueName('new_table', taken, '_');
}
