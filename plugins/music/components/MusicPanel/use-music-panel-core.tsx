import { getMusicHost } from '../music-host/get-music-host';

/** Music panel core state, queries and audio graph (split from ../MusicPanel.tsx). */

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { toast } from '@dockflow/lib/components/ui/toast';
import { effectiveStreamQuality } from '@dockflow/lib/effective-stream-quality';
import { fetchAllKeysetPages } from '@dockflow/lib/fetch-all-keyset-pages';
import { lyricsSourcePlan } from '@dockflow/lib/lyrics-source-plan';
import { parseLibraryRoots } from '@dockflow/lib/parse-library-roots';
import { endpointUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import { scanDue } from '@dockflow/lib/scan-due';
import { getSettingsValues } from '@dockflow/lib/settings';
import type {
  MusicFocusTarget,
  MusicPlaybackRequest,
} from '@dockflow/plugin-music/functions/music-shell';
import type { MusicStatsPeriod } from '@dockflow/plugin-music/functions/music-stats';
import { musicStreamUrl } from '@dockflow/plugin-music/functions/music-stream-url';
import { resolveMusicSettings } from '@dockflow/plugin-music/functions/resolve-music-settings';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchAllMusicPlaylistPages } from '../../functions/fetch-all-music-playlist-pages';
import {
  type MusicAccessibilityPrefs,
  parseAccessibilityPrefs,
} from '../../functions/music-accessibility';
import { normalizeExtendedMetadata } from '../../functions/music-metadata-depth/normalize-extended-metadata';
import { parsePlaybackPrefs } from '../../functions/music-parse-playback-prefs';
import {
  type AbLoop,
  EQ_FREQUENCIES,
  type PlaybackPrefs,
  type SleepTimer,
} from '../../functions/music-playback';
import { dspSpec, resolvePlaybackGain } from '../../functions/music-playback-engine';
import { emptyQueue, type MusicQueueItem, type MusicQueueState } from '../../functions/music-queue';
import { sleepTimerExpired } from '../../functions/sleep-timer-expired';
import type { MusicLibrarySection, MusicLibraryTrack } from '../music/music-library-views';
import type { Playable } from './shared';
export function useMusicPanelCore() {
  const { t } = useTranslation();
  const musicApi = getMusicHost().useMusicApi();
  const trpc = useMemo(() => ({ music: musicApi }), [musicApi]);
  const musicClient = getMusicHost().useMusicClient();
  const trpcClient = useMemo(() => ({ music: musicClient }), [musicClient]);
  const client = trpcClient;
  const queryClient = useQueryClient();
  const { data: session } = getMusicHost().useSession();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [link, setLink] = useState('');
  const [attested, setAttested] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<Playable | null>(null);
  const [playing, setPlaying] = useState(false);
  const [lyricsFor, setLyricsFor] = useState<{ artist: string; title: string } | null>(null);
  const [youtubeFor, setYoutubeFor] = useState<{ artist: string; title: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const graphRef = useRef<{
    ctx: AudioContext;
    gain: GainNode;
    analyser: AnalyserNode;
    filters: BiquadFilterNode[];
    bass: BiquadFilterNode;
    treble: BiquadFilterNode;
    panner: StereoPannerNode;
    compressor: DynamicsCompressorNode;
  } | null>(null);
  const [bufferedRanges, setBufferedRanges] = useState<Array<[number, number]>>([]);
  const recoveryAttemptRef = useRef(0);
  const resumeSavedAtRef = useRef(0);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [residency, setResidency] = useState<'client' | 'server'>('server');
  const [queue, setQueue] = useState<MusicQueueState>(emptyQueue);
  const [view, setView] = useState<
    | 'browse'
    | 'queue'
    | 'stats'
    | 'radio'
    | 'podcasts'
    | 'freeSources'
    | 'residency'
    | 'catalogue'
    | 'pages'
    | 'analysis'
    | 'automix'
    | 'creation'
    | 'playlistTools'
    | 'playlistPages'
    | 'mixes'
    | 'sources'
    | 'lyrics'
    | 'discover'
    | 'enrichment'
    | 'social'
    | 'devices'
    | 'automation'
    | 'accessibility'
    | 'performance'
    | 'privacy'
    | 'formats'
    | 'metadata'
    | 'health'
    | 'offline'
    | 'settings'
    | 'now'
    | MusicLibrarySection
    | number
  >('browse');
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [prefs, setPrefs] = useState<PlaybackPrefs>(() =>
    parsePlaybackPrefs(readScopedMirror('dockflow.music.playback')),
  );
  const [abLoop, setAbLoop] = useState<AbLoop>({ aSec: null, bSec: null });
  const [sleepTimer, setSleepTimer] = useState<SleepTimer>(null);
  const [buffering, setBuffering] = useState(false);
  const [newPlaylist, setNewPlaylist] = useState('');
  const [smartBuilder, setSmartBuilder] = useState<'new' | number | null>(null);
  const [metadataTracks, setMetadataTracks] = useState<MusicLibraryTrack[] | null>(null);
  const [focusedTarget, setFocusedTarget] = useState<MusicFocusTarget | null>(null);
  const [pendingPlayback, setPendingPlayback] = useState<MusicPlaybackRequest | null>(null);
  const [statsPeriod, setStatsPeriod] = useState<MusicStatsPeriod>('30d');
  const [historyQuery, setHistoryQuery] = useState('');
  const [privateMode, setPrivateMode] = useState(
    () => readScopedMirror('dockflow.music.private') === '1',
  );
  const [a11yPrefs, setA11yPrefs] = useState<MusicAccessibilityPrefs>(() =>
    parseAccessibilityPrefs(readScopedMirror('dockflow.music.accessibility')),
  );
  useEffect(() => {
    writeScopedMirror('dockflow.music.accessibility', JSON.stringify(a11yPrefs));
  }, [a11yPrefs]);
  const queueHydrated = useRef(false);
  const autoplayBusyRef = useRef(false);
  // Slice 20: canonical music.* shell settings, re-read when the view
  // changes so edits in Music → Settings apply without a reload.
  const musicSettings = useMemo(() => {
    void [view]; // trigger only: re-read on view change by design
    return resolveMusicSettings(getSettingsValues());
  }, [view]);
  const streamUrlFor = useCallback(
    (trackId: number) =>
      endpointUrl(
        musicStreamUrl(
          trackId,
          effectiveStreamQuality(
            musicSettings,
            (
              navigator as Navigator & {
                connection?: {
                  saveData?: boolean | undefined;
                  effectiveType?: string | undefined;
                  type?: string | undefined;
                };
              }
            ).connection,
          ),
        ),
      ),
    [musicSettings],
  );

  const catalogue = useQuery({
    ...trpc.music.catalogueSearch.queryOptions({
      query: submitted,
      limit: 25,
      sourcePriority: musicSettings.metadataSources as (
        | 'deezer'
        | 'discogs'
        | 'itunes'
        | 'musicbrainz'
      )[],
    }),
    enabled: submitted.length > 0 && Boolean(session),
  });
  const library = useQuery({
    queryKey: trpc.music.library.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.library.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
    enabled: Boolean(session),
  });
  const embeddedLyrics = (() => {
    const track =
      nowPlaying?.trackId != null
        ? library.data?.find((entry) => entry.id === nowPlaying.trackId)
        : undefined;
    const text = track ? normalizeExtendedMetadata(track.extendedMetadata).lyrics : '';
    return text.trim() ? text : null;
  })();
  const lyricsPlan = lyricsSourcePlan(musicSettings.lyricsSources, embeddedLyrics !== null);
  const lyricsQuery = useQuery({
    ...trpc.music.lyrics.queryOptions(lyricsFor ?? { artist: '', title: '' }),
    enabled: Boolean(lyricsFor) && lyricsPlan === 'lrclib',
  });
  const lyrics =
    lyricsPlan === 'embedded' && embeddedLyrics !== null
      ? {
          data: {
            plain: embeddedLyrics,
            synced: null as string | null,
            source: 'embedded',
            trackName: nowPlaying?.title ?? '',
            artistName: nowPlaying?.artist ?? '',
          },
          isFetching: false,
        }
      : lyricsQuery;
  const youtube = useQuery({
    ...trpc.music.youtubeMatch.queryOptions(youtubeFor ?? { artist: '', title: '' }),
    enabled: Boolean(youtubeFor),
  });
  const addToLibrary = useMutation(trpc.music.addToLibrary.mutationOptions());
  const registerClient = useMutation(trpc.music.registerClientTrack.mutationOptions());
  const upload = useMutation(trpc.music.uploadToLibrary.mutationOptions());
  const acquire = useMutation(trpc.music.acquireFromLink.mutationOptions());
  const remove = useMutation(trpc.music.removeFromLibrary.mutationOptions());
  const favourite = useMutation(trpc.music.toggleFavourite.mutationOptions());
  const updateMetadata = useMutation(trpc.music.updateTrackMetadata.mutationOptions());
  const undoMetadata = useMutation(trpc.music.undoMetadataEdit.mutationOptions());
  const [metadataUndo, setMetadataUndo] = useState<Array<Record<string, unknown>>>([]);
  const playlists = useQuery({
    queryKey: trpc.music.playlists.queryKey(),
    queryFn: () =>
      fetchAllMusicPlaylistPages((cursor) =>
        trpcClient.music.playlists.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
    enabled: Boolean(session),
  });
  const savedQueue = useQuery({ ...trpc.music.queue.queryOptions(), enabled: Boolean(session) });
  const createPlaylist = useMutation(trpc.music.createPlaylist.mutationOptions());
  const renamePlaylist = useMutation(trpc.music.renamePlaylist.mutationOptions());
  const deletePlaylist = useMutation(trpc.music.deletePlaylist.mutationOptions());
  const duplicatePlaylist = useMutation(trpc.music.duplicatePlaylist.mutationOptions());
  const setPlaylistTracks = useMutation(trpc.music.setPlaylistTracks.mutationOptions());
  const addToPlaylist = useMutation(trpc.music.addToPlaylist.mutationOptions());
  const persistQueue = useMutation(trpc.music.setQueue.mutationOptions());
  const recordPlay = useMutation(trpc.music.recordPlay.mutationOptions());
  const recordRadioPlay = useMutation(trpc.music.radioRecordPlay.mutationOptions());
  const updateEpisodeProgress = useMutation(trpc.music.podcastUpdateProgress.mutationOptions());
  const episodeProgressSavedAt = useRef(0);
  const exportLibrary = useMutation(trpc.music.exportLibrary.mutationOptions());
  const exportHistory = useMutation(trpc.music.exportHistory.mutationOptions());
  const deleteHistory = useMutation(trpc.music.deleteHistory.mutationOptions());
  const exportPlaylist = useMutation(trpc.music.exportPlaylist.mutationOptions());
  const createSmartPlaylist = useMutation(trpc.music.createSmartPlaylist.mutationOptions());
  const updateSmartRules = useMutation(trpc.music.updateSmartPlaylistRules.mutationOptions());
  const previewSmart = useMutation(trpc.music.previewSmartPlaylist.mutationOptions());
  const snapshotSmart = useMutation(trpc.music.snapshotSmartPlaylist.mutationOptions());
  const history = useQuery({
    queryKey: trpc.music.history.queryKey({ limit: 50 }),
    queryFn: async () => (await client.music.history.query({ limit: 50 })).items,
    enabled: Boolean(session),
  });
  const statistics = useQuery({
    ...trpc.music.statistics.queryOptions({ period: statsPeriod }),
    enabled: Boolean(session) && view === 'stats',
  });
  const waveform = useQuery({
    ...trpc.music.waveform.queryOptions({ trackId: nowPlaying?.trackId ?? 0, buckets: 240 }),
    enabled: Boolean(session) && view === 'now' && nowPlaying?.trackId != null,
  });
  const searchedHistory = useQuery({
    queryKey: trpc.music.history.queryKey({ limit: 200, query: historyQuery, period: statsPeriod }),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.history.query({
          limit: 200,
          query: historyQuery,
          period: statsPeriod,
          ...(cursor ? { cursor } : {}),
        }),
      ),
    enabled: Boolean(session) && view === 'stats',
  });

  const invalidatePlaylists = useCallback(
    () => queryClient.invalidateQueries({ queryKey: trpc.music.playlists.queryKey() }),
    [queryClient, trpc],
  );

  // Hydrate the persisted queue once; afterwards local state is truth and
  // every change is written back (debounced) so it survives reload.
  useEffect(() => {
    if (!savedQueue.data || queueHydrated.current) return;
    queueHydrated.current = true;
    setQueue({
      items: (savedQueue.data.items as MusicQueueItem[]) ?? [],
      currentIndex: savedQueue.data.currentIndex,
      contextLabel: savedQueue.data.contextLabel,
      shuffle: savedQueue.data.shuffle,
      repeat:
        savedQueue.data.repeat === 'all' || savedQueue.data.repeat === 'one'
          ? savedQueue.data.repeat
          : 'off',
    });
  }, [savedQueue.data]);

  const persistRef = useRef(persistQueue.mutate);
  persistRef.current = persistQueue.mutate;
  useEffect(() => {
    if (!queueHydrated.current) return;
    const timer = setTimeout(() => persistRef.current(queue), 800);
    return () => clearTimeout(timer);
  }, [queue]);

  // Slice 27: scheduled library-root scan — when due, scan enabled
  // roots sequentially once (chunked like the Performance view) and
  // stamp the last-scan time. Runs while the panel is open.
  const rootScanRan = useRef(false);
  useEffect(() => {
    if (!session || rootScanRan.current) return;
    const values = getSettingsValues();
    const settings = resolveMusicSettings(values);
    const roots = parseLibraryRoots(values['music.libraryRoots']).filter((root) => root.enabled);
    const lastScanRaw = readScopedMirror('dockflow.music.lastRootScanMs');
    const lastScanMs = lastScanRaw ? Number(lastScanRaw) : null;
    if (
      !scanDue({
        lastScanMs: Number.isFinite(lastScanMs) ? lastScanMs : null,
        intervalHours: settings.scanIntervalHours,
        nowMs: Date.now(),
        enabledRoots: roots.length,
      })
    ) {
      return;
    }
    rootScanRan.current = true;
    fireAndForget(
      'scan music library roots',
      (async () => {
        let imported = 0;
        for (const root of roots) {
          let offset = 0;
          try {
            for (;;) {
              const result = await trpcClient.music.scanHostFolder.mutate({
                path: root.path,
                offset,
                limit: 100,
              });
              imported += result.imported;
              if (result.done || result.nextOffset === null) break;
              offset = result.nextOffset;
            }
          } catch {
            // A missing/unreadable root must not block the others.
          }
        }
        writeScopedMirror('dockflow.music.lastRootScanMs', String(Date.now()));
        if (imported > 0) {
          toast.add({ type: 'success', title: t('music.settingsScanDone', { count: imported }) });
          fireAndForget(
            'invalidate music library queries',
            queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
          );
        }
      })(),
    );
  }, [session, trpcClient, queryClient, trpc, t]);

  const invalidateLibrary = useCallback(
    () => queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
    [queryClient, trpc],
  );

  const getAnalyser = useCallback(() => graphRef.current?.analyser ?? null, []);

  /** WebAudio graph: media -> 10-band EQ -> gain -> analyser -> destination. */
  const ensureGraph = useCallback(() => {
    // A closed graph (unmount cleanup won the race) must not block a
    // fresh one: holding it would resume() a closed context and route
    // audio into a dead graph.
    if (graphRef.current?.ctx.state === 'closed') graphRef.current = null;
    if (graphRef.current || !audioRef.current) return;
    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaElementSource(audioRef.current);
      const gain = ctx.createGain();
      const filters = EQ_FREQUENCIES.map((frequency, index) => {
        const filter = ctx.createBiquadFilter();
        filter.type =
          index === 0 ? 'lowshelf' : index === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = frequency;
        filter.Q.value = 1;
        return filter;
      });
      let node: AudioNode = source;
      for (const filter of filters) {
        node.connect(filter);
        node = filter;
      }
      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 200;
      const treble = ctx.createBiquadFilter();
      treble.type = 'highshelf';
      treble.frequency.value = 4000;
      const panner = ctx.createStereoPanner();
      const compressor = ctx.createDynamicsCompressor();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.78;
      node
        .connect(bass)
        .connect(treble)
        .connect(panner)
        .connect(compressor)
        .connect(gain)
        .connect(analyser)
        .connect(ctx.destination);
      graphRef.current = { ctx, gain, analyser, filters, bass, treble, panner, compressor };
    } catch {
      /* element plays directly */
    }
  }, []);

  useEffect(() => {
    writeScopedMirror('dockflow.music.playback', JSON.stringify(prefs));
    const audio = audioRef.current;
    if (audio && nowPlaying) {
      audio.volume = prefs.volume;
      audio.muted = prefs.muted;
      audio.playbackRate = prefs.speed;
      audio.preservesPitch = true;
    }
    graphRef.current?.filters.forEach((filter, index) => {
      filter.gain.value = prefs.eqGains[index] ?? 0;
    });
    const graph = graphRef.current;
    if (graph) {
      const spec = dspSpec(prefs);
      graph.bass.gain.value = spec.bass.gainDb;
      graph.treble.gain.value = spec.treble.gainDb;
      graph.panner.pan.value = spec.pan;
      // StereoPannerNode only allows channelCountMode 'explicit' (and a
      // fixed stereo count); setting 'max' throws and crashes the panel.
      // Mono downmix happens on the gain node instead.
      graph.gain.channelCountMode = 'explicit';
      graph.gain.channelCount = spec.mono ? 1 : 2;
      graph.compressor.threshold.value = spec.compressor.thresholdDb;
      graph.compressor.ratio.value = spec.compressor.ratio;
      graph.compressor.attack.value = spec.compressor.attackSec;
      graph.compressor.release.value = spec.compressor.releaseSec;
      graph.compressor.knee.value = spec.compressor.kneeDb;
      const libraryTrack =
        nowPlaying?.trackId != null
          ? library.data?.find((track) => track.id === nowPlaying.trackId)
          : undefined;
      const extended = normalizeExtendedMetadata(libraryTrack?.extendedMetadata);
      graph.gain.gain.value = resolvePlaybackGain(
        musicSettings.normalise ? prefs : { ...prefs, replayGainMode: 'off' as const },
        {
          replayGainTrackGainDb: extended.replayGainTrackGainDb,
          replayGainTrackPeak: extended.replayGainTrackPeak,
          replayGainAlbumGainDb: extended.replayGainAlbumGainDb,
          replayGainAlbumPeak: extended.replayGainAlbumPeak,
          loudnessLufs: libraryTrack?.loudnessLufs ?? null,
        },
      ).gainLinear;
    }
  }, [prefs, nowPlaying, library.data, musicSettings.normalise]);

  useEffect(() => {
    if (sleepTimer?.kind !== 'minutes') return;
    const timer = setInterval(() => {
      if (sleepTimerExpired(sleepTimer, Date.now())) {
        audioRef.current?.pause();
        setSleepTimer(null);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [sleepTimer]);

  return {
    t,
    trpc,
    trpcClient,
    queryClient,
    session,
    query,
    setQuery,
    submitted,
    setSubmitted,
    link,
    setLink,
    attested,
    setAttested,
    nowPlaying,
    setNowPlaying,
    playing,
    setPlaying,
    lyricsFor,
    setLyricsFor,
    youtubeFor,
    setYoutubeFor,
    audioRef,
    graphRef,
    bufferedRanges,
    setBufferedRanges,
    recoveryAttemptRef,
    resumeSavedAtRef,
    fileRef,
    residency,
    setResidency,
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
    newPlaylist,
    setNewPlaylist,
    smartBuilder,
    setSmartBuilder,
    metadataTracks,
    setMetadataTracks,
    focusedTarget,
    setFocusedTarget,
    pendingPlayback,
    setPendingPlayback,
    statsPeriod,
    setStatsPeriod,
    historyQuery,
    setHistoryQuery,
    privateMode,
    setPrivateMode,
    a11yPrefs,
    setA11yPrefs,
    queueHydrated,
    autoplayBusyRef,
    musicSettings,
    streamUrlFor,
    catalogue,
    library,
    embeddedLyrics,
    lyricsPlan,
    lyricsQuery,
    lyrics,
    youtube,
    addToLibrary,
    registerClient,
    upload,
    acquire,
    remove,
    favourite,
    updateMetadata,
    undoMetadata,
    metadataUndo,
    setMetadataUndo,
    playlists,
    savedQueue,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    duplicatePlaylist,
    setPlaylistTracks,
    addToPlaylist,
    persistQueue,
    recordPlay,
    recordRadioPlay,
    updateEpisodeProgress,
    episodeProgressSavedAt,
    exportLibrary,
    exportHistory,
    deleteHistory,
    exportPlaylist,
    createSmartPlaylist,
    updateSmartRules,
    previewSmart,
    snapshotSmart,
    history,
    statistics,
    waveform,
    searchedHistory,
    invalidatePlaylists,
    persistRef,
    rootScanRan,
    invalidateLibrary,
    getAnalyser,
    ensureGraph,
  };
}

export type MusicPanelCore = ReturnType<typeof useMusicPanelCore>;
