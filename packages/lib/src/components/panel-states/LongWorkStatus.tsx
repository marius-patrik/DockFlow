import { Button } from '@dockflow/lib/components/ui/button';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { loadingExplanation } from '@dockflow/lib/panel-states/loading-explanation';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Compact long-work status (UX §3 loading): stage label for work that
 * is not a whole panel (clone, import, conversion), elapsed time, a
 * plain explanation once the wait passes ten seconds, and cancel
 * where the caller can really cancel. Never a spinner-only wait.
 */
export function LongWorkStatus(props: { stage: string; onCancel?: (() => void) | undefined }) {
  const { t } = useTranslation();
  const [elapsedMs, setElapsedMs] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setElapsedMs(Date.now() - started), 1000);
    return () => clearInterval(timer);
  }, []);
  const explanation = loadingExplanation(elapsedMs, props.stage);
  return (
    <div
      role="status"
      aria-label={explanation.stage}
      data-panel-state="loading"
      className="grid gap-2"
    >
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <p className="text-sm text-muted-foreground">
        {explanation.explainsItself
          ? t('panelStates.loadingLong', {
              defaultValue:
                '{{stage}} Still working after {{seconds}}s — you can keep using other panels.',
              stage: explanation.stage,
              seconds: explanation.elapsedSeconds,
            })
          : explanation.stage}
      </p>
      {props.onCancel ? (
        <Button size="sm" variant="outline" className="justify-self-start" onClick={props.onCancel}>
          {t('panelStates.cancelLoading', { defaultValue: 'Cancel' })}
        </Button>
      ) : null}
    </div>
  );
}
