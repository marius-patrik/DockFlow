import { CloudOff, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';

/**
 * Offline/degraded banner (UX phase 3, §3): one shell-level notice
 * when the browser goes offline, stating what still works and that
 * sync resumes on reconnect. Dismissible per offline episode;
 * reconnecting confirms quietly with a toast. Overlay only — panel
 * layout never shifts.
 */
export function ConnectionBanner() {
  const { t } = useTranslation();
  const [offline, setOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  const [dismissed, setDismissed] = useState(false);
  const wasOffline = useRef(offline);

  useEffect(() => {
    const goOffline = () => {
      wasOffline.current = true;
      setDismissed(false);
      setOffline(true);
    };
    const goOnline = () => {
      setOffline(false);
      if (wasOffline.current) {
        wasOffline.current = false;
        toast.add({
          title: t('backOnline', { defaultValue: 'Back online — sync resumed' }),
          type: 'success',
        });
      }
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, [t]);

  if (!offline || dismissed) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-10 z-40 flex justify-center px-4"
    >
      <div
        data-status-banner="warning"
        className="pointer-events-auto flex max-w-xl items-start gap-3 rounded-(--popover-radius) border bg-popover px-4 py-3 text-popover-foreground shadow-(--dialog-shadow)"
      >
        <CloudOff aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {t('offlineTitle', { defaultValue: 'You are offline' })}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('offlineDescription', {
              defaultValue:
                'Local panels, drafts and settings keep working and are saved on this device. Sync resumes automatically when you reconnect.',
            })}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          aria-label={t('offlineDismiss', { defaultValue: 'Dismiss offline notice' })}
          onClick={() => setDismissed(true)}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
