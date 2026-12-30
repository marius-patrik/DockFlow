import type { ExportFormatRow } from '../model';

export function defaultExportRows(): ExportFormatRow[] {
  return [
    { format: 'png', scaleMode: 'scale', scale: 1, suffix: '' },
    { format: 'png', scaleMode: 'scale', scale: 2, suffix: '@2x' },
    { format: 'svg', scaleMode: 'scale', scale: 1, suffix: '' },
  ];
}
