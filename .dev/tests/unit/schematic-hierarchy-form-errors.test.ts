import { describe, expect, test } from 'bun:test';
import { schematicHierarchyFormErrors } from '../../../packages/client/src/lib/kicad/schematic-hierarchy-form-errors';

const messages = {
  required: 'Enter a value.',
  sheetName: 'New sheet name',
  sheetFromSelection: 'Sheet from selection',
  selectSymbolsFirst: 'Select symbols in the schematic first.',
  pinName: 'New sheet pin name',
};
const blank = { sheetName: '', selectedSymbolCount: 0, pinName: '' };

describe('schematicHierarchyFormErrors', () => {
  test('blank sheet name explains itself, a name clears it', () => {
    expect(schematicHierarchyFormErrors('sheet', blank, messages)).toEqual([
      { fieldId: 'kicad-sheet-name', label: 'New sheet name', message: messages.required },
    ]);
    expect(
      schematicHierarchyFormErrors('sheet', { ...blank, sheetName: 'Power' }, messages),
    ).toEqual([]);
  });

  test('sheet from selection explains blank name, then empty selection, then passes', () => {
    expect(schematicHierarchyFormErrors('sheetFromSelection', blank, messages)).toEqual([
      { fieldId: 'kicad-sheet-name', label: 'New sheet name', message: messages.required },
    ]);
    expect(
      schematicHierarchyFormErrors(
        'sheetFromSelection',
        { ...blank, sheetName: 'Power' },
        messages,
      ),
    ).toEqual([
      {
        fieldId: 'kicad-sheet-name',
        label: 'Sheet from selection',
        message: messages.selectSymbolsFirst,
      },
    ]);
    expect(
      schematicHierarchyFormErrors(
        'sheetFromSelection',
        { ...blank, sheetName: 'Power', selectedSymbolCount: 3 },
        messages,
      ),
    ).toEqual([]);
  });

  test('blank pin name explains itself, a name clears it', () => {
    expect(schematicHierarchyFormErrors('pin', blank, messages)).toEqual([
      {
        fieldId: 'kicad-sheet-pin-name',
        label: 'New sheet pin name',
        message: messages.required,
      },
    ]);
    expect(schematicHierarchyFormErrors('pin', { ...blank, pinName: 'VCC' }, messages)).toEqual([]);
  });
});
