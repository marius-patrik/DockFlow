import { describe, expect, test } from 'bun:test';
import { evaluateCubeCall } from '../../../packages/client/src/lib/sheet-cube';
import type {
  DataModel,
  DataModelData,
} from '../../../packages/client/src/lib/sheet-data-model';

const model: DataModel = {
  tables: [
    { name: 'Sales', columns: ['OrderId', 'RegionId', 'Amount'] },
    { name: 'Region', columns: ['RegionId', 'Name', 'Manager'] },
  ],
  relationships: [
    {
      fromTable: 'Sales',
      fromColumn: 'RegionId',
      toTable: 'Region',
      toColumn: 'RegionId',
      active: true,
      crossFilter: 'single',
    },
  ],
  measures: [
    { name: 'Total Sales', table: 'Sales', expression: 'SUM(Sales[Amount])' },
    { name: 'Orders', table: 'Sales', expression: 'COUNTROWS(Sales)' },
  ],
  calculatedColumns: [],
};

const data: DataModelData = {
  Sales: [
    { OrderId: 1, RegionId: 1, Amount: 100 },
    { OrderId: 2, RegionId: 1, Amount: 50 },
    { OrderId: 3, RegionId: 2, Amount: 30 },
  ],
  Region: [
    { RegionId: 1, Name: 'North', Manager: 'Ada' },
    { RegionId: 2, Name: 'South', Manager: 'Ben' },
  ],
};

const run = (expression: string) => evaluateCubeCall(expression, model, data);

