import { formatRelativeTime } from '@dockflow/lib/date-time/format-relative-time';
import i18n from 'i18next';

/** Localised relative time (UX phase 19); prefer <RelativeTime> where a tooltip fits. */
export function relativeTime(iso: string | null | undefined): string {
  return formatRelativeTime(iso, i18n.language);
}
