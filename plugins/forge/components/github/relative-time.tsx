import { formatRelativeTime } from '@dockflow/lib/date-time/format-relative-time';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';

/** Localised relative time (UX phase 19); prefer <RelativeTime> where a tooltip fits. */
export function relativeTime(iso: string | null | undefined): string {
  return formatRelativeTime(iso, getShellHost().language() ?? 'en');
}
