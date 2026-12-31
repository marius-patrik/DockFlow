# Sheet requirements — Function library breadth + Insert Function <!-- req:sheet-functions-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-functions-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Formulas > Function Library). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Contract <!-- req:sheet-functions-0003 -->

- Engine: `packages/server/src/sheet-functions.ts` exports <!-- req:sheet-functions-0004 -->
  `evaluateExtendedFunction(name, values, grids): CellValue | undefined`
  (`undefined` = not an extended function, caller falls through to
  `#NAME?`). Pure, no I/O; errors are `FormulaError` with Excel codes.
  `sheet-calc.ts` delegates unknown names to it with flattened argument
  values plus per-argument grids (for matrix/database functions).
- Catalogue: `packages/client/src/lib/sheet-function-catalogue.ts` — data-only list of <!-- req:sheet-functions-0005 -->
  every supported function (name, category, signature, description),
  shared by server procedure and panel. Search is diacritics-folded.
- API: `sheet.functionCatalogue` (protected, auto-MCP) returns the <!-- req:sheet-functions-0006 -->
  catalogue, optionally filtered by `query`/`category`.
- Panel: Insert Function section in Sheet sidebar — search, category <!-- req:sheet-functions-0007 -->
  filter, signature + description, insert into the selected cell formula
  via the existing cell-edit path. EN/CS/SK strings.

## Coverage added <!-- req:sheet-functions-0008 -->

Math & Trig (SUBTOTAL, AGGREGATE, SUMSQ, SUMX2MY2/PY2, SUMXMY2, MROUND, <!-- req:sheet-functions-0009 -->
CEILING/FLOOR families, EVEN/ODD, QUOTIENT, GCD/LCM, FACT/FACTDOUBLE,
COMBIN/COMBINA, PERMUT/PERMUTATIONA, MULTINOMIAL, SQRTPI, ASIN..ATAN2,
hyperbolic + SEC/CSC/COT/SECH/CSCH/COTH, MDETERM/MINVERSE/MMULT/MUNIT,
ROMAN/ARABIC/BASE/DECIMAL), Statistical (AVERAGEA, GEOMEAN, HARMEAN,
TRIMMEAN, MAXA/MINA, RANK.EQ/AVG + RANK, PERCENTILE/QUARTILE INC/EXC,
PERCENTRANK, DEVSQ, AVEDEV, SKEW/SKEW.P, KURT, CORREL, COVARIANCE.S/P,
PEARSON, RSQ, SLOPE, INTERCEPT, STEYX, FORECAST.LINEAR), Logical
(TRUE/FALSE already), Text (TEXTBEFORE/AFTER/SPLIT first value, NUMBERVALUE,
DOLLAR, FIXED, CLEAN, CHAR/CODE, UNICHAR/UNICODE, T, REGEXTEST/EXTRACT/
REPLACE), Date & Time (WEEKNUM, ISOWEEKNUM, DATEVALUE, TIMEVALUE, DATEDIF,
YEARFRAC, DAYS360, NETWORKDAYS/INTL, WORKDAY/INTL), Lookup (LOOKUP,
ROWS/COLUMNS, ADDRESS, FORMULATEXT n/a — needs ref, HYPERLINK value),
Financial (PV/FV/PMT/IPMT/PPMT/NPER/RATE/NPV/IRR/MIRR/CUMIPMT/CUMPRINC,
EFFECT/NOMINAL, DOLLARDE/FR, SLN/SYD/DDB/DB/VDB), Engineering (base
conversions, BIT*, COMPLEX + IM* core, CONVERT core units, DELTA/GESTEP,
ERF/ERFC), Information (ISEVEN/ISODD, ISERR/ISERROR via error value n/a,
TYPE, ERROR.TYPE), Database (D* with criteria grid).

Honest partials: distribution/test functions, securities, cube/web, <!-- req:sheet-functions-0010 -->
dynamic-array spill, LAMBDA remain later slices; TEXTSPLIT returns first
segment (no spill yet); REGEX uses JS RegExp syntax.
