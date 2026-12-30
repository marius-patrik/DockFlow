import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { confidenceHalfWidth } from '../../../packages/server/src/confidence-half-width';
import { createForecastSheet } from '../../../packages/server/src/create-forecast-sheet';
import { detectSeasonality } from '../../../packages/server/src/detect-seasonality';
import { etsStat } from '../../../packages/server/src/ets-stat';
import { forecastHorizon } from '../../../packages/server/src/forecast-horizon';
import { forecastPreview } from '../../../packages/server/src/forecast-preview';
import { prepareSeries } from '../../../packages/server/src/prepare-series';
import { resolveFit } from '../../../packages/server/src/resolve-fit';
import { SheetCalculator } from '../../../packages/server/src/sheet-calc';

const seasonal = Array.from({ length: 24 }, (_, i) => 100 + i * 2 + [0, 20, -10, 5][i % 4]!);

function workbook(): SheetWorkbook {
  const wb = blankWorkbook('Forecast');
  const cellData: Record<string, Record<string, { v: number }>> = {};
  seasonal.forEach((v, i) => {
    cellData[String(i)] = { '0': { v: i + 1 }, '1': { v } };
  });
  wb.sheets['sheet-1']!.cellData = cellData;
  return wb;
}

describe('sheet forecast (slice 21)', () => {
  test('prepareSeries aggregates duplicates and fills missing points', () => {
    const interpolated = prepareSeries([1, 2, 2, 4], [10, 20, 40, 70], {
      dataCompletion: 1,
      aggregation: 1,
    });
    expect(interpolated.timeline).toEqual([1, 2, 3, 4]);
    expect(interpolated.values).toEqual([10, 30, 50, 70]);
    const zeros = prepareSeries([1, 2, 4], [10, 20, 70], { dataCompletion: 0 });
    expect(zeros.values).toEqual([10, 20, 0, 70]);
    const summed = prepareSeries([1, 1, 2, 3], [5, 7, 20, 30], { aggregation: 7 });
    expect(summed.values).toEqual([12, 20, 30]);
  });

  test('detectSeasonality finds the quarterly pattern', () => {
    const series = prepareSeries(
      seasonal.map((_, i) => i + 1),
      seasonal,
    );
    expect(detectSeasonality(series)).toBe(4);
  });

  test('ETS forecast follows trend + seasonality, confidence widens', () => {
    const { series, fit } = resolveFit(
      seasonal.map((_, i) => i + 1),
      seasonal,
      { seasonality: 4 },
    );
    // Next point: 100 + 24*2 + 0 = 148 before smoothing noise.
    expect(forecastHorizon(fit, 1)).toBeCloseTo(148, 0);
    expect(confidenceHalfWidth(fit, 4, 0.95)).toBeGreaterThan(confidenceHalfWidth(fit, 1, 0.95));
    expect(confidenceHalfWidth(fit, 1, 0.99)).toBeGreaterThan(confidenceHalfWidth(fit, 1, 0.8));
    expect(etsStat(fit, series, 8)).toBe(1);
    expect(etsStat(fit, series, 1)).toBeGreaterThan(0);
    expect(etsStat(fit, series, 6)).toBeGreaterThanOrEqual(0);
    expect(() => etsStat(fit, series, 9)).toThrow('STAT');
  });

  test('FORECAST.ETS functions evaluate through the calc engine', () => {
    const wb = workbook();
    wb.sheets['sheet-1']!.cellData['0']!['3'] = {
      f: '=FORECAST.ETS(25,B1:B24,A1:A24,4)',
      v: 0,
    };
    wb.sheets['sheet-1']!.cellData['1']!['3'] = {
      f: '=FORECAST.ETS.SEASONALITY(B1:B24,A1:A24)',
      v: 0,
    };
    wb.sheets['sheet-1']!.cellData['2']!['3'] = {
      f: '=FORECAST.ETS.CONFINT(25,B1:B24,A1:A24,0.95,4)',
      v: 0,
    };
    wb.sheets['sheet-1']!.cellData['3']!['3'] = {
      f: '=FORECAST.ETS.STAT(B1:B24,A1:A24,8,4)',
      v: 0,
    };
    const calc = new SheetCalculator(wb);
    expect(calc.cellValue('sheet-1', 0, 3) as number).toBeCloseTo(148, 0);
    expect(calc.cellValue('sheet-1', 1, 3)).toBe(4);
    expect(calc.cellValue('sheet-1', 2, 3) as number).toBeGreaterThan(0);
    expect(calc.cellValue('sheet-1', 3, 3)).toBe(1);
  });

  test('createForecastSheet writes live-formula table + chart object', () => {
    const {
      workbook: out,
      sheetName,
      preview,
    } = createForecastSheet(workbook(), {
      timelineRange: 'A1:A24',
      valuesRange: 'B1:B24',
      horizon: 4,
      chartType: 'column',
    });
    expect(sheetName).toBe('Forecast');
    expect(preview.timeline).toHaveLength(28);
    expect(preview.seasonality).toBe(4);
    const sheet = Object.values(out.sheets).find((s) => s.name === 'Forecast');
    expect(sheet!.cellData['0']!['2']?.v).toBe('Forecast');
    expect(sheet!.cellData['28']!['2']?.f).toContain('FORECAST.ETS($A29');
    expect(sheet!.cellData['28']!['3']?.f).toContain('FORECAST.ETS.CONFINT');
    expect(sheet!.cellData['28']!['1']).toBeUndefined();
    expect(sheet?.charts[0]?.type).toBe('column');
    expect(sheet?.charts[0]?.series.map((s) => s.name)).toContain('Upper Confidence Bound');
    // Computed values land in the returned workbook.
    expect(typeof sheet!.cellData['28']!['2']?.v).toBe('number');
  });

  test('forecastPreview honours forecast start and rejects thin data', () => {
    const preview = forecastPreview(workbook(), {
      timelineRange: 'Sheet1!A1:A24',
      valuesRange: 'Sheet1!B1:B24',
      horizon: 2,
      forecastStart: 23,
    });
    expect(preview.actual[21]).not.toBeNull();
    expect(preview.actual[22]).toBeNull();
    expect(() =>
      forecastPreview(workbook(), { timelineRange: 'A1:A2', valuesRange: 'B1:B2' }),
    ).toThrow('at least 3');
  });
});
