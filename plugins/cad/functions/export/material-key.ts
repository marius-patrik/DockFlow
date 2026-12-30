import type { CadExportBody } from './part-01';
import { safeExportFilename } from './safe-export-filename';

export function materialKey(body: CadExportBody): string {
  return safeExportFilename(body.materialName ?? body.name, '').replace(/\.$/, '') || 'material';
}
