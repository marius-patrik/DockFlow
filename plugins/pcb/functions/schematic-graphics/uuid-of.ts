import { childList } from '../child-list';
import { scalarAt } from '../scalar-at';
import type { SList } from '../sexpr';

export const uuidOf = (node: SList, fallback: string) =>
  scalarAt(childList(node, 'uuid') ?? node, 1) ?? fallback;
