import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { loadingExplanation } from '@/lib/panel-states/loading-explanation';

export type PanelSkeletonLayout = 'list' | 'table' | 'cards' | 'detail';

const ROWS: Record<PanelSkeletonLayout, string[]> = {
  list: ['h-8 w-full', 'h-8 w-11/12', 'h-8 w-full', 'h-8 w-2/3'],
  table: ['h-8 w-full', 'h-6 w-full', 'h-6 w-full', 'h-6 w-full', 'h-6 w-3/4'],
  cards: ['h-24 w-full', 'h-24 w-full', 'h-24 w-2/3'],
  detail: ['h-8 w-56 max-w-full', 'min-h-24 flex-1 w-full', 'h-4 w-1/2'],
};

/**
 * Layout-matching loading skeleton (UX §3): rows shaped like the final
 * panel, a stage label for long work, cancel where possible, and a
 * plain explanation once the wait passes ten seconds.
 */
export function PanelSkeleton(props: {
  layout?: PanelSkeletonLayout | undefined;
  stage?: string | undefined;
  onCancel?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const [elapsedMs, setElapsedMs] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setElapsedMs(Date.now() - started), 1000);
    return () => clearInterval(timer);
  }, []);
  const explanation = loadingExplanation(elapsedMs, props.stage);
  const stage = props.stage ?? t('panelStates.loadingStage', { defaultValue: 'Loading…' });
  return (
    <div
      role="status"
      aria-label={stage}
      data-panel-state="loading"
      className="box-border flex h-full min-h-0 flex-col gap-3 overflow-hidden p-4"
    >
      {ROWS[props.layout ?? 'detail'].map((row, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed skeleton rows
        <Skeleton key={index} className={row} />
      ))}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <p className="text-sm text-muted-foreground">
          {explanation.explainsItself
            ? t('panelStates.loadingLong', {
                defaultValue:
                  '{{stage}} Still working after {{seconds}}s — you can keep using other panels.',
                stage,
                seconds: explanation.elapsedSeconds,
              })
            : stage}
        </p>
        {props.onCancel ? (
          <Button size="sm" variant="outline" onClick={props.onCancel}>
            {t('panelStates.cancelLoading', { defaultValue: 'Cancel' })}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
