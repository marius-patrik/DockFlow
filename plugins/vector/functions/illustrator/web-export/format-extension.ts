import type { ExportFormatRow } from '../model';

export const formatExtension = (format: ExportFormatRow['format']): string =>
  format === 'jpeg' ? 'jpg' : format;
