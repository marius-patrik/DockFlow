import type { TableCellModel } from './tables';

export function emptyCell(text = ''): TableCellModel {
  return {
    text,
    colspan: 1,
    rowspan: 1,
    shading: null,
    verticalAlign: 'top',
    textDirection: 'horizontal',
  };
}
