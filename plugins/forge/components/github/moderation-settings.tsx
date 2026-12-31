import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { formatAbsoluteDateTime } from '@dockflow/lib/date-time/format-absolute-date-time';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from './github-error-toast';
import { SettingsSection } from './settings-section';
import { selectClassName } from './shared';
import { splitRepo } from './split-repo';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function ModerationSettings({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const limits = useQuery(trpc.integrations.githubInteractionLimits.queryOptions(base));
  const setLimits = useMutation(
    trpc.integrations.githubSetInteractionLimits.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.settingsPage.updateLimitsFailed')),
    }),
  );
  return (
    <SettingsSection
      title={t('repository.settingsPage.moderationTitle')}
      description={t('repository.settingsPage.moderationDesc')}
    >
      {limits.isPending ? <Skeleton className="h-10" /> : null}
      {limits.isError ? (
        <PanelError title={t('repository.settingsPage.limitsUnavailable')} error={limits.error} />
      ) : null}
      {limits.data ? (
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            {t('repository.settingsPage.whoCanInteract')}
            {limits.data.expiresAt ? (
              <span className="block text-xs text-muted-foreground">
                {t('repository.settingsPage.expiresAt', {
                  date: formatAbsoluteDateTime(
                    limits.data.expiresAt,
                    getAccountLocale().locale,
                    getAccountLocale().timeZone,
                  ),
                })}
              </span>
            ) : null}
          </span>
          <ChoiceSelect
            className={selectClassName}
            value={limits.data.limit ?? 'no_limit'}
            onValueChange={(event) =>
              setLimits.mutate({
                ...base,
                limit: event as
                  | 'existing_users'
                  | 'contributors_only'
                  | 'collaborators_only'
                  | 'no_limit',
                expiry: event === 'no_limit' ? undefined : 'one_week',
              })
            }
          >
            <option value="no_limit">{t('repository.settingsPage.limitEveryone')}</option>
            <option value="existing_users">
              {t('repository.settingsPage.limitExistingUsers')}
            </option>
            <option value="contributors_only">
              {t('repository.settingsPage.limitContributors')}
            </option>
            <option value="collaborators_only">
              {t('repository.settingsPage.limitCollaborators')}
            </option>
          </ChoiceSelect>
        </label>
      ) : null}
    </SettingsSection>
  );
}
