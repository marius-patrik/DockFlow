/** Calculated-column materialisation (row-context DAX + RELATED);
 * the engine lives with `evaluateDax` so measures, aggregations and
 * filters read the same materialised columns. */
export { materializeCalculatedColumns } from './evaluate-dax';
