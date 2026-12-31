import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getMusicHost } from '../music-host/get-music-host';

/**
 * Music slice 26: Privacy, safety & legal view — protections in
 * force, remote-source licences/attribution, live rate limits,
 * full data export download, and delete-my-music-data behind a
 * typed confirmation. Same music.* procedures MCP agents use
 * (deletion confirmation-gated there too).
 */
export function MusicPrivacyView(props: { privateMode: boolean }) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState('');
  const catalogue = useQuery(trpc.music.privacyCatalogue.queryOptions());
  const exportData = useQuery({ ...trpc.music.exportMyData.queryOptions(), enabled: false });
  const deleteData = useMutation(trpc.music.deleteMyMusicData.mutationOptions());

  const downloadExport = async () => {
    const result = await exportData.refetch();
    if (result.data) {
      const data = result.data;
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'dockflow-music-export.json';
      link.click();
      URL.revokeObjectURL(url);
      toast.add({ type: 'success', title: t('music.privacyExported') });
    } else if (result.error) {
      toast.add({ type: 'error', title: result.error.message });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="flex items-center gap-2 text-base font-semibold">
          <ShieldCheck className="size-5" /> {t('music.privacy')}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{t('music.privacyHint')}</p>
        <p className="mt-1 text-sm">
          {t('music.privacyPrivateMode', {
            state: props.privateMode ? t('music.privacyPrivateOn') : t('music.privacyPrivateOff'),
          })}
        </p>
      </div>

      <section className="rounded-md border p-3">
        <p className="mb-2 text-sm font-medium">{t('music.privacyProtections')}</p>
        <ul className="flex list-disc flex-col gap-1 ps-5 text-sm text-muted-foreground">
          {(catalogue.data?.protections ?? []).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {catalogue.data && (
          <p className="mt-2 text-xs text-muted-foreground">
            {t('music.privacyUploadRules', {
              mb: Math.round(catalogue.data.upload.maxBytes / 1024 / 1024),
              formats: catalogue.data.upload.extensions.join(' '),
            })}
          </p>
        )}
      </section>

      <section className="rounded-md border p-3">
        <p className="mb-2 text-sm font-medium">{t('music.privacyLicences')}</p>
        <div className="flex flex-col gap-2">
          {(catalogue.data?.licences ?? []).map((source) => (
            <div key={source.id} className="text-sm">
              <span className="font-medium">{source.name}</span>{' '}
              <span className="text-muted-foreground">
                {source.licence} · {source.attribution} · {source.shownToUser}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-md border p-3">
        <p className="mb-2 text-sm font-medium">{t('music.privacyRateLimits')}</p>
        <div className="flex flex-col gap-1 text-sm text-muted-foreground">
          {(catalogue.data?.rateLimits ?? []).map((limit) => (
            <p key={limit.provider}>
              {limit.provider}: {limit.perMinute}/min, burst {limit.burst}, tokens {limit.tokens}
              {limit.blockedForMs > 0
                ? `, ${t('music.privacyBackedOff', { sec: Math.ceil(limit.blockedForMs / 1000) })}`
                : ''}
            </p>
          ))}
        </div>
      </section>

      <section className="rounded-md border p-3">
        <p className="mb-1 text-sm font-medium">{t('music.privacyYourData')}</p>
        {catalogue.data && (
          <p className="mb-2 text-sm text-muted-foreground">
            {t('music.privacyCounts', {
              tracks: catalogue.data.account.tracks,
              playlists: catalogue.data.account.playlists,
              history: catalogue.data.account.historyEntries,
            })}
          </p>
        )}
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
          disabled={exportData.isFetching}
          onClick={() => void downloadExport()}
        >
          <Download className="size-4" /> {t('music.privacyExport')}
        </Button>
        <p className="mt-3 mb-1 text-sm text-muted-foreground">{t('music.privacyDeleteHint')}</p>
        <div className="flex items-center gap-2">
          <Input
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder="DELETE"
            aria-label={t('music.privacyDeleteConfirm')}
            className="w-32 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Button
            variant="destructive"
            size="sm"
            type="button"
            className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm text-destructive disabled:opacity-50"
            disabled={confirm !== 'DELETE' || deleteData.isPending}
            onClick={() =>
              deleteData.mutate(
                { confirm: 'DELETE' },
                {
                  onSuccess: (result) => {
                    setConfirm('');
                    toast.add({
                      type: 'success',
                      title: t('music.privacyDeleted', {
                        tracks: result.tracksRemoved,
                        files: result.filesRemoved,
                      }),
                    });
                    fireAndForget(
                      'invalidate all queries after music privacy deletion',
                      queryClient.invalidateQueries(),
                    );
                  },
                  onError: (error) => toast.add({ type: 'error', title: error.message }),
                },
              )
            }
          >
            <Trash2 className="size-4" /> {t('music.privacyDelete')}
          </Button>
        </div>
      </section>
    </div>
  );
}
