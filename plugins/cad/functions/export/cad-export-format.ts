import { CAD_EXPORT_FORMATS, type CadExportFormat } from './part-01';

export function cadExportFormat(id: string): CadExportFormat | null {
  return CAD_EXPORT_FORMATS.find((format) => format.id === id) ?? null;
}
