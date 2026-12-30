import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '@dockflow/lib/account-mirror/remove-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { resolveProgress } from '@dockflow/lib/perf/resolve-progress';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gauge, Search, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '@/lib/account-mirror/remove-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { MUSIC_PERFORMANCE_BUDGETS } from '@/lib/music-performance';
import { scanProgress } from '@/lib/music-performance-scan-progress';
import { parseScanCheckpoint } from '@/lib/parse-scan-checkpoint';
import { resolveProgress } from '@/lib/perf/resolve-progress';
import { useTRPC } from '@/lib/trpc';

const CHECKPOINT_KEY = 'dockflow.music.scanCheckpoint';

/**
 * Music slice 25: Performance & scale view — budget catalogue, live
 * server-search timing (paged, cached), artwork thumbnail cache
 * stats/clear, and the chunked folder-scan driver with progress,
 * ETA, cancel and resume-from-checkpoint. Same music.* procedures
 * MCP agents use.
 */
export function MusicPerformanceView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [scanPath, setScanPath] = useState('');
  const [scanState, setScanState] = useState<{
    done: number;
    total: number;
    imported: number;
    errors: number;
    etaMs: number | null;
    running: boolean;
  } | null>(null);
  const cancelScan = useRef(false);
  const checkpoint = parseScanCheckpoint(
    (() => {
      try {
        return JSON.parse(readScopedMirror(CHECKPOINT_KEY) ?? 'null');
      } catch (error) {
        ignoreCaughtError(
          'read music scan checkpoint',
          error,
          'an unreadable scan checkpoint reads as none',
        );
        return null;
      }
    })(),
  );

  const catalogue = useQuery(trpc.music.performanceCatalogue.queryOptions());
  const cacheStats = useQuery(trpc.music.artworkCacheStats.queryOptions());
  const page = useQuery({
    ...trpc.music.libraryPage.queryOptions({
      query: submitted ?? '',
      limit: 50,
      sort: 'title',
      favouritesOnly: false,
    }),
    enabled: submitted !== null,
  });
  const [moreTracks, setMoreTracks] = useState<
    Array<{ id: number; title: string; artist: string }>
  >([]);
  const [moreCursor, setMoreCursor] = useState<string | null | undefined>(undefined);
  const nextCursor = moreCursor === undefined ? (page.data?.nextCursor ?? null) : moreCursor;
  const loadMore = async () => {
    if (!nextCursor) return;
    const result = await queryClient.fetchQuery(
      trpc.music.libraryPage.queryOptions({
        query: submitted ?? '',
        cursor: nextCursor,
        limit: 50,
        sort: 'title',
        favouritesOnly: false,
      }),
    );
    setMoreTracks((tracks) => [...tracks, ...result.tracks]);
    setMoreCursor(result.nextCursor);
  };
  const clearCache = useMutation(trpc.music.clearArtworkCache.mutationOptions());
  const scanChunk = useMutation(trpc.music.scanHostFolder.mutationOptions());

  const runScan = async (path: string, startOffset: number) => {
    cancelScan.current = false;
    const startedAt = Date.now();
    let offset = startOffset;
    let imported = 0;
    let errors = 0;
    setScanState({ done: offset, total: 0, imported, errors, etaMs: null, running: true });
    try {
      for (;;) {
        if (cancelScan.current) break;
        const result = await scanChunk.mutateAsync({ path, offset, limit: 100 });
        imported += result.imported;
        errors += result.errors.length;
        const doneCount = offset + result.processed;
        const progress = scanProgress(doneCount, result.total, startedAt, Date.now());
        setScanState({
          done: doneCount,
          total: result.total,
          imported,
          errors,
          etaMs: progress.etaMs,
          running: !result.done,
        });
        if (result.done || result.nextOffset === null) {
          removeScopedMirror(CHECKPOINT_KEY);
          toast.add({
            type: 'success',
            title: t('music.perfScanDone', { count: imported, total: result.total }),
          });
          break;
        }
        offset = result.nextOffset;
        writeScopedMirror(CHECKPOINT_KEY, JSON.stringify({ path, offset, total: result.total }));
      }
    } catch (error) {
      toast.add({
        type: 'error',
        title: error instanceof Error ? error.message : String(error),
      });
      setScanState((state) => (state ? { ...state, running: false } : state));
    }
    fireAndForget(
      'invalidate music library queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
    );
  };

  const budgets = catalogue.data?.budgets ?? MUSIC_PERFORMANCE_BUDGETS;
  const stats = cacheStats.data;

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Gauge className="size-5" /> {t('music.performance')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('music.perfHint')}</p>
        <ul className="mt-2 list-disc ps-5 text-sm text-muted-foreground">
          <li>{t('music.perfBudgetSearch', { ms: budgets.searchMs })}</li>
          <li>{t('music.perfBudgetPlayback', { ms: budgets.playbackStartMs })}</li>
          <li>{t('music.perfBudgetVirtual', { rows: budgets.virtualiseAboveRows })}</li>
          <li>
            {t('music.perfBudgetPage', {
              page: budgets.libraryPageMax,
              chunk: budgets.scanChunkMax,
            })}
          </li>
        </ul>
      </section>

      <section>
        <h3 className="text-sm font-medium">{t('music.perfSearchTitle')}</h3>
        <p className="text-sm text-muted-foreground">{t('music.perfSearchHint')}</p>
        <div className="mt-2 flex gap-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') setSubmitted(query);
            }}
            placeholder={t('music.searchLibrary')}
            aria-label={t('music.searchLibrary')}
            className="min-w-40 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Button
            variant="plain"
            size="none"
            type="button"
            className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm"
            onClick={() => {
              setMoreTracks([]);
              setMoreCursor(undefined);
              setSubmitted(query);
            }}
          >
            <Search className="size-4" /> {t('music.perfSearchRun')}
          </Button>
        </div>
        {page.data && (
          <p className="mt-2 text-sm">
            {t('music.perfSearchResult', {
              total: page.data.total,
              ms: page.data.elapsedMs,
              cached: page.data.cached ? t('music.perfCached') : t('music.perfFresh'),
            })}
          </p>
        )}
        {page.data && page.data.tracks.length > 0 && (
          <ul className="mt-1 text-sm text-muted-foreground">
            {[...page.data.tracks, ...moreTracks].map((track) => (
              <li key={track.id} className="truncate">
                {track.title} — {track.artist}
              </li>
            ))}
          </ul>
        )}
        {page.data && nextCursor && (
          <Button
            variant="plain"
            size="none"
            type="button"
            className="mt-2 flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm"
            onClick={() => void loadMore()}
          >
            {t('music.perfSearchMore')}
          </Button>
        )}
      </section>

      <section>
        <h3 className="text-sm font-medium">{t('music.perfArtworkTitle')}</h3>
        <p className="text-sm text-muted-foreground">
          {stats
            ? t('music.perfArtworkStats', {
                entries: stats.entries,
                mb: Math.round((stats.bytes / 1024 / 1024) * 10) / 10,
                maxMb: Math.round(stats.maxBytes / 1024 / 1024),
              })
            : t('music.perfLoading')}
        </p>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="mt-2 flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm"
          onClick={() =>
            clearCache.mutate(undefined, {
              onSuccess: () => {
                fireAndForget(
                  'invalidate music artwork cache stats queries',
                  queryClient.invalidateQueries({
                    queryKey: trpc.music.artworkCacheStats.queryKey(),
                  }),
                );
                toast.add({ type: 'success', title: t('music.perfArtworkCleared') });
              },
              onError: (error) => toast.add({ type: 'error', title: error.message }),
            })
          }
        >
          <Trash2 className="size-4" /> {t('music.perfArtworkClear')}
        </Button>
      </section>

      <section>
        <h3 className="text-sm font-medium">{t('music.perfScanTitle')}</h3>
        <p className="text-sm text-muted-foreground">{t('music.perfScanHint')}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <input
            value={scanPath}
            onChange={(event) => setScanPath(event.target.value)}
            placeholder={t('music.perfScanPath')}
            aria-label={t('music.perfScanPath')}
            className="min-w-40 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Button
            variant="plain"
            size="none"
            type="button"
            disabled={!scanPath || scanState?.running}
            className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
            onClick={() => void runScan(scanPath, 0)}
          >
            {t('music.perfScanStart')}
          </Button>
          {checkpoint && !scanState?.running && (
            <Button
              variant="plain"
              size="none"
              type="button"
              className="rounded-md border px-3 py-1.5 text-sm"
              onClick={() => void runScan(checkpoint.path, checkpoint.offset)}
            >
              {t('music.perfScanResume', {
                offset: checkpoint.offset,
                total: checkpoint.total,
              })}
            </Button>
          )}
          {scanState?.running && (
            <Button
              variant="plain"
              size="none"
              type="button"
              className="rounded-md border px-3 py-1.5 text-sm"
              onClick={() => {
                cancelScan.current = true;
              }}
            >
              {t('music.perfScanCancel')}
            </Button>
          )}
        </div>
        {scanState &&
          (() => {
            // Honest progress (§10): until the first chunk reports a
            // measured total the bar is indeterminate with a stage
            // label, never a fabricated percentage.
            const progress = resolveProgress({
              done: scanState.done,
              total: scanState.total > 0 ? scanState.total : null,
            });
            return (
              <div className="mt-2">
                <div
                  className="h-2 overflow-hidden rounded bg-muted"
                  role="progressbar"
                  aria-valuenow={
                    progress.percent === null ? undefined : Math.round(progress.percent)
                  }
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={t('music.perfScanTitle')}
                >
                  <div
                    className={
                      progress.percent === null
                        ? 'h-full w-1/3 animate-pulse bg-primary'
                        : 'h-full bg-primary transition-[width]'
                    }
                    style={
                      progress.percent === null ? undefined : { width: `${progress.percent}%` }
                    }
                  />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {progress.kind === 'indeterminate'
                    ? t('music.perfScanCounting')
                    : t('music.perfScanProgress', {
                        done: scanState.done,
                        total: scanState.total,
                        imported: scanState.imported,
                        errors: scanState.errors,
                        eta:
                          scanState.etaMs === null
                            ? '—'
                            : `${Math.max(1, Math.round(scanState.etaMs / 1000))}s`,
                      })}
                </p>
              </div>
            );
          })()}
      </section>
    </div>
  );
}
