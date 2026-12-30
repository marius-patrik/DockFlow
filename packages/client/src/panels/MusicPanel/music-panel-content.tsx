/** Music panel now-playing and primary views (split from ../MusicPanel.tsx). */

import { Music2, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from 'lucide-react';
import { Suspense } from 'react';
import { MusicAccessibilityView } from '@/components/music/music-accessibility-view';
import { MusicAnalysisView } from '@/components/music/music-analysis-view';
import { MusicAutomationView } from '@/components/music/music-automation-view';
import { MusicAutomixView } from '@/components/music/music-automix-view';
import { MusicCatalogueView } from '@/components/music/music-catalogue-view';
import { MusicCreationView } from '@/components/music/music-creation-view';
import { MusicDevicesView } from '@/components/music/music-devices-view';
import { MusicDiscoveryView } from '@/components/music/music-discovery-view';
import { MusicEnrichmentView } from '@/components/music/music-enrichment-view';
import { MusicFormatsView } from '@/components/music/music-formats-view';
import { MusicHealthView } from '@/components/music/music-health-view';
import { MusicLibraryView } from '@/components/music/music-library-views';
import { MusicLyricsView } from '@/components/music/music-lyrics-view';
import { MusicMetadataEditor } from '@/components/music/music-metadata-editor';
import { MusicMetadataView } from '@/components/music/music-metadata-view';
import { MusicMixesView } from '@/components/music/music-mixes-view';
import { MusicOfflineView } from '@/components/music/music-offline-view';
import { MusicPagesView } from '@/components/music/music-pages-view';
import { MusicPlaybackControls } from '@/components/music/music-playback-controls';
import { MusicPlaylistIoView } from '@/components/music/music-playlist-io-view';
import { MusicPlaylistPagesView } from '@/components/music/music-playlist-pages-view';
import { MusicPodcastView } from '@/components/music/music-podcast-view';
import { MusicPrivacyView } from '@/components/music/music-privacy-view';
import { MusicRadioView } from '@/components/music/music-radio-view';
import { MusicRemoteSourcesView } from '@/components/music/music-remote-sources-view';
import { MusicResidencyView } from '@/components/music/music-residency-view';
import { MusicSettingsView } from '@/components/music/music-settings-view';
import { MusicSocialView } from '@/components/music/music-social-view';
import { MusicSourcesView } from '@/components/music/music-sources-view';
import { MusicStatsView } from '@/components/music/music-stats-view';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { abLoopJump } from '@/lib/ab-loop-jump';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { advanceAbLoop } from '@/lib/advance-ab-loop';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { crossfadeInFactor } from '@/lib/crossfade-in-factor';
import { crossfadeOutFactor } from '@/lib/crossfade-out-factor';
import { introSkipDue } from '@/lib/intro-skip-due';
import { nextQueueIndex } from '@/lib/music-queue-next-queue-index';
import { omitUndefined } from '@/lib/omit-undefined';
import { parseResumeMap } from '@/lib/parse-resume-map';
import { playbackRecoveryPlan } from '@/lib/playback-recovery-plan';
import { recordResume } from '@/lib/record-resume';
import { endpointMediaUrl } from '@/lib/remote-servers/endpoint-media-url';
import { sleepStopOnTrackEnd } from '@/lib/sleep-stop-on-track-end';
import { MusicNowPlayingView, MusicPerformanceView } from './shared';
import type { MusicPanelContext } from './use-music-panel';

export function MusicPanelContent({ ctx }: { ctx: MusicPanelContext }) {
  const {
    t,
    trpc,
    queryClient,
    nowPlaying,
    playing,
    setPlaying,
    audioRef,
    bufferedRanges,
    setBufferedRanges,
    recoveryAttemptRef,
    resumeSavedAtRef,
    queue,
    setQueue,
    view,
    setView,
    positionMs,
    setPositionMs,
    durationMs,
    setDurationMs,
    prefs,
    setPrefs,
    abLoop,
    setAbLoop,
    sleepTimer,
    setSleepTimer,
    buffering,
    setBuffering,
    metadataTracks,
    setMetadataTracks,
    setFocusedTarget,
    statsPeriod,
    setStatsPeriod,
    historyQuery,
    setHistoryQuery,
    privateMode,
    setPrivateMode,
    a11yPrefs,
    setA11yPrefs,
    musicSettings,
    streamUrlFor,
    library,
    lyrics,
    remove,
    favourite,
    updateMetadata,
    undoMetadata,
    metadataUndo,
    setMetadataUndo,
    playlists,
    addToPlaylist,
    episodeProgressSavedAt,
    exportLibrary,
    exportHistory,
    deleteHistory,
    history,
    statistics,
    waveform,
    searchedHistory,
    invalidatePlaylists,
    invalidateLibrary,
    getAnalyser,
    seekBy,
    play,
    toggle,
    libraryById,
    queueItemFor,
    playStation,
    playRemote,
    playEpisode,
    saveEpisodeProgress,
    playContext,
    stepQueue,
    enqueue,
    runVoiceCommand,
    musicDevices,
    transferTo,
    downloadExport,
  } = ctx;

  return (
    <>
      <div aria-live="polite" role="status" className="sr-only">
        {a11yPrefs.announceTrackChanges && nowPlaying
          ? t('music.a11yNowPlayingAnnounce', {
              title: nowPlaying.title,
              artist: nowPlaying.artist,
            })
          : ''}
      </div>
      {nowPlaying && (
        <div className="mb-4 flex items-center gap-3 rounded-lg border p-3">
          <Button
            variant="ghost"
            size="default"
            type="button"
            aria-label={t('music.now')}
            onClick={() => setView('now')}
          >
            {nowPlaying.artworkUrl ? (
              <img
                src={endpointMediaUrl(nowPlaying.artworkUrl)}
                alt=""
                className="size-14 rounded"
              />
            ) : (
              <span className="flex size-14 items-center justify-center rounded bg-muted">
                <Music2 className="size-6" />
              </span>
            )}
          </Button>
          <div className="min-w-0 flex-1">
            <Button
              variant="row"
              size="sm"
              type="button"
              className="block max-w-full truncate text-start font-medium hover:underline"
              onClick={() => setView('now')}
            >
              {nowPlaying.title}
            </Button>
            <p className="truncate text-sm text-muted-foreground">{nowPlaying.artist}</p>
            {/* No caption file exists for music playback; lyrics render
                as text in the panel, so the track carries no source. */}
            <audio
              ref={audioRef}
              src={nowPlaying.url}
              controls
              crossOrigin="anonymous"
              className="mt-2 w-full"
              onPlay={() => {
                setPlaying(true);
                setBuffering(false);
              }}
              onLoadedMetadata={(event) => {
                if (Number.isFinite(event.currentTarget.duration))
                  setDurationMs(event.currentTarget.duration * 1000);
                if (nowPlaying.resumeSec) event.currentTarget.currentTime = nowPlaying.resumeSec;
              }}
              onPause={(event) => {
                setPlaying(false);
                saveEpisodeProgress(event.currentTarget);
              }}
              onWaiting={() => setBuffering(true)}
              onCanPlay={() => setBuffering(false)}
              onError={(event) => {
                setBuffering(false);
                const code = event.currentTarget.error?.code;
                const plan = playbackRecoveryPlan({
                  attempt: recoveryAttemptRef.current,
                  errorKind:
                    code === 2
                      ? 'network'
                      : code === 3
                        ? 'decode'
                        : code === 4
                          ? 'src-not-supported'
                          : code === 1
                            ? 'aborted'
                            : 'unknown',
                });
                if (plan.action === 'retry' && !nowPlaying.live) {
                  recoveryAttemptRef.current += 1;
                  const audio = event.currentTarget;
                  const atSec = audio.currentTime;
                  setTimeout(() => {
                    audio.load();
                    audio.currentTime = atSec;
                    void audio.play().catch((error) => {
                      ignoreCaughtError(
                        'retry music playback',
                        error,
                        'a blocked playback retry leaves playback paused',
                      );
                      return {};
                    });
                  }, plan.delayMs);
                  return;
                }
                toast.add({ type: 'error', title: t('music.playbackError') });
                if (!nowPlaying.live && !nowPlaying.episodeId && queue.items.length > 1)
                  stepQueue(1, true);
              }}
              onEnded={(event) => {
                if (nowPlaying.episodeId) {
                  saveEpisodeProgress(event.currentTarget);
                  setPlaying(false);
                  return;
                }
                if (nowPlaying.live) {
                  setPlaying(false);
                  return;
                }
                if (
                  sleepStopOnTrackEnd(sleepTimer, {
                    isLastInContext: queue.currentIndex >= queue.items.length - 1,
                  })
                ) {
                  setSleepTimer(null);
                  setPlaying(false);
                  return;
                }
                stepQueue(1, true);
              }}
              onTimeUpdate={(event) => {
                const audio = event.currentTarget;
                // music.crossfadeSec: equal-power fade out at the
                // end and in at the start of each track.
                if (musicSettings.crossfadeSec > 0 && Number.isFinite(audio.duration)) {
                  audio.volume =
                    prefs.volume *
                    Math.min(
                      crossfadeOutFactor(
                        audio.duration - audio.currentTime,
                        musicSettings.crossfadeSec,
                      ),
                      crossfadeInFactor(audio.currentTime, musicSettings.crossfadeSec),
                    );
                }
                setPositionMs(audio.currentTime * 1000);
                if (Number.isFinite(audio.duration)) setDurationMs(audio.duration * 1000);
                if (nowPlaying.episodeId && Date.now() - episodeProgressSavedAt.current > 10_000)
                  saveEpisodeProgress(audio);
                const jump = abLoopJump(abLoop, audio.currentTime);
                if (jump != null) audio.currentTime = jump;
                const ranges: Array<[number, number]> = [];
                for (let i = 0; i < audio.buffered.length; i += 1) {
                  ranges.push([audio.buffered.start(i), audio.buffered.end(i)]);
                }
                setBufferedRanges(ranges);
                if (
                  nowPlaying.trackId != null &&
                  Number.isFinite(audio.duration) &&
                  Date.now() - resumeSavedAtRef.current > 5000
                ) {
                  resumeSavedAtRef.current = Date.now();
                  const map = recordResume(
                    parseResumeMap(readScopedMirror('dockflow.music.resume')),
                    `track:${nowPlaying.trackId}`,
                    {
                      positionSec: audio.currentTime,
                      durationSec: audio.duration,
                      updatedAtMs: Date.now(),
                    },
                  );
                  writeScopedMirror('dockflow.music.resume', JSON.stringify(map));
                }
                if (introSkipDue(prefs, audio.currentTime) && !nowPlaying.live) {
                  stepQueue(1, true);
                }
              }}
            >
              <track kind="captions" />
            </audio>
            <div className="mt-1 flex items-center gap-3">
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={t('music.previous')}
                className={
                  a11yPrefs.largeTargets
                    ? 'flex min-h-12 min-w-12 items-center justify-center'
                    : undefined
                }
                onClick={() => stepQueue(-1)}
              >
                <SkipBack className="size-4" />
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={t('music.next')}
                className={
                  a11yPrefs.largeTargets
                    ? 'flex min-h-12 min-w-12 items-center justify-center'
                    : undefined
                }
                onClick={() => stepQueue(1)}
              >
                <SkipForward className="size-4" />
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={t('music.shuffle')}
                aria-pressed={queue.shuffle}
                className={`${queue.shuffle ? 'text-primary' : 'text-muted-foreground'} ${a11yPrefs.largeTargets ? 'flex min-h-12 min-w-12 items-center justify-center' : ''}`}
                onClick={() => setQueue({ ...queue, shuffle: !queue.shuffle })}
              >
                <Shuffle className="size-4" />
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={t('music.repeat')}
                aria-pressed={queue.repeat !== 'off'}
                className={`${queue.repeat !== 'off' ? 'text-primary' : 'text-muted-foreground'} ${a11yPrefs.largeTargets ? 'flex min-h-12 min-w-12 items-center justify-center' : ''}`}
                onClick={() =>
                  setQueue({
                    ...queue,
                    repeat: queue.repeat === 'off' ? 'all' : queue.repeat === 'all' ? 'one' : 'off',
                  })
                }
              >
                {queue.repeat === 'one' ? (
                  <Repeat1 className="size-4" />
                ) : (
                  <Repeat className="size-4" />
                )}
              </Button>
              {queue.contextLabel && (
                <span className="text-xs text-muted-foreground">
                  {queue.contextLabel} · {queue.currentIndex + 1}/{queue.items.length}
                </span>
              )}
            </div>
            <MusicPlaybackControls
              prefs={prefs}
              onPrefs={setPrefs}
              onSeekBy={seekBy}
              abLoop={abLoop}
              onAbLoop={() =>
                setAbLoop((loop) => advanceAbLoop(loop, audioRef.current?.currentTime ?? 0))
              }
              sleepTimer={sleepTimer}
              onSleepTimer={setSleepTimer}
              buffering={buffering}
            />
            {(() => {
              const nextIndex = nextQueueIndex(queue, { auto: true });
              const nextItem =
                nextIndex >= 0 && nextIndex !== queue.currentIndex
                  ? queue.items[nextIndex]
                  : undefined;
              const nextTrack =
                nextItem?.trackId != null ? libraryById.get(nextItem.trackId) : undefined;
              const nextUrl =
                nextTrack?.residency === 'server' ? streamUrlFor(nextTrack.id) : nextItem?.url;
              return nextUrl ? (
                <audio key={nextUrl} src={nextUrl} preload="auto" className="hidden">
                  <track kind="captions" />
                </audio>
              ) : null;
            })()}
          </div>
        </div>
      )}

      {view === 'now' &&
        (nowPlaying ? (
          <div className="mb-4">
            <Suspense fallback={null}>
              <MusicNowPlayingView
                track={nowPlaying}
                playing={playing}
                positionMs={positionMs}
                durationMs={durationMs}
                bufferedRanges={bufferedRanges}
                favourite={
                  nowPlaying.trackId != null
                    ? Boolean(libraryById.get(nowPlaying.trackId)?.favourite)
                    : false
                }
                playlists={(playlists.data ?? [])
                  .filter((playlist) => playlist.kind !== 'smart')
                  .map((playlist) => ({ id: playlist.id, name: playlist.name }))}
                waveformPeaks={waveform.data?.peaks ?? []}
                lyrics={lyrics.data}
                lyricsLoading={lyrics.isFetching}
                getAnalyser={getAnalyser}
                onToggle={toggle}
                onStep={(direction) => stepQueue(direction)}
                onSeek={(sec) => {
                  if (audioRef.current) audioRef.current.currentTime = Math.max(0, sec);
                }}
                onFavourite={() => {
                  if (nowPlaying.trackId == null) return;
                  const current = libraryById.get(nowPlaying.trackId);
                  favourite.mutate(
                    { id: nowPlaying.trackId, favourite: !current?.favourite },
                    { onSuccess: () => void invalidateLibrary() },
                  );
                }}
                onAddToPlaylist={(playlistId) => {
                  if (nowPlaying.trackId == null) return;
                  addToPlaylist.mutate(
                    { id: playlistId, trackIds: [nowPlaying.trackId] },
                    {
                      onSuccess: () => {
                        fireAndForget('invalidate music playlists queries', invalidatePlaylists());
                        toast.add({ type: 'success', title: t('music.addedToPlaylist') });
                      },
                    },
                  );
                }}
                onGoArtist={() => setView('artists')}
                onGoAlbum={() => setView('albums')}
                onOpenQueue={() => setView('queue')}
              />
            </Suspense>
          </div>
        ) : (
          <p className="mb-4 text-sm text-muted-foreground">{t('music.nowEmpty')}</p>
        ))}

      {metadataUndo.length > 0 && (
        <Button
          variant="plain"
          size="none"
          type="button"
          className="mb-4 rounded-md border px-3 py-1.5 text-sm font-medium"
          onClick={() =>
            undoMetadata.mutate(
              { entries: metadataUndo as never },
              {
                onSuccess: () => {
                  setMetadataUndo([]);
                  fireAndForget('invalidate music library queries', invalidateLibrary());
                },
              },
            )
          }
        >
          {t('music.metadataUndo')}
        </Button>
      )}
      {metadataTracks && (
        <MusicMetadataEditor
          tracks={metadataTracks}
          saving={updateMetadata.isPending}
          onClose={() => setMetadataTracks(null)}
          onSave={(ids, patch) =>
            updateMetadata.mutate(
              { ids, patch: omitUndefined(patch) },
              {
                onSuccess: (data) => {
                  setMetadataTracks(null);
                  setMetadataUndo(data.undo as Array<Record<string, unknown>>);
                  fireAndForget('invalidate music library queries', invalidateLibrary());
                  fireAndForget('invalidate music playlists queries', invalidatePlaylists());
                },
              },
            )
          }
        />
      )}
      {(view === 'songs' ||
        view === 'albums' ||
        view === 'artists' ||
        view === 'genres' ||
        view === 'composers' ||
        view === 'years' ||
        view === 'favourites' ||
        view === 'recent') && (
        <MusicLibraryView
          section={view}
          tracks={library.data ?? []}
          history={history.data ?? []}
          onPlayContext={(tracks, index, label) =>
            playContext(
              tracks.map(queueItemFor),
              index,
              label,
              view === 'albums' ? 'album' : view === 'artists' ? 'artist' : 'library',
            )
          }
          onEnqueue={(track, next) => enqueue(queueItemFor(track), next)}
          onFavourite={(track) =>
            favourite.mutate(
              { id: track.id, favourite: !track.favourite },
              { onSuccess: () => void invalidateLibrary() },
            )
          }
          onRemove={(track) =>
            remove.mutate({ id: track.id }, { onSuccess: () => void invalidateLibrary() })
          }
          onEditMetadata={setMetadataTracks}
          onFocusTarget={setFocusedTarget}
        />
      )}

      {view === 'radio' && (
        <MusicRadioView
          onPlayStation={playStation}
          onPlayLocalIds={(ids) => {
            const items = ids
              .map((id) => libraryById.get(id))
              .filter(Boolean)
              .map((track) => queueItemFor(track!));
            if (items.length) playContext(items, 0, t('music.radioSeeded'), 'radio');
          }}
          nowPlayingStationId={nowPlaying?.live ? (nowPlaying.stationId ?? null) : null}
        />
      )}
      {view === 'freeSources' && (
        <MusicRemoteSourcesView
          onPlayRemote={playRemote}
          onPlayLocal={(trackId) => {
            const track = libraryById.get(trackId);
            if (track) playContext([queueItemFor(track)], 0, t('music.freeSources'));
          }}
        />
      )}
      {view === 'residency' && (
        <MusicResidencyView
          onPlayLocal={(trackId) => {
            const track = libraryById.get(trackId);
            if (track) playContext([queueItemFor(track)], 0, t('music.residency'));
          }}
          onPlayClientFile={(clientPlay) => play(clientPlay)}
        />
      )}
      {view === 'catalogue' && <MusicCatalogueView />}
      {view === 'pages' && <MusicPagesView />}
      {view === 'podcasts' && (
        <MusicPodcastView
          onPlayEpisode={playEpisode}
          nowPlayingEpisodeId={nowPlaying?.episodeId ?? null}
          currentPositionSec={positionMs / 1000}
          onSeekCurrent={(sec) => {
            if (audioRef.current) audioRef.current.currentTime = sec;
          }}
        />
      )}
      {view === 'analysis' && <MusicAnalysisView />}
      {view === 'automix' && (
        <MusicAutomixView
          onPlaySet={(trackIds, label) =>
            playContext(
              trackIds
                .map((id) => libraryById.get(id))
                .filter((track) => track !== undefined)
                .map(queueItemFor),
              0,
              label,
              'mix',
            )
          }
        />
      )}
      {view === 'creation' && <MusicCreationView />}
      {view === 'playlistTools' && <MusicPlaylistIoView />}
      {view === 'playlistPages' && <MusicPlaylistPagesView />}
      {view === 'mixes' && <MusicMixesView />}
      {view === 'sources' && <MusicSourcesView />}
      {view === 'lyrics' && <MusicLyricsView />}
      {view === 'discover' && (
        <MusicDiscoveryView
          onPlaySet={(trackIds, label) =>
            playContext(
              trackIds
                .map((id) => libraryById.get(id))
                .filter((track) => track !== undefined)
                .map(queueItemFor),
              0,
              label,
              'mix',
            )
          }
        />
      )}
      {view === 'enrichment' && (
        <MusicEnrichmentView
          onPlaySet={(trackIds, label) =>
            playContext(
              trackIds
                .map((id) => libraryById.get(id))
                .filter((track) => track !== undefined)
                .map(queueItemFor),
              0,
              label,
              'mix',
            )
          }
        />
      )}
      {view === 'social' && <MusicSocialView />}
      {view === 'devices' && (
        <MusicDevicesView
          deviceId={musicDevices.deviceId}
          deviceName={musicDevices.deviceName}
          onRename={musicDevices.setDeviceName}
          nowTitle={nowPlaying?.title ?? ''}
          nowArtist={nowPlaying?.artist ?? ''}
          playing={playing}
          onLocalToggle={toggle}
          onLocalNext={() => stepQueue(1)}
          onLocalPrevious={() => stepQueue(-1)}
          onTransfer={transferTo}
        />
      )}
      {view === 'automation' && <MusicAutomationView />}
      {view === 'accessibility' && (
        <MusicAccessibilityView
          prefs={a11yPrefs}
          onPrefs={setA11yPrefs}
          onVoiceCommand={runVoiceCommand}
        />
      )}
      {view === 'performance' && (
        <Suspense fallback={null}>
          <MusicPerformanceView />
        </Suspense>
      )}
      {view === 'privacy' && <MusicPrivacyView privateMode={privateMode} />}
      {view === 'formats' && (
        <MusicFormatsView
          trackId={nowPlaying?.trackId ?? null}
          trackTitle={nowPlaying?.title ?? ''}
        />
      )}
      {view === 'metadata' && (
        <MusicMetadataView
          trackId={nowPlaying?.trackId ?? null}
          trackTitle={nowPlaying?.title ?? ''}
        />
      )}
      {view === 'health' && <MusicHealthView />}
      {view === 'offline' && <MusicOfflineView />}
      {view === 'settings' && (
        <MusicSettingsView
          eqGains={prefs.eqGains}
          onApplyEqPreset={(gains) => setPrefs((p) => ({ ...p, eqGains: gains }))}
        />
      )}
      {view === 'stats' && (
        <MusicStatsView
          data={statistics.data}
          loading={statistics.isFetching}
          period={statsPeriod}
          onPeriod={setStatsPeriod}
          history={searchedHistory.data ?? []}
          historyQuery={historyQuery}
          onHistoryQuery={setHistoryQuery}
          privateMode={privateMode}
          onPrivateMode={setPrivateMode}
          onExportLibrary={(format) =>
            exportLibrary.mutate(
              { format },
              { onSuccess: (data) => downloadExport(data.filename, data.content) },
            )
          }
          onExportHistory={(format) =>
            exportHistory.mutate(
              { format, query: historyQuery, period: statsPeriod },
              { onSuccess: (data) => downloadExport(data.filename, data.content) },
            )
          }
          onDeleteHistory={(scope) =>
            deleteHistory.mutate(
              scope === 'all'
                ? { scope: 'all' }
                : {
                    scope: 'before',
                    before: new Date(Date.now() - 30 * 86_400_000).toISOString(),
                  },
              {
                onSuccess: (data) => {
                  toast.add({ type: 'success', title: `${data.deleted} deleted` });
                  fireAndForget(
                    'invalidate music history queries',
                    queryClient.invalidateQueries({
                      queryKey: trpc.music.history.queryKey(),
                    }),
                  );
                  fireAndForget(
                    'invalidate music statistics queries',
                    queryClient.invalidateQueries({
                      queryKey: trpc.music.statistics.queryKey(),
                    }),
                  );
                },
              },
            )
          }
        />
      )}
    </>
  );
}
