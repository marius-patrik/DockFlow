import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

/** Shared panel loading state: labelled skeleton rows, never a bare block. */
export function PanelLoading({
  label,
  stage,
  onCancel,
}: {
  label?: string | undefined;
  /** Current stage of long work, e.g. "Converting pages 3 of 12". */
  stage?: string | undefined;
  onCancel?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const text = label ?? t('loadingPanel', { defaultValue: 'Loading…' });
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      role="status"
      aria-label={text}
      data-panel-state
      className="box-border flex h-full min-h-0 flex-col gap-3 overflow-hidden p-4"
    >
      <Skeleton className="h-8 w-56 max-w-full" />
      <Skeleton className="min-h-24 min-w-0 flex-1" />
      <p className="shrink-0 text-sm text-muted-foreground">{stage ?? text}</p>
      {slow ? (
        <p className="shrink-0 text-sm text-muted-foreground">
          {t('panelState.slowLoading', {
            defaultValue:
              'This is taking longer than usual. Your work elsewhere in Dockflow stays available while it finishes.',
          })}
        </p>
      ) : null}
      {onCancel ? (
        <Button size="sm" variant="outline" className="shrink-0 self-start" onClick={onCancel}>
          {t('panelState.cancelLoading', { defaultValue: 'Cancel loading' })}
        </Button>
      ) : null}
    </div>
  );
}
