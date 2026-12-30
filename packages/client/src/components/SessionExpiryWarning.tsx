import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { effectiveSessionExpiry } from '@/lib/session-expiry/effective-session-expiry';
import { resolveSessionExpiry } from '@/lib/session-expiry/resolve-session-expiry';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';

/**
 * Session-expiry warning (UX §17): warn before the session ends, with a
 * sign-in-again action that opens the auth dialog over the live shell —
 * panel state, buffers and layout stay exactly where they are. Warns
 * once when entering the warning window and once if it actually
 * expires; a refreshed session (new expiry) re-arms both.
 */
export function SessionExpiryWarning() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const setAuthDialogOpen = useAppStore((state) => state.setAuthDialogOpen);
  const warnMinutesSetting = useSetting<number>('auth.sessionExpiryWarnMinutes');
  const warnMinutes = Number.isFinite(warnMinutesSetting)
    ? Math.min(120, Math.max(0, warnMinutesSetting))
    : 15;
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lastKnownExpiresAt, setLastKnownExpiresAt] = useState<Date | string | number | undefined>(
    undefined,
  );
  const warnedRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const currentExpiresAt = session?.session?.expiresAt;
  // Remember the last live expiry: a tab asleep through the deadline
  // refetches to no session, and that must still warn (UX §17).
  useEffect(() => {
    if (currentExpiresAt !== null && currentExpiresAt !== undefined) {
      setLastKnownExpiresAt(currentExpiresAt);
    }
  }, [currentExpiresAt]);
  const expiresAt = effectiveSessionExpiry(currentExpiresAt, lastKnownExpiresAt, nowMs);
  const expiry = resolveSessionExpiry(expiresAt, nowMs, warnMinutes * 60_000);
  const warnKey =
    expiry.state === 'expiring' || expiry.state === 'expired'
      ? `${expiry.state}:${String(expiresAt)}`
      : null;

  useEffect(() => {
    if (!warnKey || warnedRef.current === warnKey) return;
    warnedRef.current = warnKey;
    toast.add({
      id: 'session-expiry',
      type: 'warning',
      title:
        expiry.state === 'expired'
          ? t('sessionExpiry.expiredTitle')
          : t('sessionExpiry.expiringTitle', { minutes: expiry.minutesLeft ?? 0 }),
      description: t('sessionExpiry.description'),
      actionProps: {
        children: t('sessionExpiry.signInAgain'),
        onClick: () => setAuthDialogOpen(true),
      },
    });
  }, [warnKey, expiry.state, expiry.minutesLeft, setAuthDialogOpen, t]);

  return null;
}
