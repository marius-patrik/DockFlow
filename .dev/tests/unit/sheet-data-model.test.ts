import { describe, expect, test } from 'bun:test';
import {
  type DataModel,
  daxReferences,
  evaluateDax,
  normalizeDataModel,
  parseCubeCall,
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

describe('DAX evaluation (PLAN 86)', () => {
  const data = {
    Sales: [
      { OrderId: 1, ProductId: 10, RegionId: 100, Amount: 50 },
      { OrderId: 2, ProductId: 10, RegionId: 200, Amount: 70 },
      { OrderId: 3, ProductId: 20, RegionId: 100, Amount: 30 },
      { OrderId: 4, ProductId: 20, RegionId: 100, Amount: null },
    ],
    Product: [
      { ProductId: 10, Name: 'Widget' },
      { ProductId: 20, Name: 'Gadget' },
    ],
    Region: [
      { RegionId: 100, Name: 'North' },
      { RegionId: 200, Name: 'South' },
    ],
  };

  test('aggregations, arithmetic and measure references', () => {
    expect(evaluateDax('SUM(Sales[Amount])', model, data)).toEqual({ value: 150, error: null });
    expect(evaluateDax('[Total Sales] / COUNTROWS(Sales)', model, data).value).toBe(37.5);
    expect(evaluateDax('AVERAGE(Sales[Amount])', model, data).value).toBe(50);
    expect(evaluateDax('DISTINCTCOUNT(Sales[ProductId])', model, data).value).toBe(2);
    expect(evaluateDax('COUNT(Sales[Amount])', model, data).value).toBe(3);
    expect(evaluateDax("SUM('Sales'[Amount]) + 1", model, data).value).toBe(151);
  });

  test('filter context propagates one-to-many, CALCULATE and ALL override', () => {
    const north = [{ table: 'Region', column: 'Name', op: '=' as const, value: 'North' }];
    expect(evaluateDax('SUM(Sales[Amount])', model, data, north).value).toBe(80);
    expect(
      evaluateDax('CALCULATE(SUM(Sales[Amount]), Product[Name] = "Widget")', model, data).value,
    ).toBe(120);
    expect(
      evaluateDax('CALCULATE(SUM(Sales[Amount]), ALL(Region))', model, data, north).value,
    ).toBe(150);
    expect(
      evaluateDax('CALCULATE(SUM(Sales[Amount]), Sales[Amount] > 40)', model, data).value,
    ).toBe(120);
  });

  test('DIVIDE and IF are blank-safe', () => {
    expect(evaluateDax('DIVIDE(1, 0)', model, data).value).toBeNull();
    expect(evaluateDax('DIVIDE(1, 0, -1)', model, data).value).toBe(-1);
    expect(evaluateDax('IF(SUM(Sales[Amount]) > 100, "big", "small")', model, data).value).toBe(
      'big',
    );
  });

  test('unknowns, cycles and bare columns refuse by name', () => {
    expect(evaluateDax('SUM(Sales[Nope])', model, data).error).toBe('unknown-column:Sales[Nope]');
    expect(evaluateDax('SUM(Nope[Amount])', model, data).error).toBe('unknown-table:Nope');
    expect(evaluateDax('[Missing]', model, data).error).toBe('unknown-measure:Missing');
    expect(evaluateDax('Sales[Amount]', model, data).error).toBe(
      'column-outside-aggregation:Sales[Amount]',
    );
    expect(evaluateDax('WAT(Sales[Amount])', model, data).error).toBe('unknown-function:WAT');
    const cyclic: DataModel = {
      ...model,
      measures: [
        { name: 'A', table: 'Sales', expression: '[B] + 1' },
        { name: 'B', table: 'Sales', expression: '[A] + 1' },
      ],
    };
    expect(evaluateDax('[A]', cyclic, data).error).toBe('measure-cycle:A');
    expect(evaluateDax('SUM(', model, data).error).toStartWith('dax-parse:');
  });

  test('CUBE calls parse into connection and members', () => {
    expect(parseCubeCall('CUBEMEMBER("Sales", "[Product].[Widget]", "Widget")')).toEqual({
      function: 'CUBEMEMBER',
      connection: 'Sales',
      arguments: ['"[Product].[Widget]"'],
      caption: 'Widget',
      error: null,
    });
    expect(parseCubeCall('CUBEVALUE("Sales", A1, "[Measures].[Amount]")')).toMatchObject({
      function: 'CUBEVALUE',
      connection: 'Sales',
      arguments: ['A1', '"[Measures].[Amount]"'],
      error: null,
    });
    expect(parseCubeCall('CUBESETCOUNT(A1)')).toMatchObject({
      function: 'CUBESETCOUNT',
      error: null,
    });
    expect(parseCubeCall('SUM(A1:A2)')).toBeNull();
    expect(parseCubeCall('CUBEMEMBER("Sales")')?.error).toBe('cube-argument-count:CUBEMEMBER:1');
    expect(parseCubeCall('CUBEWAT("Sales", "x")')?.error).toBe('unknown-cube-function:CUBEWAT');
  });
});
