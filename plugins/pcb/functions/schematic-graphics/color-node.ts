import { atom } from '../atom';
import { list } from '../list';
import type { SList } from '../sexpr';

export function colorNode(hex: string): SList {
  const v = Number.parseInt(hex.replace('#', ''), 16) || 0;
  return list(atom('color'), atom((v >> 16) & 255), atom((v >> 8) & 255), atom(v & 255), atom(1));
}
