import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HeartPulse } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { useTRPC } from '@/lib/trpc';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = units[0] ?? 'KB';
  for (const next of units) {
    unit = next;
    if (value < 1024) break;
    value /= 1024;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${unit}`;
}

/**
 * Music slice 30: Library health — duplicate groups with the
 * keep-best pick, missing server objects with relink suggestions,
 * corrupt quarantine, per-source usage against a user quota, and
 * backup download / restore. Every action is the same music.*
 * procedure MCP agents use.
 */
export function MusicHealthView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const queryClient = useQueryClient();
  const [deepProbe, setDeepProbe] = useState(false);
  const [quotaGb, setQuotaGb] = useState<number>(() => {
    const stored = Number(readScopedMirror('dockflow.music.quotaGb'));
    return Number.isFinite(stored) && stored > 0 ? stored : 0;
  });
  const restoreRef = useRef<HTMLInputElement | null>(null);

  const health = useQuery(
    trpc.music.libraryHealth.queryOptions({
      deepProbe,
      ...(quotaGb > 0 ? { quotaBytes: Math.round(quotaGb * 1_000_000_000) } : {}),
    }),
  );
  const resolveDuplicates = useMutation(trpc.music.resolveDuplicates.mutationOptions());
  const relink = useMutation(trpc.music.relinkTrack.mutationOptions());
  const removeQuarantined = useMutation(trpc.music.removeQuarantined.mutationOptions());
  const backup = useQuery({ ...trpc.music.backupLibrary.queryOptions(), enabled: false });
  const restore = useMutation(trpc.music.restoreLibrary.mutationOptions());

  const refresh = () => {
    fireAndForget(
      'invalidate music library health queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.libraryHealth.queryKey() }),
    );
    fireAndForget(
      'invalidate music library queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
    );
    fireAndForget(
      'invalidate music playlists queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.playlists.queryKey() }),
    );
  };
  const onError = (error: { message: string }) =>
    toast.add({ type: 'error', title: error.message });
  const data = health.data;

  const downloadBackup = async () => {
    const { data: result, error } = await backup.refetch();
    if (error) {
      onError(error);
      return;
    }
    if (result) {
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'dockflow-music-backup.json';
      anchor.click();
      URL.revokeObjectURL(url);
      toast.add({ type: 'success', title: t('music.healthBackupDone') });
    }
  };

  const restoreFromFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      restore.mutate(
        { backup: parsed },
        {
          onSuccess: (result) => {
            toast.add({
              type: 'success',
              title: t('music.healthRestoreDone', {
                created: result.created,
                skipped: result.skipped,
                playlists: result.playlistsCreated,
              }),
            });
            refresh();
          },
          onError,
        },
      );
    } catch {
      toast.add({ type: 'error', title: t('music.healthRestoreInvalid') });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="flex items-center gap-2 text-base font-semibold">
          <HeartPulse className="size-5" /> {t('music.health')}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{t('music.healthHint')}</p>
      </div>

      <section className="rounded-md border p-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-medium">{t('music.healthSummary')}</p>
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={deepProbe}
              onChange={(event) => setDeepProbe(event.target.checked)}
            />
            {t('music.healthDeepProbe')}
          </label>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            onClick={() => void health.refetch()}
          >
            {t('music.healthRescan')}
          </Button>
        </div>
        {health.isPending ? (
          <p className="mt-2 text-sm text-muted-foreground">{t('music.loading')}</p>
        ) : data ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {t('music.healthSummaryLine', {
              total: data.summary.total,
              ok: data.summary.ok,
              missing: data.summary.missing,
              corrupt: data.summary.corrupt,
              duplicates: data.summary.duplicateGroups,
              reclaimable: formatBytes(data.summary.reclaimableBytes),
              orphans: data.summary.orphanObjects,
            })}
          </p>
        ) : (
          <p className="mt-2 text-sm text-destructive">{health.error?.message}</p>
        )}
      </section>

      {data && (
        <section className="rounded-md border p-3">
          <p className="mb-2 text-sm font-medium">{t('music.healthUsage')}</p>
          <div className="mb-3 flex items-center gap-2 text-sm">
            <label htmlFor="music-quota-gb">{t('music.healthQuota')}</label>
            <NumericInput
              id="music-quota-gb"
              value={quotaGb}
              min={0}
              max={100000}
              step={1}
              unit="GB"
              onChange={(value) => {
                setQuotaGb(value);
                writeScopedMirror('dockflow.music.quotaGb', String(value));
              }}
              className="w-28"
            />
            {data.usage.quotaFraction != null && (
              <span className={data.usage.overQuota ? 'text-destructive' : 'text-muted-foreground'}>
                {t('music.healthQuotaUsed', {
                  percent: Math.round(data.usage.quotaFraction * 100),
                  used: formatBytes(data.usage.serverBytes),
                })}
              </span>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            {data.usage.bySource.map((entry) => (
              <div key={`${entry.source}|${entry.residency}`} className="text-sm">
                <div className="flex justify-between gap-2">
                  <span>
                    {entry.source} · {entry.residency}
                  </span>
                  <span className="text-muted-foreground">
                    {t('music.healthUsageLine', {
                      tracks: entry.tracks,
                      size: formatBytes(entry.bytes),
                    })}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 rounded bg-muted">
                  <div
                    className="h-full rounded bg-primary"
                    style={{
                      width: `${data.usage.totalBytes ? Math.max(1, (entry.bytes / data.usage.totalBytes) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {data && data.duplicates.length > 0 && (
        <section className="rounded-md border p-3">
          <p className="mb-2 text-sm font-medium">{t('music.healthDuplicates')}</p>
          <div className="flex flex-col gap-3">
            {data.duplicates.map((group) => (
              <div key={group.key} className="rounded-md bg-muted/50 p-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    {group.tracks[0]?.artist} — {group.tracks[0]?.title}{' '}
                    <span className="text-xs text-muted-foreground">
                      ({t(`music.healthReason_${group.reason}`)},{' '}
                      {formatBytes(group.reclaimableBytes)})
                    </span>
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
                    disabled={resolveDuplicates.isPending}
                    onClick={() =>
                      resolveDuplicates.mutate(
                        {
                          keepTrackId: group.keepBestId,
                          removeTrackIds: group.trackIds.filter((id) => id !== group.keepBestId),
                        },
                        {
                          onSuccess: (result) => {
                            toast.add({
                              type: 'success',
                              title: t('music.healthResolved', { count: result.removed }),
                            });
                            refresh();
                          },
                          onError,
                        },
                      )
                    }
                  >
                    {t('music.healthKeepBest')}
                  </Button>
                </div>
                <ul className="mt-1 flex flex-col gap-0.5 text-sm text-muted-foreground">
                  {group.tracks.map((track) =>
                    track ? (
                      <li key={track.id}>
                        {track.id === group.keepBestId ? '★ ' : ''}
                        {track.format ?? '?'} · {track.residency} ·{' '}
                        {formatBytes(track.sizeBytes ?? 0)} · {track.source}
                        {group.scores.find((score) => score.trackId === track.id)?.reasons.length
                          ? ` — ${group.scores.find((score) => score.trackId === track.id)?.reasons.join(', ')}`
                          : ''}
                      </li>
                    ) : null,
                  )}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {data && data.missing.length > 0 && (
        <section className="rounded-md border p-3">
          <p className="mb-2 text-sm font-medium">{t('music.healthMissing')}</p>
          <div className="flex flex-col gap-2">
            {data.missing.map((entry) =>
              entry.track ? (
                <div key={entry.track.id} className="text-sm">
                  <p>
                    {entry.track.artist} — {entry.track.title}{' '}
                    <span className="text-muted-foreground">({entry.reasons.join(', ')})</span>
                  </p>
                  {entry.suggestions.length > 0 ? (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {entry.suggestions.map((suggestion) => (
                        <Button
                          variant="outline"
                          size="sm"
                          key={suggestion.objectName}
                          type="button"
                          className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
                          disabled={relink.isPending}
                          onClick={() =>
                            relink.mutate(
                              { trackId: entry.track?.id ?? 0, objectName: suggestion.objectName },
                              {
                                onSuccess: () => {
                                  toast.add({
                                    type: 'success',
                                    title: t('music.healthRelinked'),
                                  });
                                  refresh();
                                },
                                onError,
                              },
                            )
                          }
                        >
                          {t('music.healthRelinkTo', { name: suggestion.objectName })} (
                          {suggestion.reasons.join(', ')})
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-muted-foreground">{t('music.healthNoSuggestion')}</p>
                  )}
                </div>
              ) : null,
            )}
          </div>
        </section>
      )}

      {data && data.quarantine.length > 0 && (
        <section className="rounded-md border p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{t('music.healthQuarantine')}</p>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
              disabled={removeQuarantined.isPending}
              onClick={() =>
                removeQuarantined.mutate(
                  {
                    trackIds: data.quarantine
                      .map((entry) => entry.track?.id)
                      .filter((id): id is number => typeof id === 'number'),
                  },
                  {
                    onSuccess: (result) => {
                      toast.add({
                        type: 'success',
                        title: t('music.healthQuarantineRemoved', { count: result.removed }),
                      });
                      refresh();
                    },
                    onError,
                  },
                )
              }
            >
              {t('music.healthQuarantineRemove')}
            </Button>
          </div>
          <ul className="flex flex-col gap-0.5 text-sm text-muted-foreground">
            {data.quarantine.map((entry) =>
              entry.track ? (
                <li key={entry.track.id}>
                  {entry.track.artist} — {entry.track.title} ({entry.reasons.join(', ')})
                </li>
              ) : null,
            )}
          </ul>
        </section>
      )}

      <section className="rounded-md border p-3">
        <p className="mb-2 text-sm font-medium">{t('music.healthBackup')}</p>
        <p className="mb-3 text-sm text-muted-foreground">{t('music.healthBackupHint')}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            disabled={backup.isFetching}
            onClick={() => void downloadBackup()}
          >
            {t('music.healthBackupDownload')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            disabled={restore.isPending}
            onClick={() => restoreRef.current?.click()}
          >
            {t('music.healthRestore')}
          </Button>
          <input
            ref={restoreRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => void restoreFromFile(event.target.files?.[0])}
          />
        </div>
      </section>
    </div>
  );
}
