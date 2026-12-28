import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { formatAbsoluteDateTime } from '@/lib/date-time/format-absolute-date-time';
import { formatRelativeTime } from '@/lib/date-time/format-relative-time';
import { resolveTimeZone } from '@/lib/date-time/resolve-time-zone';
import { useSetting } from '@/lib/settings';

/**
 * Localised relative time with the absolute instant (with
 * timezone) in the shared custom tooltip (UX phase 19, §19).
 * Renders a semantic <time> element; invalid input renders
 * nothing. Locale follows the active i18n language.
 */
export function RelativeTime({
  value,
  className,
}: {
  value: string | number | Date | null | undefined;
  className?: string;
}) {
  const { i18n } = useTranslation();
  const timeZone = resolveTimeZone(useSetting<string>('general.timeZone'));
  const label = formatRelativeTime(value, i18n.language);
  if (!label) return null;
  const absolute = formatAbsoluteDateTime(value, i18n.language, timeZone);
  const dateTime =
    value instanceof Date ? value.toISOString() : typeof value === 'string' ? value : undefined;
  return (
    <Tip content={absolute}>
      <time dateTime={dateTime} className={className}>
        {label}
      </time>
    </Tip>
  );
}
