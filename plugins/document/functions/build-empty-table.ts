import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { buildTableBlock } from './build-table-block';
import type { InsertTableSpec, TableBlock } from './insert-tables';
import { normalizeInsertTableSpec } from './normalize-insert-table-spec';

/** Empty table for the Insert Table dialog spec. */
export function buildEmptyTable(specInput: PartialUndefined<InsertTableSpec>): TableBlock {
  const spec = normalizeInsertTableSpec(specInput);
  const cellText = Array.from({ length: spec.rows }, () => Array(spec.columns).fill(''));
  return buildTableBlock(cellText, {
    headerRow: true,
    autoFit: spec.autoFit,
    fixedColumnWidthCm: spec.fixedColumnWidthCm,
  });
}
