import { CircleAlert, LogIn } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock } from '@/components/AnimatedIcon';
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
import { useAppStore } from '@/store/app-store';

/** True when a tRPC error is an auth failure (signed out / session expired). */
export function isUnauthorized(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { data?: { code?: string }; message?: string };
  return (
    candidate.data?.code === 'UNAUTHORIZED' ||
    candidate.message?.toLowerCase().includes('unauthorized') === true
  );
}

export function SignInRequired({ description }: { description?: string }) {
  const { t } = useTranslation();
  const setAuthDialogOpen = useAppStore((state) => state.setAuthDialogOpen);
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Lock />
        </EmptyMedia>
        <EmptyTitle>{t('signInRequired')}</EmptyTitle>
        <EmptyDescription>{description ?? 'Sign in and this panel will load.'}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={() => setAuthDialogOpen(true)}>
          <LogIn />
          Sign in
        </Button>
      </EmptyContent>
    </Empty>
  );
}

export function PanelError({ title, error }: { title: string; error: unknown }) {
  const message =
    error instanceof Error ? error.message : 'Something went wrong loading this panel.';
  return (
    <div className="p-4">
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    </div>
  );
}

export function PanelEmpty({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description ? <EmptyDescription>{description}</EmptyDescription> : null}
      </EmptyHeader>
      {children}
    </Empty>
  );
}

/** One panel crashing must not take the whole app down. */
export class PanelErrorBoundary extends Component<
  { children?: ReactNode; label?: string },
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
      return (
        <div className="flex h-full flex-col items-start gap-3 p-4">
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>{this.props.label ?? 'Panel'} crashed</AlertTitle>
            <AlertDescription>{this.state.error.message}</AlertDescription>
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
