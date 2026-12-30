import { CircleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { composeErrorCopy } from '@/lib/microcopy/compose-error-copy';
import { ErrorDetails } from './PanelStates-error-details';

export function PanelError({
  title: titleProp,
  error,
  onRetry,
}: {
  title?: string | undefined;
  error: unknown;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const title =
    titleProp ?? t('panelState.errorTitle', { defaultValue: 'This panel could not load' });
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string' && error.trim()
        ? error
        : t('panelState.errorFallback', { defaultValue: 'The panel did not finish loading.' });
  return (
    <div data-panel-state className="flex h-full items-start justify-center p-4">
      <Alert variant="destructive" className="w-full max-w-xl">
        <CircleAlert />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="break-words">
          {composeErrorCopy({
            what: t('panelState.errorWhat', {
              defaultValue: 'Loading stopped before this panel was ready.',
            }),
            action: onRetry
              ? t('panelState.errorActionRetry', {
                  defaultValue: 'Retry this panel, or copy the report.',
                })
              : t('panelState.errorActionCopy', { defaultValue: 'Copy the report.' }),
            preserved: t('panelState.errorPreserved', {
              defaultValue: 'Your work elsewhere in Dockflow is unaffected.',
            }),
          }).join(' ')}
        </AlertDescription>
        <ErrorDetails title={title} message={message} />
        {onRetry ? (
          <Button size="sm" variant="outline" className="mt-2" onClick={onRetry}>
            {t('retry', { defaultValue: 'Retry' })}
          </Button>
        ) : null}
      </Alert>
    </div>
  );
}
