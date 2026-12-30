import {
  formatRowsExport,
  type RowsExportFormat,
} from '@dockflow/client/lib/panel-ux/format-rows-export';
import { wholeTableExportFileName } from '@dockflow/client/lib/panel-ux/whole-table-export-file-name';
import type { BlobStore } from '../../blob-store';
import type { Driver } from '../../db-drivers';

/**
 * One server-side scheduled export (PLAN row 55): page the whole
 * unfiltered table through the connection driver, format with the
 * same CSV/JSON formatter the panel download uses, and store the
 * bytes in the blob store. Bounded: paging is fixed-size and the
 * assembled export refuses past the byte cap naming it, instead of
 * growing server memory without limit on a huge table.
 */

export const EXPORT_SCHEDULE_MAX_BYTES = 32 * 1024 * 1024;
const PAGE_SIZE = 1000;

export interface ExportScheduleRunResult {
  fileName: string;
  rowCount: number;
  sha256: string;
  sizeBytes: number;
  storageKey: string;
  contentType: string;
}

export async function runExportSchedule(input: {
  driver: Driver;
  store: BlobStore;
  schema: string;
  table: string;
  format: RowsExportFormat;
  maxBytes?: number;
}): Promise<ExportScheduleRunResult> {
  const maxBytes = input.maxBytes ?? EXPORT_SCHEDULE_MAX_BYTES;
  const meta = await input.driver.table(input.schema, input.table);
  const columns = meta.columns.map((column) => column.name);
  const parts: string[] = [];
  let bytes = 0;
  let rowCount = 0;
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await input.driver.rows({
      schema: input.schema,
      table: input.table,
      limit: PAGE_SIZE,
      offset,
      orderDir: 'asc',
    });
    if (page.rows.length === 0) break;
    const chunk = formatRowsExport(columns, page.rows, input.format);
    let part: string;
    if (input.format === 'csv') {
      // Header once: later chunks drop their first line.
      part = rowCount === 0 ? chunk : chunk.slice(chunk.indexOf('\r\n') + 2);
    } else {
      // Stitch JSON arrays without holding every row object.
      part = chunk.slice(1, -1).trim();
    }
    if (part) {
      parts.push(part);
      bytes += new TextEncoder().encode(part).byteLength + 2;
      if (bytes > maxBytes) {
        throw new Error(
          `Scheduled export of ${input.schema}.${input.table} exceeds the ${maxBytes}-byte cap; export it from the panel or narrow the table`,
        );
      }
    }
    rowCount += page.rows.length;
    if (page.rows.length < PAGE_SIZE) break;
  }
  if (rowCount === 0) {
    parts.push(formatRowsExport(columns, [], input.format));
  }
  const body =
    input.format === 'csv'
      ? parts.join('\r\n')
      : rowCount === 0
        ? (parts[0] as string)
        : `[\n${parts.join(',\n')}\n]`;
  const encoded = new TextEncoder().encode(body);
  if (encoded.byteLength > maxBytes) {
    throw new Error(
      `Scheduled export of ${input.schema}.${input.table} exceeds the ${maxBytes}-byte cap; export it from the panel or narrow the table`,
    );
  }
  const put = await input.store.put(encoded);
  return {
    fileName: wholeTableExportFileName(input.table, input.format),
    rowCount,
    sha256: put.sha256,
    sizeBytes: put.sizeBytes,
    storageKey: put.storageKey,
    contentType:
      input.format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8',
  };
}
