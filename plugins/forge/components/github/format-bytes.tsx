import { formatFileSize } from '@dockflow/lib/date-time/format-file-size';
import i18n from 'i18next';

/** Localised human byte size for artifacts/assets/caches (UX phase 19). */
export function formatBytes(bytes: number): string {
  return formatFileSize(bytes, i18n.language);
}
