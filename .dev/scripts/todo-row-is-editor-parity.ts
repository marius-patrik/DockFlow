import { EDITOR_PARITY_MARKER, LEGACY_BACKLOG_MARKER } from './todo-table';

export function todoRowIsEditorParity(cells: string[]): boolean {
  const status = cells[5] ?? '';
  return status.includes(EDITOR_PARITY_MARKER) || status.includes(LEGACY_BACKLOG_MARKER);
}
