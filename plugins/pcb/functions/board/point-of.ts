import type { SList } from '../sexpr';
import { num } from './num';

export const pointOf = (node: SList | undefined): [number, number] => [num(node, 1), num(node, 2)];
