import { TABLE_NAME_RE, WORKSPACE_DATA_TABLES } from './workspace-data';

export function assertWorkspaceDataTable(table: string): string {
  if (!TABLE_NAME_RE.test(table) || !WORKSPACE_DATA_TABLES.includes(table)) {
    throw new Error(`not a workspace data table: ${JSON.stringify(table)}`);
  }
  return table;
}
