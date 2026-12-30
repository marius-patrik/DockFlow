import { atom } from '../atom';
import { list } from '../list';
import type { SList } from '../sexpr';

export function colorNode(hex: string): SList {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return list(
    atom('color'),
    atom((value >> 16) & 255),
    atom((value >> 8) & 255),
    atom(value & 255),
    atom(1),
  );
}
