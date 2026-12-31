import { formatFileSize } from '@dockflow/lib/date-time/format-file-size';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';

/** Localised human byte size for artifacts/assets/caches (UX phase 19). */
export function formatBytes(bytes: number): string {
  return formatFileSize(bytes, getShellHost().language() ?? 'en');
}
