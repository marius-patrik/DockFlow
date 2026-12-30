import { todoRowIsBacklogLater } from './todo-row-is-backlog-later';
import { todoRowIsEditorParity } from './todo-row-is-editor-parity';

export function todoRowIsBacklog(cells: string[]): boolean {
  return todoRowIsEditorParity(cells) || todoRowIsBacklogLater(cells);
}
