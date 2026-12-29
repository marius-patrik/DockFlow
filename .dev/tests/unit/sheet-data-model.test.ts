import { describe, expect, test } from 'bun:test';
import {
  type DataModel,
  daxReferences,
  normalizeDataModel,
  relationshipPath,
  validateDataModel,
} from '../../../packages/client/src/lib/sheet-data-model';

const model: DataModel = {
  tables: [
    { name: 'Sales', columns: ['OrderId', 'ProductId', 'RegionId', 'Amount'] },
    { name: 'Product', columns: ['ProductId', 'Name'] },
    { name: 'Region', columns: ['RegionId', 'Name'] },
  ],
  relationships: [
    {
      fromTable: 'Sales',
      fromColumn: 'ProductId',
      toTable: 'Product',
      toColumn: 'ProductId',
      active: true,
      crossFilter: 'single',
    },
    {
      fromTable: 'Sales',
      fromColumn: 'RegionId',
      toTable: 'Region',
      toColumn: 'RegionId',
      active: true,
      crossFilter: 'both',
    },
  ],
  measures: [{ name: 'Total Sales', table: 'Sales', expression: 'SUM(Sales[Amount])' }],
  calculatedColumns: [
    { table: 'Sales', name: 'Amount With Tax', expression: 'Sales[Amount] * 1.21' },
  ],
};

describe('sheet data model', () => {
  test('a sound star schema validates clean', () => {
    expect(validateDataModel(model)).toEqual({ errors: [], warnings: [] });
  });

  test('normalize is defensive and defaults active single-direction', () => {
    expect(normalizeDataModel(null)).toEqual({
      tables: [],
      relationships: [],
      measures: [],
      calculatedColumns: [],
    });
    const parsed = normalizeDataModel({
      tables: [{ name: ' Sales ', columns: ['Amount', ''] }],
      relationships: [{ fromTable: 'Sales', fromColumn: 'Amount', toTable: 'X', toColumn: 'Id' }],
    });
    expect(parsed.tables).toEqual([{ name: 'Sales', columns: ['Amount'] }]);
    expect(parsed.relationships[0]).toMatchObject({ active: true, crossFilter: 'single' });
  });

  test('dax references split column refs from measure refs', () => {
    expect(daxReferences("SUM(Sales[Amount]) + [Total Sales] + 'Order Details'[Qty]")).toEqual({
      columns: [
        { table: 'Sales', column: 'Amount' },
        { table: 'Order Details', column: 'Qty' },
      ],
      measures: ['Total Sales'],
    });
  });

  test('broken models name every problem', () => {
    const broken: DataModel = {
      tables: [
        { name: 'Sales', columns: ['Amount', 'amount'] },
        { name: 'sales', columns: [] },
        { name: 'Orphan', columns: ['Id'] },
      ],
      relationships: [
        {
          fromTable: 'Sales',
          fromColumn: 'Missing',
          toTable: 'Nowhere',
          toColumn: 'Id',
          active: true,
          crossFilter: 'single',
        },
        {
          fromTable: 'Sales',
          fromColumn: 'Amount',
          toTable: 'Sales',
          toColumn: 'Amount',
          active: false,
          crossFilter: 'single',
        },
      ],
      measures: [
        { name: 'Amount', table: 'Sales', expression: 'SUM(Sales[Nope])' },
        { name: 'Empty', table: 'Sales', expression: '  ' },
        { name: 'Unbalanced', table: 'Sales', expression: 'SUM(Sales[Amount]' },
      ],
      calculatedColumns: [{ table: 'Sales', name: 'Amount', expression: '1' }],
    };
    const { errors, warnings } = validateDataModel(broken);
    expect(errors).toContain('duplicate-column:Sales[amount]');
    expect(errors).toContain('duplicate-table:sales');
    expect(errors).toContain('unknown-column:Sales[Missing]');
    expect(errors).toContain('unknown-table:Nowhere');
    expect(errors).toContain('self-relationship:Sales[Amount]->Sales[Amount]');
    expect(errors).toContain('measure-name-collides-with-column:Sales[Amount]');
    expect(errors).toContain('unknown-column:Sales[Nope]');
    expect(errors).toContain('empty-expression:measure:Empty');
    expect(errors).toContain('unbalanced-expression:measure:Unbalanced');
    expect(errors).toContain('duplicate-column:Sales[Amount]');
    expect(warnings).toContain('unrelated-table:Orphan');
  });

  test('only one active relationship per pair, active cycles refuse', () => {
    const rel = (fromTable: string, toTable: string, active = true) => ({
      fromTable,
      fromColumn: 'Id',
      toTable,
      toColumn: 'Id',
      active,
      crossFilter: 'single' as const,
    });
    const tables = ['A', 'B', 'C'].map((name) => ({ name, columns: ['Id'] }));
    const duplicate: DataModel = {
      tables,
      relationships: [rel('A', 'B'), rel('B', 'A'), rel('A', 'C', false)],
      measures: [],
      calculatedColumns: [],
    };
    expect(validateDataModel(duplicate).errors).toContain(
      'multiple-active-relationships:B[Id]->A[Id]',
    );
    const cycle: DataModel = {
      tables,
      relationships: [rel('A', 'B'), rel('B', 'C'), rel('C', 'A')],
      measures: [],
      calculatedColumns: [],
    };
    expect(validateDataModel(cycle).errors).toContain('active-relationship-cycle');
  });

  test('filter paths respect direction and inactive relationships', () => {
    expect(relationshipPath(model, 'Product', 'Sales')).toEqual(['Product', 'Sales']);
    expect(relationshipPath(model, 'sales', 'sales')).toEqual(['Sales']);
    expect(relationshipPath(model, 'Sales', 'Product')).toBeNull();
    expect(relationshipPath(model, 'Region', 'Sales')).toEqual(['Region', 'Sales']);
    expect(relationshipPath(model, 'Sales', 'Region')).toEqual(['Sales', 'Region']);
    expect(relationshipPath(model, 'Region', 'Product')).toBeNull();
    expect(relationshipPath(model, 'Nope', 'Sales')).toBeNull();
    const inactive: DataModel = {
      ...model,
      relationships: model.relationships.map((rel) => ({ ...rel, active: false })),
    };
    expect(relationshipPath(inactive, 'Product', 'Sales')).toBeNull();
  });
});
