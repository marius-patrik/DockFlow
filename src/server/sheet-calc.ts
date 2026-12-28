/**
 * Server formula engine (docs/plans/sheet-app.md): recursive-descent parser
 * + dependency-resolving evaluator. Supports arithmetic, comparison,
 * concatenation, percent, cell/range refs (incl. cross-sheet), and the core
 * Excel function set. Errors use Excel codes (#DIV/0!, #VALUE!, #REF!,
 * #NAME?, #CYCLE!).
 */

export type { CellValue, ComputedCell, SheetCalculatorOptions } from './sheet-calc/part-01';
/** Split into declaration parts under ./sheet-calc/ so no single file is a god-file. */
export { DATE1904_OFFSET, displayedDecimals } from './sheet-calc/part-01';
export { SheetCalculator } from './sheet-calc/part-02';
export { calculateWorkbook, withComputedValues } from './sheet-calc/part-03';
