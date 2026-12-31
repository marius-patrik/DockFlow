import type { SymbolField } from './symbol-editor-types';

export function defaultFields(symbol: {
  name: string;
  referencePrefix: string;
  footprint: string;
  datasheet: string;
  description: string;
}): SymbolField[] {
  const field = (name: string, value: string, y: number, visible: boolean): SymbolField => ({
    name,
    value,
    visible,
    x: 0,
    y,
    size: 1.27,
    bold: false,
    italic: false,
  });
  return [
    field('Reference', symbol.referencePrefix, 5.08, true),
    field('Value', symbol.name, -5.08, true),
    field('Footprint', symbol.footprint, -7.62, false),
    field('Datasheet', symbol.datasheet || '~', -10.16, false),
    field('Description', symbol.description, -12.7, false),
  ];
}
