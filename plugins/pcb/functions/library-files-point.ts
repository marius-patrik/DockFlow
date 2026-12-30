import { num } from './library-files-num';
import type { SList } from './sexpr';

export const point = (node: SList | undefined): [number, number] => [num(node, 1), num(node, 2)];
