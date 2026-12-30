import { Tip } from '@dockflow/lib/components/Tip';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { formatAbsoluteDateTime } from '@dockflow/lib/date-time/format-absolute-date-time';
import { formatRelativeTime } from '@dockflow/lib/date-time/format-relative-time';
import { useSetting } from '@dockflow/lib/settings';
import { useTranslation } from 'react-i18next';

/**
 * Localised relative time with the absolute instant (with
 * timezone) in the shared custom tooltip (UX phase 19, §19).
 * Renders a semantic <time> element; invalid input renders
 * nothing. Formatting follows the account locale/region/timezone.
 */
export function RelativeTime({
  value,
  className,
}: {
  value: string | number | Date | null | undefined;
  className?: string;
}) {
  const { i18n } = useTranslation();
  // Subscribe so a locale/region/timezone change re-renders live;
  // the resolved values come from the account-locale registry.
  useSetting<string>('general.region');
  useSetting<string>('general.timeZone');
  const accountLocale = getAccountLocale();
  const label = formatRelativeTime(value, i18n.language);
  if (!label) return null;
  const absolute = formatAbsoluteDateTime(value, accountLocale.locale, accountLocale.timeZone);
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
