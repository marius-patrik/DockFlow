# Sheet requirements — Data > Forecast <!-- req:sheet-forecast-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-forecast-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Data > Forecast). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Contract <!-- req:sheet-forecast-0003 -->

- Server ETS engine `packages/server/src/sheet-forecast.ts`: additive Holt-Winters <!-- req:sheet-forecast-0004 -->
  (level/trend/seasonal), alpha/beta/gamma fitted by SSE grid search.
  Seasonality: 0 = none, 1 = detect (period scan, kept only when it beats
  the non-seasonal fit), >1 = manual period. Data completion: 0 = zeros,
  1 = linear interpolation. Duplicate timeline points aggregated
  (1 average, 2 count, 3 counta, 4 max, 5 median, 6 min, 7 sum — Excel
  aggregation codes). Irregular timelines are regularised to the smallest
  step; missing steps filled per completion mode.
- Calc functions (Excel argument order): `FORECAST.ETS`, <!-- req:sheet-forecast-0005 -->
  `FORECAST.ETS.CONFINT`, `FORECAST.ETS.SEASONALITY`,
  `FORECAST.ETS.STAT` (stat types 1 alpha, 2 beta, 3 gamma, 4 MASE,
  5 SMAPE, 6 MAE, 7 RMSE, 8 step size). Confidence interval from
  residual RMSE and the normal quantile, widening with horizon.
- `sheet.createForecastSheet`: new Forecast sheet with Timeline / Actual / <!-- req:sheet-forecast-0006 -->
  Forecast / Lower / Upper table. Forecast and bounds are live
  `FORECAST.ETS` / `FORECAST.ETS.CONFINT` formulas referencing the source
  ranges, so editing history re-forecasts. Options: forecast start/end
  (horizon steps), confidence level, seasonality detect/manual/none,
  fill missing points, aggregate duplicates, chart type line/column.
- Chart: generic worksheet `charts` model (kind, title, category range, <!-- req:sheet-forecast-0007 -->
  named series ranges) persisted on the forecast sheet; sidebar renders
  an SVG preview (line or column) of actual vs forecast with confidence
  band from the server preview. Grid-embedded chart rendering is the
  Charts section's work, noted in parity.
- `sheet.forecastPreview`: same options, no mutation; returns series, <!-- req:sheet-forecast-0008 -->
  detected seasonality, fitted parameters and error stats for the dialog.
- Sidebar section with EN/CS/SK strings; whats-new; parity; PLAN row; <!-- req:sheet-forecast-0009 -->
  requests log. Unit tests for engine, functions and sheet generation.

## Honest limits <!-- req:sheet-forecast-0010 -->

Excel's ETS uses AAA model selection; Dockflow fits additive <!-- req:sheet-forecast-0011 -->
Holt-Winters only. Numbers will differ from Excel's in detail while the
semantics (options, formulas, stats) match.
