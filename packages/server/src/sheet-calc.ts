/**
 * Server formula engine (.agents/requirements/sheet-app.md): recursive-descent parser
 * + dependency-resolving evaluator. Supports arithmetic, comparison,
 * concatenation, percent, cell/range refs (incl. cross-sheet), and the core
 * Excel function set. Errors use Excel codes (#DIV/0!, #VALUE!, #REF!,
 * #NAME?, #CYCLE!).
 */

export type { CellValue } from './sheet-calc/part-01';

/** Split into declaration parts under ./sheet-calc/ so no single file is a god-file. */

export { calculateWorkbook } from './sheet-calc/calculate-workbook';
export { SheetCalculator } from './sheet-calc/part-02';
export { withComputedValues } from './sheet-calc/with-computed-values';
