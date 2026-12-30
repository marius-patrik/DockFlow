import { BACKLOG_LATER_MARKER } from './todo-table';

export function todoRowIsBacklogLater(cells: string[]): boolean {
  return (cells[5] ?? '').includes(BACKLOG_LATER_MARKER);
}
