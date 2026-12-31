import { TODO_PATHS } from './todo-table';

export const isTodoPath = (p: string) => TODO_PATHS.has(p.replace(/^\.\//, ''));
