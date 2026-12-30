import i18n from 'i18next';
import { CircleAlert, LogIn } from 'lucide-react';
import { Component, type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { composeErrorCopy } from '../microcopy/compose-error-copy';
import { getShellHost } from '../shell-host/get-shell-host';
import { Lock } from './AnimatedIcon';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { Button } from './ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from './ui/empty';
import { Skeleton } from './ui/skeleton';

/** True when a tRPC error is an auth failure (signed out / session expired). */
export function isUnauthorized(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { data?: { code?: string } | undefined; message?: string };
  return (
    candidate.data?.code === 'UNAUTHORIZED' ||
    candidate.message?.toLowerCase().includes('unauthorized') === true
  );
}

export function SignInRequired({ description }: { description?: string | undefined }) {
  const { t } = useTranslation();
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Lock />
        </EmptyMedia>
        <EmptyTitle>{t('signInRequired')}</EmptyTitle>
        <EmptyDescription>
          {description ??
            t('panelState.signInBenefit', {
              defaultValue:
                'Sign in to load this panel and sync your workspace, settings and keychain. Local panels keep working signed out.',
            })}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={() => getShellHost().openAuthDialog()}>
          <LogIn />
          {t('signIn', { defaultValue: 'Sign in' })}
        </Button>
      </EmptyContent>
    </Empty>
  );
}

function ErrorDetails({ title, message }: { title: string; message: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copyReport = async () => {
    const report = `${title}\n${message}\n${new Date().toISOString()}`;
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <details className="min-w-0 flex-1">
        <summary className="cursor-pointer text-xs font-medium">
          {t('errorDetails', { defaultValue: 'Details' })}
        </summary>
        <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-2 font-mono text-xs">
          {message}
        </pre>
      </details>
      <Button size="sm" variant="ghost" onClick={() => void copyReport()}>
        {copied
          ? t('copied', { defaultValue: 'Copied' })
          : t('copyReport', { defaultValue: 'Copy report' })}
      </Button>
    </div>
  );
}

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

/**
 * One panel crashing must not take the whole app down. `compact` is for
 * shell chrome (dock/activity bar): a small retry affordance instead of
 * the full panel alert, so a crashed dock cannot blow up shell layout.
 */
export class PanelErrorBoundary extends Component<
  { children?: ReactNode; label?: string | undefined; compact?: boolean | undefined },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Panel crashed', error);
  }

  render() {
    if (this.state.error) {
      const title = i18n.t('panelState.crashedTitle', {
        label: this.props.label ?? 'Panel',
        defaultValue: '{{label}} crashed',
      });
      if (this.props.compact) {
        return (
          <div data-panel-state className="flex shrink-0 items-center gap-2 p-1">
            <span className="text-sm">{title}</span>
            <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
              {i18n.t('panelState.retryPanel', { defaultValue: 'Retry panel' })}
            </Button>
          </div>
        );
      }
      return (
        <div data-panel-state className="flex h-full flex-col items-start gap-3 p-4">
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>{title}</AlertTitle>
            <AlertDescription>
              {i18n.t('panelState.crashedBody', {
                defaultValue:
                  'The rest of Dockflow is unaffected. Retry this panel, or copy the report.',
              })}
            </AlertDescription>
            <ErrorDetails title={title} message={this.state.error.message} />
          </Alert>
          <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
            {i18n.t('panelState.retryPanel', { defaultValue: 'Retry panel' })}
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
