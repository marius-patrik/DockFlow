import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
import { HonestProgress } from '@dockflow/lib/components/ui/progress';
import { toast } from '@dockflow/lib/components/ui/toast';
import { errorReason } from '@dockflow/lib/microcopy/error-reason';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Pause, Play, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getMusicHost } from '../music-host/get-music-host';

/**
 * Music slice 11: server audio analysis view — library analysis queue
 * (progress, pause/resume/cancel), coverage and averages, Camelot key
 * distribution, and most-energetic / loudest / quietest rankings.
 * Results also feed smart-playlist fields (energy, danceability,
 * valence, loudnessLufs) and fill BPM/musical key metadata.
 */

interface BriefTrack {
  id: number;
  title: string;
  artist: string;
  bpm: number | null;
  musicalKey: string;
  camelot: string | null;
  loudnessLufs: number | null;
  energy: number | null;
  danceability: number | null;
  valence: number | null;
}

function Ranking({
  title,
  rows,
  value,
}: {
  title: string;
  rows: BriefTrack[];
  value: (row: BriefTrack) => string;
}) {
  if (!rows.length) return null;
  return (
    <div className="min-w-0">
      <p className="mb-1 text-sm font-medium">{title}</p>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted"
          >
            <span className="min-w-0 flex-1 truncate">
              {row.title}
              {row.artist ? <span className="text-muted-foreground"> — {row.artist}</span> : null}
            </span>
            {row.camelot ? (
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs">{row.camelot}</span>
            ) : null}
            <span className="shrink-0 text-xs text-muted-foreground">{value(row)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MusicAnalysisView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const queryClient = useQueryClient();
  const overview = useQuery(trpc.music.analysisOverview.queryOptions());
  const queue = useQuery({
    ...trpc.music.analysisQueue.queryOptions(),
    refetchInterval: (query) =>
      query.state.data?.state === 'running' || query.state.data?.state === 'paused' ? 1500 : false,
  });
  const invalidate = () => {
    fireAndForget(
      'invalidate music analysis overview queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.analysisOverview.queryKey() }),
    );
    fireAndForget(
      'invalidate music analysis queue queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.analysisQueue.queryKey() }),
    );
    fireAndForget(
      'invalidate music library queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
    );
  };
  const analyzeLibrary = useMutation(
    trpc.music.analyzeLibrary.mutationOptions({
      onSuccess: invalidate,
      onError: (error) =>
        toast.errorCopy({
          what: t('errorCopy.musicAnalysisWhat'),
          why: errorReason(error),
          action: t('errorCopy.musicAnalysisAction'),
          preserved: t('errorCopy.musicAnalysisPreserved'),
        }),
    }),
  );
  const control = useMutation(
    trpc.music.analysisQueueControl.mutationOptions({ onSuccess: invalidate }),
  );
  const data = overview.data;
  const job = queue.data;
  const running = job?.state === 'running' || job?.state === 'paused';

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Activity className="size-4" />
        <p className="text-sm font-medium">{t('music.analysis')}</p>
        <span className="text-sm text-muted-foreground">
          {data
            ? t('music.analysisCoverage', {
                analysed: data.analysedTracks,
                total: data.serverTracks,
              })
            : '…'}
        </span>
        <span className="flex-1" />
        {running ? (
          <>
            {job?.state === 'running' ? (
              <Button
                variant="outline"
                size="sm"
                type="button"
                className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
                onClick={() => control.mutate({ action: 'pause' })}
              >
                <Pause className="size-4" /> {t('music.analysisPause')}
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                type="button"
                className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
                onClick={() => control.mutate({ action: 'resume' })}
              >
                <Play className="size-4" /> {t('music.analysisResume')}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
              onClick={() => control.mutate({ action: 'cancel' })}
            >
              <Square className="size-4" /> {t('music.analysisCancel')}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
              disabled={analyzeLibrary.isPending}
              onClick={() => analyzeLibrary.mutate({ onlyMissing: true, limit: 500 })}
            >
              {t('music.analysisRunMissing')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
              disabled={analyzeLibrary.isPending}
              onClick={() => analyzeLibrary.mutate({ onlyMissing: false, limit: 500 })}
            >
              {t('music.analysisRunAll')}
            </Button>
          </>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{t('music.analysisHint')}</p>
      {job && (running || job.state === 'finished') ? (
        <div className="flex flex-col gap-1">
          <HonestProgress
            done={job.done}
            total={job.total > 0 ? job.total : undefined}
            stage={job.currentTitle ?? t('music.analysis')}
          />
          <p className="text-xs text-muted-foreground">
            {job.done}/{job.total}
            {job.failed ? ` · ${t('music.analysisFailed', { count: job.failed })}` : ''}
            {job.currentTitle ? ` · ${job.currentTitle}` : ''}
            {job.state === 'paused' ? ` · ${t('music.analysisPaused')}` : ''}
          </p>
          {job.errors.map((error) => (
            <p key={error} className="text-xs text-destructive">
              {error}
            </p>
          ))}
        </div>
      ) : null}
      {data && data.analysedTracks > 0 ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {(
              [
                [t('music.analysisAvgBpm'), data.averageBpm],
                [t('music.analysisAvgLoudness'), data.averageLoudnessLufs],
                [t('music.analysisAvgEnergy'), data.averageEnergy],
                [t('music.analysisAvgDanceability'), data.averageDanceability],
                [t('music.analysisAvgValence'), data.averageValence],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-lg font-medium">{value ?? '—'}</p>
              </div>
            ))}
          </div>
          {data.camelot.length ? (
            <div>
              <p className="mb-1 text-sm font-medium">{t('music.analysisCamelot')}</p>
              <div className="flex flex-wrap gap-1.5">
                {data.camelot.map((entry) => (
                  <span key={entry.code} className="rounded bg-muted px-2 py-0.5 text-xs">
                    {entry.code} · {entry.count}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          <div className="grid gap-4 lg:grid-cols-3">
            <Ranking
              title={t('music.analysisMostEnergetic')}
              rows={data.mostEnergetic}
              value={(row) => `${row.energy ?? '—'} · ${row.bpm ?? '—'} BPM`}
            />
            <Ranking
              title={t('music.analysisLoudest')}
              rows={data.loudest}
              value={(row) => `${row.loudnessLufs ?? '—'} LUFS`}
            />
            <Ranking
              title={t('music.analysisQuietest')}
              rows={data.quietest}
              value={(row) => `${row.loudnessLufs ?? '—'} LUFS`}
            />
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t('music.analysisEmpty')}</p>
      )}
    </div>
  );
}
