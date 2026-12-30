import { Badge } from '@dockflow/lib/components/ui/badge';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { staleDataInfo } from '@dockflow/lib/panel-states/stale-data-info';
import { CloudOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Per-panel stale-data badge (UX §3): when data is old or the browser
 * is offline, the panel says when it last updated instead of looking
 * silently current. Fresh data renders nothing.
 */
export function StaleDataBadge(props: { updatedAt: number | null | undefined }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  const [offline, setOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      clearInterval(timer);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);
  const info = staleDataInfo(props.updatedAt, now, offline);
  if (!info.stale) return null;
  const label =
    info.labelKind === 'offlineSince'
      ? t('panelStates.staleOffline', {
          defaultValue: 'Offline — showing data from {{time}}',
          time: props.updatedAt
            ? new Date(props.updatedAt).toLocaleTimeString(getAccountLocale().locale, {
                timeZone: getAccountLocale().timeZone,
              })
            : t('panelStates.staleUnknownTime', { defaultValue: 'earlier' }),
        })
      : info.labelKind === 'hoursAgo'
        ? t('panelStates.staleHours', {
            defaultValue: 'Updated {{count}}h ago',
            count: info.count,
          })
        : t('panelStates.staleMinutes', {
            defaultValue: 'Updated {{count}} min ago',
            count: info.count,
          });
  return (
    <Badge variant="outline" data-panel-state="stale" className="gap-1">
      <CloudOff aria-hidden="true" className="size-3" />
      {label}
    </Badge>
  );
}