describe('sheet CUBE execution against the data model', () => {
  test('CUBEMEMBER resolves measure and dimension members with captions', () => {
    expect(run('CUBEMEMBER("Model", "[Measures].[Total Sales]")')).toMatchObject({
      value: 'Total Sales',
      error: null,
    });
    const member = run('CUBEMEMBER("Model", "[Region].[Name].&[North]", "Northern")');
    expect(member).toMatchObject({ value: 'Northern', caption: 'Northern', error: null });
    expect(member?.members[0]).toMatchObject({
      kind: 'dimension',
      table: 'Region',
      column: 'Name',
      value: 'North',
      expression: '[Region].[Name].&[North]',
    });
    // Caption form and bare measure shorthand resolve the same way.
    expect(run('CUBEMEMBER("Model", "[Region].[Name].[south]")')?.value).toBe('South');
    expect(run('CUBEMEMBER("Model", "[Orders]")')?.value).toBe('Orders');
  });

  test('CUBEVALUE evaluates the measure under dimension filters', () => {
    expect(
      run('CUBEVALUE("Model", "[Measures].[Total Sales]", "[Region].[Name].&[North]")'),
    ).toMatchObject({ value: 150, error: null });
    expect(run('CUBEVALUE("Model", "[Measures].[Total Sales]")')?.value).toBe(180);
    // A nested CUBEMEMBER call is a member, as in Excel.
    expect(
      run(
        'CUBEVALUE("Model", CUBEMEMBER("Model", "[Measures].[Orders]"), "[Region].[Name].&[South]")',
      )?.value,
    ).toBe(1);
  });

  test('CUBEVALUE refuses no measure, two measures and duplicate dimensions by name', () => {
    expect(run('CUBEVALUE("Model", "[Region].[Name].&[North]")')?.error).toBe(
      'cubevalue-no-measure',
    );
    expect(
      run('CUBEVALUE("Model", "[Measures].[Total Sales]", "[Measures].[Orders]")')?.error,
    ).toBe('cubevalue-multiple-measures:Total Sales,Orders');
    expect(
      run(
        'CUBEVALUE("Model", "[Measures].[Total Sales]", "[Region].[Name].&[North]", "[Region].[Name].&[South]")',
      )?.error,
    ).toBe('cubevalue-duplicate-dimension:Region.Name');
  });

  test('unknown members, tables, columns and measures refuse by name', () => {
    expect(run('CUBEMEMBER("Model", "[Region].[Name].&[East]")')?.error).toBe(
      'cube-member-unknown:Region.Name=East',
    );
    expect(run('CUBEMEMBER("Model", "[Planet].[Name].&[Earth]")')?.error).toBe(
      'cube-table-unknown:Planet',
    );
    expect(run('CUBEMEMBER("Model", "[Region].[Colour].&[Red]")')?.error).toBe(
      'cube-column-unknown:Region.Colour',
    );
    expect(run('CUBEMEMBER("Model", "[Measures].[Profit]")')?.error).toBe(
      'cube-measure-unknown:Profit',
    );
    expect(run('CUBEMEMBER("Model", "North")')?.error).toBe(
      'cube-member-malformed:"North"',
    );
  });

  test('CUBESET builds explicit and Children sets, deduplicated', () => {
    expect(
      run('CUBESET("Model", "{[Region].[Name].&[South],[Region].[Name].&[North],[Region].[Name].&[South]}")'),
    ).toMatchObject({ value: ['South', 'North'], error: null });
    expect(run('CUBESET("Model", "[Region].[Name].Children")')?.value).toEqual([
      'North',
      'South',
    ]);
    expect(run('CUBESET("Model", "[Measures].Members", "All measures")')).toMatchObject({
      value: ['Total Sales', 'Orders'],
      caption: 'All measures',
    });
    expect(
      run('CUBESET("Model", "{[Region].[Name].&[North],[Measures].[Orders]}")')?.error,
    ).toBe('cube-set-mixed-kinds');
  });

  test('CUBESET sort orders: alphabetical, natural and by measure', () => {
    expect(run('CUBESET("Model", "[Region].[Name].Children", "Regions", 4)')?.value).toEqual([
      'South',
      'North',
    ]);
    // Sort by Total Sales descending puts North (150) before South (30).
    expect(
      run(
        'CUBESET("Model", "[Region].[Name].Children", "Regions", 2, "[Measures].[Total Sales]")',
      )?.value,
    ).toEqual(['North', 'South']);
    expect(
      run(
        'CUBESET("Model", "[Region].[Name].Children", "Regions", 1, "[Measures].[Total Sales]")',
      )?.value,
    ).toEqual(['South', 'North']);
    expect(run('CUBESET("Model", "[Region].[Name].Children", "Regions", 9)')?.error).toBe(
      'cubeset-sort-order-unknown:9',
    );
    expect(run('CUBESET("Model", "[Region].[Name].Children", "Regions", 1)')?.error).toBe(
      'cubeset-sort-by-required',
    );
  });

  test('CUBESETCOUNT counts a nested CUBESET or a set expression', () => {
    expect(run('CUBESETCOUNT(CUBESET("Model", "[Region].[Name].Children"))')?.value).toBe(2);
    expect(run('CUBESETCOUNT("{[Measures].[Total Sales],[Measures].[Orders]}")')?.value).toBe(
      2,
    );
  });

  test('CUBERANKEDMEMBER picks by 1-based rank and refuses out of range', () => {
    expect(
      run('CUBERANKEDMEMBER("Model", "[Region].[Name].Children", 2)')?.value,
    ).toBe('South');
    expect(
      run('CUBERANKEDMEMBER("Model", "[Region].[Name].Children", 3)')?.error,
    ).toBe('cuberankedmember-rank-out-of-range:3:2');
    expect(
      run('CUBERANKEDMEMBER("Model", "[Region].[Name].Children", 0)')?.error,
    ).toBe('cuberankedmember-rank-out-of-range:0:2');
  });

  test('CUBEMEMBERPROPERTY reads a sibling column and Caption', () => {
    expect(
      run('CUBEMEMBERPROPERTY("Model", "[Region].[Name].&[North]", "Manager")')?.value,
    ).toBe('Ada');
    expect(
      run('CUBEMEMBERPROPERTY("Model", "[Region].[Name].&[North]", "Caption")')?.value,
    ).toBe('North');
    expect(
      run('CUBEMEMBERPROPERTY("Model", "[Region].[Name].&[North]", "Colour")')?.error,
    ).toBe('cubememberproperty-unknown:Region.Colour');
  });

  test('CUBEKPIMEMBER value is the measure; other KPI properties refuse by name', () => {
    expect(run('CUBEKPIMEMBER("Model", "Total Sales", 1)')?.value).toBe(180);
    expect(run('CUBEKPIMEMBER("Model", "Total Sales", 3)')?.error).toBe(
      'cubekpimember-property-unsupported:Total Sales:3',
    );
    expect(run('CUBEKPIMEMBER("Model", "Profit", 1)')?.error).toBe(
      'cube-measure-unknown:Profit',
    );
  });

  test('connection routing, non-CUBE and malformed calls', () => {
    expect(run('SUM(A1:A2)')).toBeNull();
    expect(
      evaluateCubeCall('CUBEMEMBER("Other", "[Orders]")', model, data, {
        connection: 'Model',
      })?.error,
    ).toBe('cube-connection-unknown:Other');
    expect(run('CUBEMEMBER("", "[Orders]")')?.error).toBe('cube-connection-empty:CUBEMEMBER');
    expect(run('CUBEFOO("Model")')?.error).toBe('unknown-cube-function:CUBEFOO');
  });
});
