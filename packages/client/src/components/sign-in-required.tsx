import { LogIn } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Lock } from '@/components/AnimatedIcon';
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
            t('panelState.signInBenefit', {
              defaultValue:
                'Sign in to load this panel and sync your workspace, settings and keychain. Local panels keep working signed out.',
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
