import { countdownSeconds } from '@dockflow/lib/panel-ux/countdown-seconds';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Live auto-lock countdown (§20 Keychain); hidden when auto-lock is off. */
export function AutoLockCountdown({ deadlineMs }: { deadlineMs: number | null }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadlineMs === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deadlineMs]);
  if (deadlineMs === null) return null;
  const seconds = countdownSeconds(deadlineMs, now);
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <p role="status" className="px-1 pt-1.5 text-caption text-muted-foreground">
      {t('panelUx.keychainAutoLockIn', { time })}
    </p>
  );
}
