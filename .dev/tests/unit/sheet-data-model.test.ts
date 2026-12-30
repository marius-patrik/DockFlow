import { describe, expect, test } from 'bun:test';
import type { DataModel } from '@dockflow/plugin-sheet/functions/sheet-data-model';
import { daxReferences } from '../../../packages/client/src/lib/dax-references';
import { evaluateDax } from '../../../packages/client/src/lib/evaluate-dax';
import { materializeCalculatedColumns } from '../../../packages/client/src/lib/materialize-calculated-columns';
import { normalizeDataModel } from '../../../packages/client/src/lib/normalize-data-model';
import { parseCubeCall } from '../../../packages/client/src/lib/parse-cube-call';
import { relationshipPath } from '../../../packages/client/src/lib/relationship-path';
import { validateDataModel } from '../../../packages/client/src/lib/validate-data-model';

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

describe('calculated-column materialisation (PLAN 86)', () => {
  const data = {
    Sales: [
      { OrderId: 1, ProductId: 10, RegionId: 100, Amount: 50 },
      { OrderId: 2, ProductId: 10, RegionId: 200, Amount: 70 },
      { OrderId: 3, ProductId: 99, RegionId: 100, Amount: null },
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

  test('materialises row by row, blank propagates, input rows untouched', () => {
    const result = materializeCalculatedColumns(model, data);
    expect(result.errors).toEqual([]);
    expect(result.data.Sales?.map((row) => row['Amount With Tax'])).toEqual([60.5, 84.7, null]);
    expect(data.Sales[0]).toEqual({ OrderId: 1, ProductId: 10, RegionId: 100, Amount: 50 });
  });

  test('dependency order, bare shorthand, RELATED and concatenation', () => {
    const chained: DataModel = {
      ...model,
      // Defined before the column it reads: materialisation must
      // order by dependency, not declaration.
      calculatedColumns: [
        {
          table: 'Sales',
          name: 'Taxed Label',
          expression: 'RELATED(Product[Name]) & ": " & [Amount With Tax]',
        },
        { table: 'Sales', name: 'Amount With Tax', expression: 'ROUND(Sales[Amount] * 1.21, 2)' },
        {
          table: 'Sales',
          name: 'Band',
          expression:
            'IF(ISBLANK(Sales[Amount]), "none", IF(Sales[Amount] >= 60 && NOT(ISBLANK([Amount With Tax])), "big", "small"))',
        },
      ],
    };
    expect(validateDataModel(chained).errors).toEqual([]);
    const result = materializeCalculatedColumns(chained, data);
    expect(result.errors).toEqual([]);
    // OrderId 3 has no Product row: RELATED is blank, concat keeps text.
    expect(result.data.Sales?.map((row) => row['Taxed Label'])).toEqual([
      'Widget: 60.5',
      'Widget: 84.7',
      ': ',
    ]);
    expect(result.data.Sales?.map((row) => row.Band)).toEqual(['small', 'big', 'none']);
  });

  test('scalar functions and logic operators in row and measure context', () => {
    const scalars: DataModel = {
      ...model,
      calculatedColumns: [
        {
          table: 'Sales',
          name: 'Score',
          expression:
            'IF(AND(Sales[Amount] > 40, OR(Sales[RegionId] = 200, Sales[OrderId] = 1)), ABS(-2) + DIVIDE(Sales[Amount], 10, 0), BLANK())',
        },
      ],
    };
    const result = materializeCalculatedColumns(scalars, data);
    expect(result.errors).toEqual([]);
    expect(result.data.Sales?.map((row) => row.Score)).toEqual([7, 9, null]);
    expect(
      evaluateDax('IF(ISBLANK(BLANK()), ROUND(2.5) + ROUND(-2.5, 0), 0)', model, data).value,
    ).toBe(0);
    expect(evaluateDax('"a" & BLANK() & 1', model, data).value).toBe('a1');
  });

  test('measures, aggregations and filters read calculated columns', () => {
    const withMeasure: DataModel = {
      ...model,
      measures: [
        { name: 'Taxed Total', table: 'Sales', expression: 'SUM(Sales[Amount With Tax])' },
      ],
    };
    expect(validateDataModel(withMeasure).errors).toEqual([]);
    expect(evaluateDax('[Taxed Total]', withMeasure, data).value).toBeCloseTo(145.2);
    expect(
      evaluateDax('CALCULATE(SUM(Sales[Amount]), Sales[Amount With Tax] > 70)', model, data).value,
    ).toBe(70);
    expect(
      evaluateDax('SUM(Sales[Amount])', model, data, [
        { table: 'Sales', column: 'Amount With Tax', op: '<', value: 70 },
      ]).value,
    ).toBe(50);
  });

  test('reference cycles refuse by name, independent columns still land', () => {
    const cyclic: DataModel = {
      ...model,
      calculatedColumns: [
        { table: 'Sales', name: 'A', expression: '[B] + 1' },
        { table: 'Sales', name: 'B', expression: 'Sales[A] + 1' },
        { table: 'Sales', name: 'Fine', expression: 'Sales[Amount] + 1' },
      ],
    };
    const validation = validateDataModel(cyclic).errors;
    expect(validation).toContain('calculated-column-cycle:Sales[A]');
    expect(validation).toContain('calculated-column-cycle:Sales[B]');
    const result = materializeCalculatedColumns(cyclic, data);
    expect(result.errors).toContain('calculated-column-cycle:Sales[A]');
    expect(result.errors).toContain('calculated-column-cycle:Sales[B]');
    expect(result.data.Sales?.map((row) => row.Fine)).toEqual([51, 71, null]);
    expect(Object.keys(result.data.Sales?.[0] ?? {})).toEqual([
      'OrderId',
      'ProductId',
      'RegionId',
      'Amount',
      'Fine',
    ]);
    // A measure reading the cycle refuses; an unrelated one still runs.
    expect(evaluateDax('SUM(Sales[A])', cyclic, data).error).toBe(
      'calculated-column-cycle:Sales[A]',
    );
    expect(evaluateDax('SUM(Sales[Amount])', cyclic, data).value).toBe(120);
  });

  test('out-of-subset row expressions refuse by name, even with no rows', () => {
    const broken: DataModel = {
      ...model,
      relationships: model.relationships.map((rel) =>
        rel.toTable === 'Region' ? { ...rel, active: false } : rel,
      ),
      calculatedColumns: [
        { table: 'Sales', name: 'Cross', expression: 'Product[Name]' },
        { table: 'Sales', name: 'Agg', expression: 'SUM(Sales[Amount])' },
        { table: 'Sales', name: 'ViaMeasure', expression: '[Total Sales] + 1' },
        { table: 'Sales', name: 'NoRel', expression: 'RELATED(Region[Name])' },
        { table: 'Sales', name: 'Wat', expression: 'WAT(Sales[Amount])' },
      ],
    };
    const result = materializeCalculatedColumns(broken, { ...data, Sales: [] });
    expect(result.errors).toEqual([
      'calculated-column:Sales[Cross]:calculated-column-cross-table:Sales->Product[Name]',
      'calculated-column:Sales[Agg]:calculated-column-aggregation:SUM',
      'calculated-column:Sales[ViaMeasure]:calculated-column-measure:[Total Sales]',
      'calculated-column:Sales[NoRel]:related-no-active-relationship:Sales->Region',
      'calculated-column:Sales[Wat]:unknown-function:WAT',
    ]);
    expect(evaluateDax('SUM(Sales[Agg])', broken, data).error).toBe(
      'calculated-column:Sales[Agg]:calculated-column-aggregation:SUM',
    );
  });

  test('duplicate calculated columns and unknown bare measures validate by name', () => {
    const duplicates: DataModel = {
      ...model,
      measures: [{ name: 'Amount With Tax', table: 'Sales', expression: '[Missing] + 1' }],
      calculatedColumns: [
        { table: 'Sales', name: 'Amount With Tax', expression: '1' },
        { table: 'Sales', name: 'amount with tax', expression: '2' },
      ],
    };
    const errors = validateDataModel(duplicates).errors;
    expect(errors).toContain('duplicate-column:Sales[amount with tax]');
    expect(errors).toContain('measure-name-collides-with-column:Sales[Amount With Tax]');
    expect(errors).toContain('unknown-measure:Missing');
  });
});
