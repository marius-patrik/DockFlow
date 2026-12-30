import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { splitRepo } from './split-repo';

/** Star toggle for repository list rows (state fetched per row). */
export function StarToggle({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const base = splitRepo(fullName);
  const social = useQuery(trpc.integrations.githubRepoSocial.queryOptions(base));
  const setStarred = useMutation(
    trpc.integrations.githubSetStarred.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({
          title: t('repository.socialPage.starUpdateFailed'),
          description: error.message,
        }),
    }),
  );
  const starred = social.data?.starred;
  return (
    <Button
      size="sm"
      variant="ghost"
      className="h-6 shrink-0 px-1"
      disabled={starred === undefined || setStarred.isPending}
      aria-pressed={starred}
      aria-label={
        starred
          ? t('repository.socialPage.unstarAria', { name: fullName })
          : t('repository.socialPage.starAria', { name: fullName })
      }
      onClick={() => starred !== undefined && setStarred.mutate({ ...base, starred: !starred })}
    >
      <Star className={cn('size-3.5', starred && 'fill-current text-warning')} />
    </Button>
  );
}
