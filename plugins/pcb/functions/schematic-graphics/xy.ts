import { atom } from '../atom';
import { formatNumber } from '../format-number';
import { list } from '../list';

export const xy = ([x, y]: [number, number]) =>
  list(atom('xy'), atom(formatNumber(x)), atom(formatNumber(y)));
