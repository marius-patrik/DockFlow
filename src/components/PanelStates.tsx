import { CircleAlert, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';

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
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Lock />
        </EmptyMedia>
        <EmptyTitle>{t('signInRequired')}</EmptyTitle>
        <EmptyDescription>
          {description ?? 'Use the Sign in button in the header, then this panel will load.'}
        </EmptyDescription>
      </EmptyHeader>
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
