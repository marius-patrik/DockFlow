import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { toast } from '@dockflow/lib/components/ui/toast';
import { foldDiacritics } from '@dockflow/lib/fold-diacritics';
import { endpointUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { autoplayPlan } from '@/lib/autoplay-plan';
import { buildContextQueue } from '@/lib/build-context-queue';
import { contextQueueItems } from '@/lib/context-queue-items';
import { enqueueQueueItem } from '@/lib/enqueue-queue-item';
import { insertQueuedItems } from '@/lib/insert-queued-items';
import { nextQueueIndex } from '@/lib/music-queue-next-queue-index';
import { previousQueueIndex } from '@/lib/music-queue-previous-queue-index';
import { nextRepeatMode } from '@/lib/music-shell';
import { parseQueueDepthPrefs } from '@/lib/parse-queue-depth-prefs';
import { parseResumeMap } from '@/lib/parse-resume-map';
import { resolveMusicSettings } from '@/lib/resolve-music-settings';
import { resumeAudioContext } from '@/lib/resume-audio-context';
import { seekTarget } from '@/lib/seek-target';
import { getSettingsValues } from '@/lib/settings';
import { shouldResume } from '@/lib/should-resume';
import type { MusicVoiceCommand } from '../../functions/music-accessibility';
import type { MusicQueueContextKind, MusicQueueItem } from '../../functions/music-queue';
import type { PlayableEpisode } from '../music/music-podcast-view';
import type { PlayableStation } from '../music/music-radio-view';

import type { Playable } from './shared';
import type { MusicPanelCore } from './use-music-panel-core';

export function useMusicPanelPlayback(ctx: MusicPanelCore) {
  const {
    t,
    trpc,
    trpcClient,
    queryClient,
    setQuery,
    setSubmitted,
    nowPlaying,
    setNowPlaying,
    playing,
    setPlaying,
    setLyricsFor,
    audioRef,
    graphRef,
    setBufferedRanges,
    recoveryAttemptRef,
    queue,
    setQueue,
    setView,
    setPositionMs,
    setDurationMs,
    setPrefs,
    setAbLoop,
    privateMode,
    autoplayBusyRef,
    musicSettings,
    streamUrlFor,
    library,
    recordPlay,
    recordRadioPlay,
    updateEpisodeProgress,
    episodeProgressSavedAt,
    ensureGraph,
  } = ctx;

  const seekBy = useCallback(
    (deltaSec: number) => {
      const audio = audioRef.current;
      if (audio) audio.currentTime = seekTarget(audio.currentTime, deltaSec, audio.duration);
    },
    [audioRef.current],
  );

  useEffect(() => {
    writeScopedMirror('dockflow.music.private', privateMode ? '1' : '0');
  }, [privateMode]);
  const privateRef = useRef(privateMode);
  privateRef.current = privateMode;
  const recordRef = useRef(recordPlay.mutate);
  recordRef.current = recordPlay.mutate;
  const play = useCallback(
    (track: Playable) => {
      setNowPlaying(track);
      setPositionMs(0);
      setDurationMs(0);
      if (
        document.hidden &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        resolveMusicSettings(getSettingsValues()).notifications
      )
        new Notification(track.title, {
          body: track.artist,
          ...(track.artworkUrl ? { icon: track.artworkUrl } : {}),
        });
      setAbLoop({ aSec: null, bSec: null });
      if (!track.live && !track.episodeId && !privateRef.current)
        recordRef.current({
          trackId: track.trackId ?? null,
          title: track.title,
          artist: track.artist,
          album: track.album ?? '',
          artworkUrl: track.artworkUrl ?? null,
          contextLabel: '',
        });
      setLyricsFor(
        track.live || track.episodeId ? null : { artist: track.artist, title: track.title },
      );
      recoveryAttemptRef.current = 0;
      setBufferedRanges([]);
      requestAnimationFrame(() => {
        ensureGraph();
        // Guarded: resuming a closed context (unmount raced this play)
        // rejects with InvalidStateError and spams the console.
        resumeAudioContext(graphRef.current?.ctx);
        const resumeKey = track.trackId != null ? `track:${track.trackId}` : '';
        const resume = parseResumeMap(readScopedMirror('dockflow.music.resume'))[resumeKey];
        if (
          audioRef.current &&
          resume &&
          shouldResume(resume, track.episodeId ? 'episode' : 'track')
        ) {
          audioRef.current.currentTime = resume.positionSec;
        }
        if (track.autoplay === false) return;
        void audioRef.current
          ?.play()
          .catch(() => toast.add({ type: 'error', title: 'Playback failed' }));
      });
    },
    [
      ensureGraph,
      setLyricsFor,
      recoveryAttemptRef,
      graphRef.current?.ctx,
      setAbLoop,
      setNowPlaying,
      setDurationMs,
      setPositionMs,
      setBufferedRanges,
      audioRef.current?.play,
      audioRef.current,
    ],
  );

  const toggle = useCallback(() => {
    if (!audioRef.current) return;
    if (playing) audioRef.current.pause();
    else void audioRef.current.play();
  }, [playing, audioRef.current?.play, audioRef.current?.pause, audioRef.current]);

  const libraryById = useMemo(
    () => new Map((library.data ?? []).map((track) => [track.id, track])),
    [library.data],
  );

  const queueItemFor = useCallback(
    (track: {
      id: number;
      title: string;
      artist: string;
      artworkUrl: string | null;
      previewUrl: string | null;
      durationMs: number | null;
    }): MusicQueueItem => ({
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      artworkUrl: track.artworkUrl,
      url: track.previewUrl,
      durationMs: track.durationMs,
    }),
    [],
  );

  const playQueueItem = useCallback(
    (
      item: MusicQueueItem,
      opts?: { resumeSec?: number | undefined; autoplay?: boolean | undefined },
    ) => {
      const track = item.trackId != null ? libraryById.get(item.trackId) : undefined;
      const url = track?.residency === 'server' ? streamUrlFor(track.id) : item.url;
      if (!url) {
        toast.add({
          type: 'error',
          title:
            track?.residency === 'client'
              ? 'On this device — re-choose the file to play'
              : 'No playable source yet — match YouTube or import',
        });
        return false;
      }
      play({
        trackId: item.trackId,
        title: item.title,
        artist: item.artist,
        album: track?.album,
        artworkUrl: item.artworkUrl,
        url,
        resumeSec: opts?.resumeSec,
        autoplay: opts?.autoplay,
      });
      return true;
    },
    [libraryById, play, streamUrlFor],
  );

  /** Live radio: HLS plays direct, Icecast/Shoutcast via the same-origin
   *  proxy so CORS never silences the EQ graph. */
  const playStation = (station: PlayableStation) => {
    recordRadioPlay.mutate(
      { id: station.id, recordHistory: !privateMode },
      {
        onSuccess: () =>
          queryClient.invalidateQueries({ queryKey: trpc.music.radioStations.queryKey() }),
      },
    );
    play({
      stationId: station.id,
      live: true,
      title: station.name,
      artist: t('music.radioLive'),
      artworkUrl: station.favicon || null,
      url: station.hls ? station.streamUrl : endpointUrl(`/api/music/radio/${station.id}`),
    });
  };

  /** Free-source stream: direct https audio through the same graph. */
  const playRemote = (track: {
    title: string;
    artist: string;
    album: string;
    artworkUrl: string | null;
    url: string;
  }) => {
    play({
      title: track.title,
      artist: track.artist,
      album: track.album,
      artworkUrl: track.artworkUrl,
      url: track.url,
    });
  };

  /** Podcast episode: same-origin proxy (Range + CORS), resume position,
   *  progress saved back throttled from onTimeUpdate / pause / ended. */
  const playEpisode = (episode: PlayableEpisode) => {
    episodeProgressSavedAt.current = Date.now();
    updateEpisodeProgress.mutate({
      episodeId: episode.episodeId,
      positionSec: episode.resumeSec,
      recordHistory: !privateMode,
    });
    play({
      episodeId: episode.episodeId,
      resumeSec: episode.resumeSec,
      title: episode.title,
      artist: episode.podcastTitle,
      album: t('music.podcasts'),
      artworkUrl: episode.artworkUrl,
      url: endpointUrl(`/api/music/podcast-episode/${episode.episodeId}`),
    });
  };

  const saveEpisodeProgress = useCallback(
    (audio: HTMLAudioElement) => {
      if (!nowPlaying?.episodeId) return;
      episodeProgressSavedAt.current = Date.now();
      updateEpisodeProgress.mutate(
        {
          episodeId: nowPlaying.episodeId,
          positionSec: audio.currentTime,
          durationSec: Number.isFinite(audio.duration) ? audio.duration : undefined,
        },
        {
          onSuccess: () => {
            fireAndForget(
              'invalidate music podcast episodes queries',
              queryClient.invalidateQueries({
                queryKey: trpc.music.podcastEpisodes.queryKey(),
              }),
            );
            fireAndForget(
              'invalidate music podcast subscriptions queries',
              queryClient.invalidateQueries({
                queryKey: trpc.music.podcastSubscriptions.queryKey(),
              }),
            );
          },
        },
      );
    },
    [nowPlaying, queryClient, trpc, updateEpisodeProgress, episodeProgressSavedAt],
  );

  /** Replace the queue with a context (album/playlist/artist/radio/…)
   * and play from index; kind + label ride along (slice 43). Items are
   * tagged as context origin (slice 31) so queued items stay distinct. */
  const playContext = (
    items: MusicQueueItem[],
    index: number,
    contextLabel: string,
    contextKind: MusicQueueContextKind = 'other',
  ) => {
    const next = buildContextQueue(contextQueueItems(items), {
      kind: contextKind,
      label: contextLabel,
      startIndex: index,
      shuffle: queue.shuffle,
      repeat: queue.repeat,
    });
    setQueue(next);
    const item = next.items[next.currentIndex];
    if (item) playQueueItem(item);
  };

  const stepQueue = useCallback(
    (direction: 1 | -1, auto = false, automixTried = false) => {
      // music.automix: blend auto-advance harmonically — ask the
      // automix planner for the best next track from the analysed
      // library and insert it next; any failure falls back to the
      // plain queue advance below.
      const currentItem = queue.items[queue.currentIndex];
      if (
        auto &&
        direction === 1 &&
        !automixTried &&
        !queue.shuffle &&
        queue.repeat !== 'one' &&
        currentItem?.trackId != null &&
        resolveMusicSettings(getSettingsValues()).automix &&
        !autoplayBusyRef.current
      ) {
        autoplayBusyRef.current = true;
        const seedTrackId = currentItem.trackId;
        void trpcClient.music.automixPlan
          .query({ seedTrackId, length: 8, arc: 'flat', artistSpacing: 3, analysedOnly: false })
          .then((plan) => {
            const remaining = new Set(
              queue.items.slice(queue.currentIndex + 1).map((item) => item.trackId),
            );
            const planned = plan.tracks.find(
              (track) => track.id !== seedTrackId && !remaining.has(track.id),
            );
            const libraryTrack = planned ? libraryById.get(planned.id) : undefined;
            if (!planned || !libraryTrack) {
              stepQueueRef.current(direction, auto, true);
              return;
            }
            const item = queueItemFor(libraryTrack);
            const items = [
              ...queue.items.slice(0, queue.currentIndex + 1),
              item,
              ...queue.items.slice(queue.currentIndex + 1),
            ];
            setQueue({ ...queue, items, currentIndex: queue.currentIndex + 1 });
            playQueueItem(item);
          })
          .catch(() => stepQueueRef.current(direction, auto, true))
          .finally(() => {
            autoplayBusyRef.current = false;
          });
        return;
      }
      const index = direction === 1 ? nextQueueIndex(queue, { auto }) : previousQueueIndex(queue);
      if (index < 0) {
        const settings = resolveMusicSettings(getSettingsValues());
        if (
          direction === 1 &&
          autoplayPlan({
            enabled: settings.autoplaySimilar,
            repeat: queue.repeat,
            auto,
            queueLength: queue.items.length,
          }) &&
          !autoplayBusyRef.current
        ) {
          autoplayBusyRef.current = true;
          const seedTrackIds = queue.items
            .slice(-5)
            .map((item) => item.trackId)
            .filter((id): id is number => id != null);
          const excludeTrackIds = queue.items
            .map((item) => item.trackId)
            .filter((id): id is number => id != null);
          void trpcClient.music.autoplaySimilar
            .query({
              seedTrackIds,
              excludeTrackIds,
              limit: 20,
              hideExplicit: settings.explicitFilter,
            })
            .then((similar) => {
              if (similar.length === 0) {
                setPlaying(false);
                return;
              }
              const items = [
                ...queue.items,
                ...similar.map(({ track }) => ({
                  ...queueItemFor(track),
                  origin: 'autoplay' as const,
                })),
              ];
              const nextIndex = queue.items.length;
              setQueue({
                ...queue,
                items,
                currentIndex: nextIndex,
                contextLabel: t('music.autoplaySimilar'),
                contextKind: 'radio',
              });
              const item = items[nextIndex];
              if (item) playQueueItem(item);
            })
            .catch(() => setPlaying(false))
            .finally(() => {
              autoplayBusyRef.current = false;
            });
          return;
        }
        setPlaying(false);
        return;
      }
      if (index === queue.currentIndex && auto && audioRef.current) {
        audioRef.current.currentTime = 0;
        fireAndForget('play music', audioRef.current.play());
        return;
      }
      setQueue({ ...queue, currentIndex: index });
      const item = queue.items[index];
      if (item) playQueueItem(item);
    },
    [
      queue,
      playQueueItem,
      queueItemFor,
      trpcClient,
      t,
      libraryById,
      setPlaying,
      autoplayBusyRef.current,
      setQueue,
      audioRef.current?.play,
      audioRef.current,
      autoplayBusyRef,
    ],
  );
  const stepQueueRef = useRef(stepQueue);
  stepQueueRef.current = stepQueue;

  // music.gapless: preload the next queue track so album transitions
  // start without a network gap. Off = the browser fetches on advance.
  useEffect(() => {
    if (!musicSettings.gapless || !nowPlaying) return;
    const nextIndex = nextQueueIndex(queue, { auto: true });
    const nextItem = nextIndex >= 0 ? queue.items[nextIndex] : undefined;
    if (!nextItem || nextIndex === queue.currentIndex) return;
    const track = nextItem.trackId != null ? libraryById.get(nextItem.trackId) : undefined;
    const url = track?.residency === 'server' ? streamUrlFor(track.id) : nextItem.url;
    if (!url) return;
    const preload = new Audio();
    preload.preload = 'auto';
    preload.src = url;
    preload.load();
    return () => {
      preload.removeAttribute('src');
      preload.load();
    };
  }, [musicSettings.gapless, nowPlaying, queue, libraryById, streamUrlFor]);

  const enqueue = (item: MusicQueueItem, next: boolean) => {
    // Play-next joins the manual block FIFO (slice 31) unless the
    // queue-depth prefs ask for LIFO; add-to-queue appends. Either
    // way the context resumes after the manual block.
    const order = parseQueueDepthPrefs(readScopedMirror('dockflow.music.queueDepth')).playNextOrder;
    setQueue((current) =>
      next && order === 'fifo'
        ? enqueueQueueItem(current, item)
        : insertQueuedItems(current, [item], next ? 'next' : 'append', order),
    );
    toast.add({ type: 'success', title: next ? t('music.playNext') : t('music.addedToQueue') });
  };

  const runVoiceCommand = (command: MusicVoiceCommand) => {
    switch (command.kind) {
      case 'play':
        fireAndForget('play music', audioRef.current?.play());
        break;
      case 'pause':
        audioRef.current?.pause();
        break;
      case 'next':
        stepQueue(1);
        break;
      case 'previous':
        stepQueue(-1);
        break;
      case 'shuffle':
        setQueue({ ...queue, shuffle: !queue.shuffle });
        break;
      case 'repeat':
        setQueue({ ...queue, repeat: nextRepeatMode(queue.repeat) });
        break;
      case 'volume-up':
        setPrefs((current) => ({
          ...current,
          volume: Math.min(1, current.volume + 0.1),
          muted: false,
        }));
        break;
      case 'volume-down':
        setPrefs((current) => ({ ...current, volume: Math.max(0, current.volume - 0.1) }));
        break;
      case 'set-volume':
        setPrefs((current) => ({ ...current, volume: command.percent / 100, muted: false }));
        break;
      case 'seek':
        seekBy(command.seconds);
        break;
      case 'whats-playing':
        toast.add({
          type: 'info',
          title: nowPlaying
            ? t('music.a11yNowPlayingAnnounce', {
                title: nowPlaying.title,
                artist: nowPlaying.artist,
              })
            : t('music.devicesNothingPlaying'),
        });
        break;
      case 'play-query': {
        const query = foldDiacritics(command.query);
        const tracks = (library.data ?? []).filter((track) =>
          foldDiacritics(`${track.title} ${track.artist} ${track.album}`).includes(query),
        );
        if (tracks.length) playContext(tracks.map(queueItemFor), 0, command.query);
        else {
          setQuery(command.query);
          setSubmitted(command.query);
          setView('browse');
        }
        break;
      }
    }
  };

  return {
    seekBy,
    privateRef,
    recordRef,
    play,
    toggle,
    libraryById,
    queueItemFor,
    playQueueItem,
    playStation,
    playRemote,
    playEpisode,
    saveEpisodeProgress,
    playContext,
    stepQueue,
    stepQueueRef,
    enqueue,
    runVoiceCommand,
  };
}

export type MusicPanelPlayback = ReturnType<typeof useMusicPanelPlayback>;
