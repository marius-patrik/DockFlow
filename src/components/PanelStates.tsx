import { CircleAlert, LogIn } from 'lucide-react';
import { Component, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock } from '@/components/AnimatedIcon';
import { EmptyState } from '@/components/hairline/empty-state';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Kbd } from '@/components/ui/kbd';
import { Skeleton } from '@/components/ui/skeleton';
import { type EmptyStateKind, emptyStateScene } from '@/lib/panel-states/empty-state-scene';
import { useAppStore } from '@/store/app-store';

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
  const setAuthDialogOpen = useAppStore((state) => state.setAuthDialogOpen);
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Lock />
        </EmptyMedia>
        <EmptyTitle>{t('signInRequired')}</EmptyTitle>
        <EmptyDescription>
          {description ??
            t('signInRequiredDescription', {
              defaultValue: 'Sign in and this panel will load.',
            })}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={() => setAuthDialogOpen(true)}>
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
  const title = titleProp ?? t('panelErrorTitle', { defaultValue: 'Something went wrong' });
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string' && error.trim()
        ? error
        : t('panelErrorFallback', { defaultValue: 'Something went wrong loading this panel.' });
  return (
    <div data-panel-state className="flex h-full items-start justify-center p-4">
      <Alert variant="destructive" className="w-full max-w-xl">
        <CircleAlert />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="break-words">
          {t('panelErrorHint', {
            defaultValue: 'Your work elsewhere in Dockflow is unaffected.',
          })}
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
export function PanelLoading({ label }: { label?: string | undefined }) {
  const { t } = useTranslation();
  const text = label ?? t('loadingPanel', { defaultValue: 'Loading…' });
  return (
    <div
      role="status"
      aria-label={text}
      data-panel-state
      className="box-border flex h-full min-h-0 flex-col gap-3 overflow-hidden p-4"
    >
      <Skeleton className="h-8 w-56 max-w-full" />
      <Skeleton className="min-h-24 min-w-0 flex-1" />
      <p className="shrink-0 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

/**
 * Shared empty state: the scene illustration draws in the theme's own
 * colours (UX §14), so every profile gets art in its visual language
 * from one consistent stroke/colour system. Pick the scene by why the
 * panel is empty: inbox nothing yet, search no results, done all
 * complete, offline can't connect, chart no data.
 */
export function PanelEmpty({
  kind,
  title,
  description,
  shortcutHint,
  children,
}: {
  kind?: EmptyStateKind;
  title: string;
  description?: string | undefined;
  /** Keyboard shortcut that performs the primary action, e.g. "⌘N". */
  shortcutHint?: string;
  children?: ReactNode;
}) {
  return (
    <div data-panel-state className="flex h-full items-center justify-center overflow-auto">
      <EmptyState scene={emptyStateScene(kind)} title={title} description={description}>
        {children}
        {shortcutHint ? <Kbd>{shortcutHint}</Kbd> : null}
      </EmptyState>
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
      if (this.props.compact) {
        return (
          <div data-panel-state className="flex shrink-0 items-center gap-2 p-1">
            <span className="text-sm">{this.props.label ?? 'Panel'} crashed</span>
            <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
              Retry
            </Button>
          </div>
        );
      }
      return (
        <div data-panel-state className="flex h-full flex-col items-start gap-3 p-4">
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>{this.props.label ?? 'Panel'} crashed</AlertTitle>
            <AlertDescription>
              The rest of Dockflow is unaffected. Retry this panel, or copy the report.
            </AlertDescription>
            <ErrorDetails
              title={`${this.props.label ?? 'Panel'} crashed`}
              message={this.state.error.message}
            />
          </Alert>
          <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
            Retry
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
