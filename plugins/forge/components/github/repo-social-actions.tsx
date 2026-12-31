import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Eye, EyeOff, GitFork, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Navigate } from './social';
import { splitRepo } from './split-repo';

/** Star / watch / fork buttons for the repository header. */
export function RepoSocialActions({
  fullName,
  navigate,
}: {
  fullName: string;
  navigate: Navigate;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const base = splitRepo(fullName);
  const [forkOpen, setForkOpen] = useState(false);
  const [forkOrg, setForkOrg] = useState('');
  const [forkName, setForkName] = useState('');
  const [defaultBranchOnly, setDefaultBranchOnly] = useState(false);
  const social = useQuery(trpc.integrations.githubRepoSocial.queryOptions(base));
  const invalidate = () => void queryClient.invalidateQueries(trpc.integrations.pathFilter());
  const onError = (title: string) => (error: { message: string }) =>
    toast.add({ title, description: error.message });
  const setStarred = useMutation(
    trpc.integrations.githubSetStarred.mutationOptions({
      onSuccess: invalidate,
      onError: onError(t('repository.socialPage.starUpdateFailed')),
    }),
  );
  const setWatching = useMutation(
    trpc.integrations.githubSetWatching.mutationOptions({
      onSuccess: invalidate,
      onError: onError(t('repository.socialPage.watchUpdateFailed')),
    }),
  );
  const fork = useMutation(
    trpc.integrations.githubForkRepo.mutationOptions({
      onSuccess: (data) => {
        setForkOpen(false);
        invalidate();
        toast.add({ title: t('repository.socialPage.forkedTo', { name: data.fullName }) });
        navigate({ kind: 'repo', repo: data.fullName, tab: 'overview' });
      },
      onError: onError(t('repository.socialPage.forkFailed')),
    }),
  );
  const state = social.data;
  return (
    <>
      <span className="flex items-center gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2"
          disabled={!state || setStarred.isPending}
          aria-pressed={state?.starred}
          onClick={() => state && setStarred.mutate({ ...base, starred: !state.starred })}
        >
          <Star className={cn('size-3.5', state?.starred && 'fill-current text-warning')} />
          {state?.starred ? t('repository.socialPage.starred') : t('repository.socialPage.star')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2"
          disabled={!state || setWatching.isPending}
          aria-pressed={state?.watching}
          onClick={() => state && setWatching.mutate({ ...base, watching: !state.watching })}
        >
          {state?.watching ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          {state?.watching ? t('repository.socialPage.unwatch') : t('repository.socialPage.watch')}
        </Button>
        <Button size="sm" variant="outline" className="h-7 px-2" onClick={() => setForkOpen(true)}>
          <GitFork className="size-3.5" /> {t('repository.socialPage.fork')}
        </Button>
      </span>
      <Dialog open={forkOpen} onOpenChange={setForkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repository.socialPage.forkTitle', { name: fullName })}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Input
              value={forkOrg}
              onChange={(event) => setForkOrg(event.target.value)}
              placeholder={t('repository.socialPage.orgOptional')}
            />
            <Input
              value={forkName}
              onChange={(event) => setForkName(event.target.value)}
              placeholder={t('repository.socialPage.forkNameOptional')}
            />
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={defaultBranchOnly}
                onCheckedChange={(event) => setDefaultBranchOnly(event)}
              />
              {t('repository.socialPage.defaultBranchOnly')}
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForkOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button
              disabled={fork.isPending}
              onClick={() =>
                fork.mutate({
                  ...base,
                  organization: forkOrg.trim() || undefined,
                  name: forkName.trim() || undefined,
                  defaultBranchOnly,
                })
              }
            >
              {t('repository.socialPage.forkRepository')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
