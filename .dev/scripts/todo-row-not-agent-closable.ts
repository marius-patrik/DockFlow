import { NOT_AGENT_CLOSABLE_MARKER } from './todo-table';

export function todoRowNotAgentClosable(cells: string[]): boolean {
  return (cells[5] ?? '').includes(NOT_AGENT_CLOSABLE_MARKER);
}
