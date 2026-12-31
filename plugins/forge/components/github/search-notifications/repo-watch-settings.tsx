import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from '../github-error-toast';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { ToggleChips } from '../toggle-chips';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';

export function RepoWatchSettings({
  repos,
  value,
  onChange,
}: {
  repos: string[];
  value: string;
  onChange: (repo: string) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(value);
  const subscription = useQuery({
    ...trpc.integrations.githubRepoSubscription.queryOptions({ owner, repo }),
    enabled: Boolean(owner && repo),
  });
  const setSubscription = useMutation(
    trpc.integrations.githubSetRepoSubscription.mutationOptions({
      onSuccess: () => {
        invalidate();
        fireAndForget('refresh GitHub repository subscription', subscription.refetch());
        toast.add({ title: t('repository.inbox.levelUpdated') });
      },
      onError: githubErrorToast(t('repository.inbox.couldNotUpdateLevel')),
    }),
  );
  const level = subscription.data?.ignored
    ? 'ignored'
    : subscription.data?.subscribed
      ? 'watching'
      : 'participating';
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-medium text-muted-foreground">{t('repository.inbox.watchLevel')}</span>
      <ChoiceSelect
        aria-label={t('repository.inbox.watchRepoAria')}
        className={selectClassName}
        value={value}
        onValueChange={(event) => onChange(event)}
      >
        {repos.map((fullName) => (
          <option key={fullName} value={fullName}>
            {fullName}
          </option>
        ))}
      </ChoiceSelect>
      <ToggleChips
        ariaLabel={t('repository.inbox.watchLevel')}
        value={level}
        options={[
          ['watching', t('repository.inbox.watching')],
          ['participating', t('repository.inbox.participating')],
          ['ignored', t('repository.inbox.ignored')],
        ]}
        onChange={(next) =>
          setSubscription.mutate({
            owner,
            repo,
            subscribed: next === 'watching',
            ignored: next === 'ignored',
          })
        }
      />
      {subscription.data ? (
        <Badge variant="outline" className="text-mini">
          {t(`repository.inbox.${level}Badge`)}
        </Badge>
      ) : null}
    </div>
  );
}
