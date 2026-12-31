import { code39Modules } from '@dockflow/lib/pcb/board-graphics/code39-modules';
import { ean13Modules } from '@dockflow/lib/pcb/board-graphics/ean13-modules';

/** Module matrix for a barcode; QR matrices are generated server-side. */
export function barcodeModules(format: 'qr' | 'code39' | 'ean13', content: string): string[] {
  if (format === 'code39') return code39Modules(content);
  if (format === 'ean13') return ean13Modules(content);
  return [];
}
