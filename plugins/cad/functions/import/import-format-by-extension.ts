import { CAD_IMPORT_FORMATS, type CadImportFormat } from './import-types';

export function importFormatByExtension(fileName: string): CadImportFormat | null {
  const extension = fileName.toLowerCase().split('.').pop() ?? '';
  return CAD_IMPORT_FORMATS.find((format) => format.extensions.includes(extension)) ?? null;
}
