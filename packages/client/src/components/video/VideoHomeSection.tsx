import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { errorReason } from '@/lib/microcopy/error-reason';
import { useTRPC } from '@/lib/trpc';

/** Video slice 29 (parity §32): continue-watching home row + storage policies. */
export function VideoHomeSection({
  onPlay,
}: {
  onPlay: (path: string, positionSec: number) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [maxAgeDays, setMaxAgeDays] = useState('30');
  const [budgetMb, setBudgetMb] = useState('');
  const home = useQuery(trpc.video.homeRow.queryOptions({ limit: 24 }));
  const invalidate = () => queryClient.invalidateQueries();
  const remove = useMutation(trpc.video.homeRemove.mutationOptions({ onSuccess: invalidate }));
  const policy = useMutation(
    trpc.video.storagePolicy.mutationOptions({
      onSuccess: (r) =>
        toast.success(
          `${r.dryRun ? t('video.home.dryRun') : t('video.home.pruned')}: ${r.deleteCount} · ${(r.freedBytes / 1024 / 1024).toFixed(1)} MB`,
        ),
      onError: (e) =>
        toast.errorCopy({
          what: t('errorCopy.storagePolicyWhat'),
          why: errorReason(e),
          action: t('errorCopy.storagePolicyAction'),
          preserved: t('errorCopy.storagePolicyPreserved'),
        }),
    }),
  );
  const runPolicy = (dryRun: boolean) =>
    policy.mutate({
      maxAgeDays: maxAgeDays === '' ? null : Number(maxAgeDays),
      budgetBytes: budgetMb === '' ? null : Math.round(Number(budgetMb) * 1024 * 1024),
      dryRun,
    });
  return (
    <section aria-label={t('video.home.title')} className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <History className="size-4" /> {t('video.home.title')}
      </div>
      {(home.data?.continueWatching ?? []).length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('video.home.empty')}</p>
      ) : (
        home.data?.continueWatching.map((item) => (
          <div key={item.id} className="space-y-1 text-xs">
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="min-w-0 flex-1 truncate text-start hover:bg-accent"
                onClick={() => onPlay(item.path, item.positionSec)}
              >
                {item.title}
                {item.season !== null ? ` S${item.season}E${item.episode}` : ''}
                <span className="text-muted-foreground">
                  {' '}
                  · {item.progressPct !== null ? `${item.progressPct}%` : ''}
                  {item.remainingSec !== null
                    ? ` · ${Math.ceil(item.remainingSec / 60)}m ${t('video.home.left')}`
                    : ''}
                </span>
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={t('video.home.remove')}
                onClick={() => remove.mutate({ id: item.id })}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
            {item.progressPct !== null ? (
              <div className="h-1 rounded bg-muted">
                <div className="h-1 rounded bg-primary" style={{ width: `${item.progressPct}%` }} />
              </div>
            ) : null}
            {item.nextUp ? (
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="text-muted-foreground hover:bg-accent"
                onClick={() => item.nextUp && onPlay(item.nextUp.path, 0)}
              >
                {t('video.home.nextUp')}: S{item.nextUp.season}E{item.nextUp.episode}
              </Button>
            ) : null}
          </div>
        ))
      )}
      <p className="text-xs font-medium">{t('video.home.storagePolicy')}</p>
      <div className="flex gap-1">
        <Input
          value={maxAgeDays}
          onChange={(e) => setMaxAgeDays(e.target.value)}
          aria-label={t('video.home.maxAgeDays')}
          placeholder={t('video.home.maxAgeDays')}
        />
        <Input
          value={budgetMb}
          onChange={(e) => setBudgetMb(e.target.value)}
          aria-label={t('video.home.budgetMb')}
          placeholder={t('video.home.budgetMb')}
        />
      </div>
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={policy.isPending}
          onClick={() => runPolicy(true)}
        >
          {t('video.home.dryRun')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={policy.isPending}
          onClick={() => runPolicy(false)}
        >
          {t('video.home.prune')}
        </Button>
      </div>
      {policy.data?.reasons.map((reason) => (
        <p key={reason} className="text-xs text-muted-foreground">
          {reason}
        </p>
      ))}
    </section>
  );
}
