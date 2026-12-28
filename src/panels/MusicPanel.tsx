import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Disc3,
  Download,
  Heart,
  Link2,
  ListMusic,
  ListPlus,
  MonitorPlay,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Send,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MusicAccessibilityView } from '@/components/music/music-accessibility-view';
import { MusicAnalysisView } from '@/components/music/music-analysis-view';
import { MusicAutomationView } from '@/components/music/music-automation-view';
import { MusicAutomixView } from '@/components/music/music-automix-view';
import { MusicCreationView } from '@/components/music/music-creation-view';
import { MusicDevicesView } from '@/components/music/music-devices-view';
import { MusicDiscoveryView } from '@/components/music/music-discovery-view';
import { MusicEnrichmentView } from '@/components/music/music-enrichment-view';
import { MusicFormatsView } from '@/components/music/music-formats-view';
import { MusicHealthView } from '@/components/music/music-health-view';
import {
  type MusicLibrarySection,
  type MusicLibraryTrack,
  MusicLibraryView,
} from '@/components/music/music-library-views';
import { MusicMetadataEditor } from '@/components/music/music-metadata-editor';
import { MusicMetadataView } from '@/components/music/music-metadata-view';
import { MusicOfflineView } from '@/components/music/music-offline-view';
import { MusicPrivacyView } from '@/components/music/music-privacy-view';
import { omitUndefined } from '@/lib/omit-undefined';

// Slice 25: heavy/rare views stay out of the initial panel chunk.
const MusicNowPlayingView = lazy(() =>
  import('@/components/music/music-now-playing').then((module) => ({
    default: module.MusicNowPlayingView,
  })),
);
const MusicPerformanceView = lazy(() =>
  import('@/components/music/music-performance-view').then((module) => ({
    default: module.MusicPerformanceView,
  })),
);

import { MusicCatalogueView } from '@/components/music/music-catalogue-view';
import { MusicLyricsView } from '@/components/music/music-lyrics-view';
import { MusicMixesView } from '@/components/music/music-mixes-view';
import { MusicPagesView } from '@/components/music/music-pages-view';
import { MusicPlaybackControls } from '@/components/music/music-playback-controls';
import { MusicPlaylistIoView } from '@/components/music/music-playlist-io-view';
import { MusicPlaylistPagesView } from '@/components/music/music-playlist-pages-view';
import { MusicPodcastView, type PlayableEpisode } from '@/components/music/music-podcast-view';
import { MusicPlaylistView, MusicQueueView } from '@/components/music/music-queue-playlist-views';
import { MusicRadioView, type PlayableStation } from '@/components/music/music-radio-view';
import { MusicRemoteSourcesView } from '@/components/music/music-remote-sources-view';
import { MusicResidencyView } from '@/components/music/music-residency-view';
import { MusicSettingsView } from '@/components/music/music-settings-view';
import {
  MusicSmartPlaylistBuilder,
  MusicSmartPlaylistTemplates,
} from '@/components/music/music-smart-playlist';
import { MusicSocialView } from '@/components/music/music-social-view';
import { MusicSourcesView } from '@/components/music/music-sources-view';
import { MusicStatsView } from '@/components/music/music-stats-view';
import { useMusicDevices } from '@/components/music/use-music-devices';
import { PanelSidebar } from '@/components/PanelSidebar';
import { SignInRequired } from '@/components/PanelStates';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { makeContextItem, sendItemsToComposer } from '@/lib/context-bus';
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import { useKeyCommand } from '@/lib/keybindings';
import {
  foldDiacritics,
  type MusicAccessibilityPrefs,
  type MusicVoiceCommand,
  parseAccessibilityPrefs,
} from '@/lib/music-accessibility';
import { activeLyricIndex, parseSyncedLyrics } from '@/lib/music-library';
import { normalizeExtendedMetadata } from '@/lib/music-metadata-depth/normalize-extended-metadata';
import {
  type AbLoop,
  abLoopJump,
  advanceAbLoop,
  EQ_FREQUENCIES,
  type PlaybackPrefs,
  parsePlaybackPrefs,
  type SleepTimer,
  seekTarget,
  sleepTimerExpired,
} from '@/lib/music-playback';
import {
  dspSpec,
  introSkipDue,
  parseResumeMap,
  playbackRecoveryPlan,
  recordResume,
  resolvePlaybackGain,
  shouldResume,
  sleepStopOnTrackEnd,
} from '@/lib/music-playback-engine';
import {
  contextQueueItems,
  emptyQueue,
  enqueueQueueItem,
  type MusicQueueContextKind,
  type MusicQueueItem,
  type MusicQueueState,
  nextQueueIndex,
  previousQueueIndex,
} from '@/lib/music-queue';
import {
  buildContextQueue,
  insertQueuedItems,
  parseQueueDepthPrefs,
} from '@/lib/music-queue-depth';
import {
  crossfadeInFactor,
  crossfadeOutFactor,
  effectiveStreamQuality,
  filterExplicit,
  lyricsSourcePlan,
  type MusicSidebarSection,
  musicStreamUrl,
  pickAutoTagCandidate,
  resolveMusicSettings,
} from '@/lib/music-settings';
import { autoplayPlan, parseLibraryRoots, scanDue } from '@/lib/music-settings-depth';
import {
  buildMusicOmnibarSuggestions,
  MUSIC_COMMANDS,
  type MusicFocusTarget,
  type MusicPlaybackRequest,
  type MusicShellCommand,
  type MusicTargetKind,
  musicContextBody,
  musicContextType,
  musicTargetActionIds,
  musicTargetFromPayload,
  musicTargetKey,
  musicTargetPayload,
  nextRepeatMode,
  parseMusicOmnibarCommand,
  publishMusicNowPlaying,
  registerMusicPlaybackHandler,
  registerMusicShellHandler,
} from '@/lib/music-shell';
import { parseSmartPlaylistRules } from '@/lib/music-smart-playlist';
import type { MusicStatsPeriod } from '@/lib/music-stats';
import { useOmnibarContribution } from '@/lib/omnibar';
import { endpointUrl } from '@/lib/remote-servers/active-endpoint';
import { getSettingsValues } from '@/lib/settings';
import { type ToolbarAction, useToolbarContributions } from '@/lib/toolbar';
import { useToolbarFocus } from '@/lib/toolbar-focus';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

interface Playable {
  autoplay?: boolean | undefined;
  trackId?: number | null | undefined;
  stationId?: number | undefined;
  episodeId?: number | undefined;
  resumeSec?: number | undefined;
  live?: boolean | undefined;
  title: string;
  artist: string;
  album?: string | undefined;
  artworkUrl?: string | null | undefined;
  url: string;
}

function formatDuration(ms: number | null | undefined): string {
  if (!ms) return '';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function MusicCommandBinding({
  def,
  handlerRef,
}: {
  def: (typeof MUSIC_COMMANDS)[number];
  handlerRef: { current: (command: MusicShellCommand) => void };
}) {
  const { t } = useTranslation();
  useKeyCommand({
    id: def.id,
    label: t(def.labelKey),
    category: t('music.title'),
    defaultBinding: def.defaultBinding,
    handler: () => handlerRef.current(def.command),
  });
  return null;
}

export function MusicPanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const trpcClient = useTRPCClient();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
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
    parsePlaybackPrefs(localStorage.getItem('dockflow.music.playback')),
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
    () => localStorage.getItem('dockflow.music.private') === '1',
  );
  const [a11yPrefs, setA11yPrefs] = useState<MusicAccessibilityPrefs>(() =>
    parseAccessibilityPrefs(localStorage.getItem('dockflow.music.accessibility')),
  );
  useEffect(() => {
    localStorage.setItem('dockflow.music.accessibility', JSON.stringify(a11yPrefs));
  }, [a11yPrefs]);
  const queueHydrated = useRef(false);
  const autoplayBusyRef = useRef(false);
  // Slice 20: canonical music.* shell settings, re-read when the view
  // changes so edits in Music → Settings apply without a reload.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-read on view change by design
  const musicSettings = useMemo(() => resolveMusicSettings(getSettingsValues()), [view]);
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
      sourcePriority: musicSettings.metadataSources,
    }),
    enabled: submitted.length > 0 && Boolean(session),
  });
  const library = useQuery({
    ...trpc.music.library.queryOptions(),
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
    ...trpc.music.playlists.queryOptions(),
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
    ...trpc.music.history.queryOptions({ limit: 50 }),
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
    ...trpc.music.history.queryOptions({ limit: 200, query: historyQuery, period: statsPeriod }),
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
    const lastScanRaw = localStorage.getItem('dockflow.music.lastRootScanMs');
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
    void (async () => {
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
      localStorage.setItem('dockflow.music.lastRootScanMs', String(Date.now()));
      if (imported > 0) {
        toast.add({ type: 'success', title: t('music.settingsScanDone', { count: imported }) });
        void queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() });
      }
    })();
  }, [session, trpcClient, queryClient, trpc, t]);

  const invalidateLibrary = useCallback(
    () => queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
    [queryClient, trpc],
  );

  const getAnalyser = useCallback(() => graphRef.current?.analyser ?? null, []);

  /** WebAudio graph: media -> 10-band EQ -> gain -> analyser -> destination. */
  const ensureGraph = useCallback(() => {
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
    localStorage.setItem('dockflow.music.playback', JSON.stringify(prefs));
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
      graph.panner.channelCount = spec.mono ? 1 : 2;
      graph.panner.channelCountMode = spec.mono ? 'explicit' : 'max';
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

  const seekBy = useCallback((deltaSec: number) => {
    const audio = audioRef.current;
    if (audio) audio.currentTime = seekTarget(audio.currentTime, deltaSec, audio.duration);
  }, []);

  useEffect(() => {
    localStorage.setItem('dockflow.music.private', privateMode ? '1' : '0');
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
        void graphRef.current?.ctx.resume();
        const resumeKey = track.trackId != null ? `track:${track.trackId}` : '';
        const resume = parseResumeMap(localStorage.getItem('dockflow.music.resume'))[resumeKey];
        if (audioRef.current && shouldResume(resume, track.episodeId ? 'episode' : 'track')) {
          audioRef.current.currentTime = resume.positionSec;
        }
        if (track.autoplay === false) return;
        void audioRef.current
          ?.play()
          .catch(() => toast.add({ type: 'error', title: 'Playback failed' }));
      });
    },
    [ensureGraph],
  );

  const toggle = useCallback(() => {
    if (!audioRef.current) return;
    if (playing) audioRef.current.pause();
    else void audioRef.current.play();
  }, [playing]);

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
            void queryClient.invalidateQueries({
              queryKey: trpc.music.podcastEpisodes.queryKey(),
            });
            void queryClient.invalidateQueries({
              queryKey: trpc.music.podcastSubscriptions.queryKey(),
            });
          },
        },
      );
    },
    [nowPlaying, queryClient, trpc, updateEpisodeProgress],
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
        void audioRef.current.play();
        return;
      }
      setQueue({ ...queue, currentIndex: index });
      const item = queue.items[index];
      if (item) playQueueItem(item);
    },
    [queue, playQueueItem, queueItemFor, trpcClient, t, libraryById],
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
    const order = parseQueueDepthPrefs(
      localStorage.getItem('dockflow.music.queueDepth'),
    ).playNextOrder;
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
        void audioRef.current?.play();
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

  const transferPlayback = useMutation(trpc.music.transferPlayback.mutationOptions());
  const musicDevices = useMusicDevices({
    enabled: Boolean(session),
    getState: () => ({
      trackId: nowPlaying?.trackId ?? null,
      title: nowPlaying?.title ?? '',
      artist: nowPlaying?.artist ?? '',
      album: nowPlaying?.album ?? '',
      artworkUrl: nowPlaying?.artworkUrl ?? null,
      playing,
      positionSec: (audioRef.current?.currentTime ?? positionMs / 1000) || 0,
      durationSec: durationMs / 1000,
      volume: prefs.volume,
      muted: prefs.muted,
      queueLength: queue.items.length,
      queueIndex: queue.currentIndex,
      contextLabel: queue.contextLabel,
      outputLabel: '',
      outputLatencyMs: (graphRef.current?.ctx.outputLatency ?? 0) * 1000,
    }),
    handlers: {
      play: () => void audioRef.current?.play(),
      pause: () => audioRef.current?.pause(),
      toggle,
      next: () => stepQueue(1),
      previous: () => stepQueue(-1),
      seek: (sec) => {
        if (audioRef.current) audioRef.current.currentTime = sec;
      },
      volume: (volume) => setPrefs((current) => ({ ...current, volume, muted: false })),
      transfer: (command) => {
        const payload = command.transfer;
        if (!payload) return;
        const items = payload.items as MusicQueueItem[];
        setQueue({
          items,
          currentIndex: payload.currentIndex,
          contextLabel: payload.contextLabel,
          shuffle: payload.shuffle,
          repeat: payload.repeat,
        });
        setPrefs((current) => ({ ...current, volume: payload.volume, muted: false }));
        const item = items[payload.currentIndex];
        if (item) {
          playQueueItem(item, { resumeSec: payload.positionSec, autoplay: payload.playing });
          toast.add({ type: 'success', title: t('music.devicesTransferredHere') });
        }
      },
      headphonesRemoved: () => {
        if (playing) {
          audioRef.current?.pause();
          toast.add({ type: 'info', title: t('music.devicesHeadphonesRemoved') });
        }
      },
    },
  });

  const transferTo = (sourceDeviceId: string, targetDeviceId: string) => {
    if (queue.items.length === 0) {
      toast.add({ type: 'error', title: t('music.devicesNothingToTransfer') });
      return;
    }
    transferPlayback.mutate(
      {
        fromDeviceId: musicDevices.deviceId,
        sourceDeviceId,
        targetDeviceId,
        queue: {
          items: queue.items.map((item) => ({
            trackId: item.trackId ?? null,
            title: item.title,
            artist: item.artist,
            artworkUrl: item.artworkUrl ?? null,
            url: item.url ?? null,
            durationMs: item.durationMs ?? null,
          })),
          currentIndex: Math.max(0, queue.currentIndex),
          contextLabel: queue.contextLabel,
          shuffle: queue.shuffle,
          repeat: queue.repeat,
        },
      },
      {
        onSuccess: () => toast.add({ type: 'success', title: t('music.devicesTransferred') }),
        onError: (error) => toast.add({ type: 'error', title: error.message }),
      },
    );
  };

  // Slice 21 shell integration: publish now-playing for the
  // music-status element, register transport handler + rebindable
  // commands (palette-visible), omnibar library search.
  const runShellCommand = useCallback(
    (command: MusicShellCommand) => {
      if (command === 'toggle') toggle();
      else if (command === 'next') stepQueue(1);
      else if (command === 'previous') stepQueue(-1);
      else if (command === 'shuffle') setQueue((q) => ({ ...q, shuffle: !q.shuffle }));
      else if (command === 'repeat') setQueue((q) => ({ ...q, repeat: nextRepeatMode(q.repeat) }));
      else if (command === 'queue') setView('queue');
      else if (command === 'now') setView('now');
      else if (command === 'lyrics') {
        if (nowPlaying) setLyricsFor({ artist: nowPlaying.artist, title: nowPlaying.title });
        setView('now');
      } else if (command === 'favourite') {
        if (nowPlaying?.trackId != null) {
          const current = libraryById.get(nowPlaying.trackId);
          favourite.mutate(
            { id: nowPlaying.trackId, favourite: !current?.favourite },
            { onSuccess: () => void invalidateLibrary() },
          );
        }
      } else if (command === 'volume-up') {
        setPrefs((current) => ({
          ...current,
          volume: Math.min(1, current.volume + 0.1),
          muted: false,
        }));
      } else if (command === 'volume-down') {
        setPrefs((current) => ({ ...current, volume: Math.max(0, current.volume - 0.1) }));
      } else if (command === 'mute') {
        setPrefs((current) => ({ ...current, muted: !current.muted }));
      } else if (command === 'seek-forward') seekBy(10);
      else if (command === 'seek-back') seekBy(-10);
    },
    [toggle, stepQueue, nowPlaying, libraryById, favourite, invalidateLibrary, seekBy],
  );
  const shellHandlerRef = useRef(runShellCommand);
  shellHandlerRef.current = runShellCommand;
  useEffect(() => registerMusicShellHandler((command) => shellHandlerRef.current(command)), []);
  useEffect(() => {
    publishMusicNowPlaying(
      nowPlaying
        ? {
            title: nowPlaying.title,
            artist: nowPlaying.artist,
            album: nowPlaying.album ?? '',
            playing,
            shuffle: queue.shuffle,
            repeat: queue.repeat,
            queueLength: queue.items.length,
            queueIndex: queue.currentIndex,
            contextLabel: queue.contextLabel,
          }
        : null,
    );
  }, [nowPlaying, playing, queue]);
  useEffect(() => () => publishMusicNowPlaying(null), []);
  const musicCommandBindings = MUSIC_COMMANDS.map((def) => (
    <MusicCommandBinding key={def.id} def={def} handlerRef={shellHandlerRef} />
  ));
  useOmnibarContribution(
    'music',
    session
      ? {
          placeholder: t('music.shellOmnibarPlaceholder'),
          modeLabel: t('music.title'),
          icon: Music2,
          suggestions: (value) =>
            buildMusicOmnibarSuggestions(library.data ?? [], value).map((suggestion) => ({
              id: suggestion.id,
              label: suggestion.label,
              description: suggestion.description,
              icon: Music2,
              onSelect: () => {
                if (suggestion.command) runShellCommand(suggestion.command);
                else if (suggestion.trackId != null) {
                  const track = libraryById.get(suggestion.trackId);
                  if (track) playContext([queueItemFor(track)], 0, t('music.library'), 'library');
                }
              },
            })),
          onSubmit: (value) => {
            const command = parseMusicOmnibarCommand(value);
            if (command) runShellCommand(command);
            else {
              setQuery(value);
              setSubmitted(value.trim());
              setView('browse');
            }
          },
        }
      : null,
  );

  useToolbarContributions('music', {
    actions: [
      {
        id: 'music.toggle',
        label: playing ? 'Pause' : 'Play',
        icon: playing ? Pause : Play,
        disabled: !nowPlaying,
        onSelect: toggle,
      },
      {
        id: 'music.previous',
        label: t('music.previous'),
        icon: SkipBack,
        disabled: !queue.items.length,
        onSelect: () => stepQueue(-1),
      },
      {
        id: 'music.next',
        label: t('music.next'),
        icon: SkipForward,
        disabled: !queue.items.length,
        onSelect: () => stepQueue(1),
      },
      {
        id: 'music.queue',
        label: t('music.queue'),
        icon: ListMusic,
        onSelect: () => setView('queue'),
      },
      {
        id: 'music.shuffle',
        label: t('music.shuffle'),
        icon: Shuffle,
        disabled: !queue.items.length,
        onSelect: () => runShellCommand('shuffle'),
      },
      {
        id: 'music.repeat',
        label: t('music.repeat'),
        icon: queue.repeat === 'one' ? Repeat1 : Repeat,
        disabled: !queue.items.length,
        onSelect: () => runShellCommand('repeat'),
      },
      {
        id: 'music.lyrics',
        label: t('music.shellLyrics'),
        icon: Music2,
        disabled: !nowPlaying,
        onSelect: () => runShellCommand('lyrics'),
      },
      {
        id: 'music.send-to-chat',
        label: t('music.shellSendToChat'),
        icon: Send,
        disabled: !nowPlaying,
        onSelect: () => {
          if (!nowPlaying) return;
          const context = musicContextBody({
            title: nowPlaying.title,
            artist: nowPlaying.artist,
            album: nowPlaying.album,
            queue: queue.items,
            contextLabel: queue.contextLabel,
          });
          sendItemsToComposer([
            makeContextItem({
              kind: 'text',
              label: context.label,
              source: { panelId: 'music', targetType: 'music-track' },
              body: context.body,
            }),
          ]);
        },
      },
    ],
    status: nowPlaying
      ? [{ id: 'music.now', label: `${nowPlaying.artist} — ${nowPlaying.title}`, icon: Music2 }]
      : [],
  });

  // Slice 22: focused-target toolbar actions + per-target context
  // menus (track/album/artist/playlist), cross-panel playback
  // requests (Explorer open-with, sidebar Music section).
  const targetTracks = (target: MusicFocusTarget) =>
    target.trackIds
      .map((id) => libraryById.get(id))
      .filter((track): track is NonNullable<typeof track> => Boolean(track));
  const targetActions = (target: MusicFocusTarget): ToolbarAction[] => {
    const tracks = targetTracks(target);
    const first = tracks[0];
    const handlers: Record<string, Partial<ToolbarAction>> = {
      'music.target.play': {
        label: target.kind === 'track' ? t('music.shellPlay') : t('music.playAll'),
        icon: Play,
        group: 'primary',
        priority: 110,
        onSelect: () =>
          playContext(
            tracks.map(queueItemFor),
            0,
            target.label,
            target.kind === 'track' ? 'other' : target.kind,
          ),
      },
      'music.target.play-next': {
        label: t('music.playNext'),
        icon: SkipForward,
        group: 'primary',
        priority: 105,
        onSelect: () => {
          for (const track of [...tracks].reverse()) enqueue(queueItemFor(track), true);
        },
      },
      'music.target.add-to-queue': {
        label: t('music.addToQueue'),
        icon: ListPlus,
        group: 'primary',
        priority: 100,
        onSelect: () => {
          for (const track of tracks) enqueue(queueItemFor(track), false);
        },
      },
      'music.target.favourite': {
        label: t('music.favourite'),
        icon: Heart,
        group: t('music.title'),
        onSelect: () => {
          if (first)
            favourite.mutate(
              { id: first.id, favourite: !first.favourite },
              { onSuccess: () => void invalidateLibrary() },
            );
        },
      },
      'music.target.edit-metadata': {
        label: t('music.editMetadata'),
        icon: Pencil,
        group: t('music.title'),
        onSelect: () => first && setMetadataTracks([first]),
      },
      'music.target.send-to-chat': {
        label: t('music.shellSendToChat'),
        icon: Send,
        group: t('music.title'),
        separatorBefore: true,
        onSelect: () => {
          if (!first) return;
          const context = musicContextBody({
            title: first.title,
            artist: first.artist,
            album: first.album ?? undefined,
            queue: tracks,
            contextLabel: target.label,
          });
          sendItemsToComposer([
            makeContextItem({
              kind: 'text',
              label: context.label,
              source: { panelId: 'music', targetType: musicContextType(target.kind) },
              body: context.body,
            }),
          ]);
        },
      },
      'music.target.remove': {
        label: t('music.remove'),
        icon: Trash2,
        group: t('music.title'),
        destructive: true,
        separatorBefore: true,
        onSelect: () => {
          if (first) remove.mutate({ id: first.id }, { onSuccess: () => void invalidateLibrary() });
        },
      },
    };
    return musicTargetActionIds(target)
      .filter((id) => handlers[id])
      .map((id) => ({ id, label: id, ...handlers[id] }));
  };
  useToolbarFocus(
    focusedTarget && targetTracks(focusedTarget).length > 0
      ? {
          panelId: 'music',
          key: musicTargetKey(focusedTarget),
          type: musicContextType(focusedTarget.kind),
          label: focusedTarget.label,
          actions: targetActions(focusedTarget),
        }
      : null,
  );
  useContextActions(['music-track', 'music-album', 'music-artist', 'music-playlist'], (target) => {
    const kind = target.type.replace('music-', '') as MusicTargetKind;
    const parsed = musicTargetFromPayload(kind, target.payload);
    if (!parsed || targetTracks(parsed).length === 0) return null;
    return targetActions(parsed);
  });
  useEffect(
    () =>
      registerMusicPlaybackHandler((request) => {
        setPendingPlayback(request);
        void invalidateLibrary();
      }),
    [invalidateLibrary],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: playContext/queueItemFor read current queue/library; re-running on their identity would replay
  useEffect(() => {
    if (!pendingPlayback) return;
    const tracks = pendingPlayback.trackIds
      .map((id) => libraryById.get(id))
      .filter((track): track is NonNullable<typeof track> => Boolean(track));
    if (tracks.length === 0) return;
    setPendingPlayback(null);
    playContext(tracks.map(queueItemFor), 0, pendingPlayback.label);
  }, [pendingPlayback, libraryById]);

  useEffect(
    () => () => {
      void graphRef.current?.ctx.close().catch(() => {});
    },
    [],
  );

  // Lock-screen / OS media controls (Media Session API).
  useEffect(() => {
    if (!nowPlaying || !('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: nowPlaying.title,
      artist: nowPlaying.artist,
      album: nowPlaying.album ?? '',
      artwork: nowPlaying.artworkUrl ? [{ src: nowPlaying.artworkUrl }] : [],
    });
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    navigator.mediaSession.setActionHandler('play', () => void audioRef.current?.play());
    navigator.mediaSession.setActionHandler('pause', () => audioRef.current?.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => stepQueue(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => stepQueue(1));
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (audioRef.current && details.seekTime != null) {
        audioRef.current.currentTime = details.seekTime;
      }
    });
  }, [nowPlaying, playing, stepQueue]);

  if (!session) return <SignInRequired description={t('music.title')} />;

  const importFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of [...files]) {
      const title = file.name.replace(/\.[^.]+$/, '');
      if (residency === 'client') {
        await registerClient.mutateAsync({
          title,
          artist: '',
          album: '',
          relPath: file.name,
          sizeBytes: file.size,
        });
        play({ title, artist: 'This device', url: URL.createObjectURL(file) });
      } else {
        const buffer = await file.arrayBuffer();
        let binary = '';
        const bytes = new Uint8Array(buffer);
        for (let i = 0; i < bytes.length; i += 32768) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
        }
        const imported = await upload.mutateAsync({
          filename: file.name,
          base64: btoa(binary),
        });
        // music.autoTag: fetch + apply metadata for a confident
        // MusicBrainz match right after import; failures never block it.
        if (resolveMusicSettings(getSettingsValues()).autoTag) {
          try {
            const { candidates } = await trpcClient.music.autoTagCandidates.query({
              id: imported.trackId,
            });
            const best = pickAutoTagCandidate(candidates);
            if (best) {
              await trpcClient.music.applyAutoTag.mutate({
                id: imported.trackId,
                recordingId: best.recordingId,
                fields: [
                  'title',
                  'artist',
                  'album',
                  'year',
                  'isrc',
                  'barcode',
                  'catalogueNumber',
                  'label',
                  'musicBrainzIds',
                ],
              });
            }
          } catch {
            // Auto-tag is best-effort; the import already succeeded.
          }
        }
      }
    }
    await invalidateLibrary();
    toast.add({ type: 'success', title: 'Imported to library' });
  };

  const downloadExport = (filename: string, content: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const activePlaylist =
    typeof view === 'number' ? playlists.data?.find((p) => p.id === view) : undefined;
  const activePlaylistIds = Array.isArray(activePlaylist?.trackIds)
    ? (activePlaylist.trackIds as number[])
    : [];
  const activePlaylistTracks = activePlaylistIds
    .map((id) => libraryById.get(id))
    .filter((track): track is NonNullable<typeof track> => Boolean(track));

  return (
    <div className="flex h-full min-h-0">
      {musicCommandBindings}
      <PanelSidebar
        id="music"
        side="left"
        defaultWidth={288}
        className="flex flex-col gap-3 overflow-y-auto border-r p-3"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(query.trim());
          }}
          className="flex gap-2"
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search any song or artist…"
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <button type="submit" className="rounded-md border px-2" aria-label="Search">
            <Search className="size-4" />
          </button>
        </form>

        <div className="rounded-md border p-2">
          <p className="mb-2 flex items-center gap-1 text-sm font-medium">
            <Link2 className="size-4" /> Import from link
          </p>
          <input
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="Magnet, YouTube, or free-provider link…"
            className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <label className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={attested}
              onChange={(event) => setAttested(event.target.checked)}
            />
            I have the right to download and import this content.
          </label>
          <button
            type="button"
            disabled={!link || !attested || acquire.isPending}
            className="mt-2 flex items-center gap-1 rounded-md border px-2 py-1 text-sm disabled:opacity-50"
            onClick={() =>
              acquire.mutate(
                { input: link, attested: true },
                {
                  onSuccess: () => {
                    toast.add({ type: 'success', title: 'Imported' });
                    void invalidateLibrary();
                  },
                  onError: (error) => toast.add({ type: 'error', title: error.message }),
                },
              )
            }
          >
            <Download className="size-4" />{' '}
            {acquire.isPending ? 'Downloading…' : 'Download + import'}
          </button>
        </div>

        <div className="rounded-md border p-2">
          <p className="mb-2 flex items-center gap-1 text-sm font-medium">
            <Upload className="size-4" /> Local files
          </p>
          <div className="flex gap-2 text-sm">
            {(['server', 'client'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setResidency(value)}
                className={`rounded-md border px-2 py-1 ${residency === value ? 'bg-muted font-medium' : ''}`}
              >
                {value === 'server' ? 'Keep in DB' : 'Keep on this device'}
              </button>
            ))}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            multiple
            hidden
            onChange={(event) => void importFiles(event.target.files)}
          />
          <button
            type="button"
            className="mt-2 rounded-md border px-2 py-1 text-sm"
            onClick={() => fileRef.current?.click()}
          >
            Choose audio files…
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">{t('music.library')}</p>
          {musicSettings.sidebarSections
            .filter((section) => section.visible)
            .map((section) => section.id as MusicSidebarSection)
            .map((section) => (
              <button
                key={section}
                type="button"
                onClick={() => setView(section)}
                className={`rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted ${view === section ? 'bg-muted font-medium' : ''}`}
              >
                {section === 'browse' ? t('music.browse') : t(`music.${section}`)}
              </button>
            ))}
        </div>

        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">{t('music.playlists')}</p>
          <button
            type="button"
            className="flex items-center gap-1 text-xs underline"
            onClick={() => setView('queue')}
          >
            <ListMusic className="size-4" /> {t('music.queue')} ({queue.items.length})
          </button>
        </div>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!newPlaylist.trim()) return;
            createPlaylist.mutate(
              { name: newPlaylist.trim(), trackIds: [] },
              {
                onSuccess: () => {
                  setNewPlaylist('');
                  void invalidatePlaylists();
                },
              },
            );
          }}
        >
          <input
            value={newPlaylist}
            onChange={(event) => setNewPlaylist(event.target.value)}
            placeholder={t('music.newPlaylist')}
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <button type="submit" className="rounded-md border px-2" aria-label={t('music.create')}>
            <Plus className="size-4" />
          </button>
        </form>
        <div className="flex flex-col gap-1">
          {(playlists.data ?? []).map((playlist) => {
            const ids = Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
            return (
              <button
                key={playlist.id}
                type="button"
                {...ctxAttrs(
                  musicContextType('playlist'),
                  musicTargetPayload({
                    kind: 'playlist',
                    id: String(playlist.id),
                    label: playlist.name,
                    trackIds: ids,
                  }),
                )}
                onClick={() => {
                  setView(playlist.id);
                  setFocusedTarget({
                    kind: 'playlist',
                    id: String(playlist.id),
                    label: playlist.name,
                    trackIds: ids,
                  });
                }}
                className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted ${view === playlist.id ? 'bg-muted font-medium' : ''}`}
              >
                {playlist.kind === 'smart' ? (
                  <Sparkles className="size-4 shrink-0" />
                ) : (
                  <ListMusic className="size-4 shrink-0" />
                )}
                <span className="min-w-0 flex-1 truncate">{playlist.name}</span>
                <span className="text-xs text-muted-foreground">{ids.length}</span>
              </button>
            );
          })}
          {playlists.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('music.noPlaylists')}</p>
          )}
          <button
            type="button"
            onClick={() => setSmartBuilder('new')}
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
          >
            <Sparkles className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{t('music.smartPlaylist')}</span>
            <Plus className="size-4" />
          </button>
          <MusicSmartPlaylistTemplates
            onCreate={(templateId, name) =>
              createSmartPlaylist.mutate(
                { name, templateId },
                { onSuccess: () => void invalidatePlaylists() },
              )
            }
          />
        </div>
      </PanelSidebar>

      <main className="flex min-w-0 flex-1 flex-col overflow-y-auto p-4">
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
            <button type="button" aria-label={t('music.now')} onClick={() => setView('now')}>
              {nowPlaying.artworkUrl ? (
                <img src={nowPlaying.artworkUrl} alt="" className="size-14 rounded" />
              ) : (
                <span className="flex size-14 items-center justify-center rounded bg-muted">
                  <Music2 className="size-6" />
                </span>
              )}
            </button>
            <div className="min-w-0 flex-1">
              <button
                type="button"
                className="block max-w-full truncate text-left font-medium hover:underline"
                onClick={() => setView('now')}
              >
                {nowPlaying.title}
              </button>
              <p className="truncate text-sm text-muted-foreground">{nowPlaying.artist}</p>
              {/* biome-ignore lint/a11y/useMediaCaption: music playback; lyrics render as text in the panel below */}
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
                      void audio.play().catch(() => {});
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
                      parseResumeMap(localStorage.getItem('dockflow.music.resume')),
                      `track:${nowPlaying.trackId}`,
                      {
                        positionSec: audio.currentTime,
                        durationSec: audio.duration,
                        updatedAtMs: Date.now(),
                      },
                    );
                    localStorage.setItem('dockflow.music.resume', JSON.stringify(map));
                  }
                  if (introSkipDue(prefs, audio.currentTime) && !nowPlaying.live) {
                    stepQueue(1, true);
                  }
                }}
              />
              <div className="mt-1 flex items-center gap-3">
                <button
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
                </button>
                <button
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
                </button>
                <button
                  type="button"
                  aria-label={t('music.shuffle')}
                  aria-pressed={queue.shuffle}
                  className={`${queue.shuffle ? 'text-primary' : 'text-muted-foreground'} ${a11yPrefs.largeTargets ? 'flex min-h-12 min-w-12 items-center justify-center' : ''}`}
                  onClick={() => setQueue({ ...queue, shuffle: !queue.shuffle })}
                >
                  <Shuffle className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={t('music.repeat')}
                  aria-pressed={queue.repeat !== 'off'}
                  className={`${queue.repeat !== 'off' ? 'text-primary' : 'text-muted-foreground'} ${a11yPrefs.largeTargets ? 'flex min-h-12 min-w-12 items-center justify-center' : ''}`}
                  onClick={() =>
                    setQueue({
                      ...queue,
                      repeat:
                        queue.repeat === 'off' ? 'all' : queue.repeat === 'all' ? 'one' : 'off',
                    })
                  }
                >
                  {queue.repeat === 'one' ? (
                    <Repeat1 className="size-4" />
                  ) : (
                    <Repeat className="size-4" />
                  )}
                </button>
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
                          void invalidatePlaylists();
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
          <button
            type="button"
            className="mb-4 rounded-md border px-3 py-1.5 text-sm font-medium"
            onClick={() =>
              undoMetadata.mutate(
                { entries: metadataUndo as never },
                {
                  onSuccess: () => {
                    setMetadataUndo([]);
                    void invalidateLibrary();
                  },
                },
              )
            }
          >
            {t('music.metadataUndo')}
          </button>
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
                    void invalidateLibrary();
                    void invalidatePlaylists();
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
                    void queryClient.invalidateQueries({
                      queryKey: trpc.music.history.queryKey(),
                    });
                    void queryClient.invalidateQueries({
                      queryKey: trpc.music.statistics.queryKey(),
                    });
                  },
                },
              )
            }
          />
        )}

        {view === 'queue' && (
          <MusicQueueView
            queue={queue}
            positionMs={positionMs}
            onQueueChange={setQueue}
            onPlayItem={(index, item) => {
              setQueue({ ...queue, currentIndex: index });
              playQueueItem(item);
            }}
            onSaveAsPlaylist={() =>
              createPlaylist.mutate(
                {
                  name: queue.contextLabel || t('music.queue'),
                  trackIds: queue.items
                    .map((item) => item.trackId)
                    .filter((id): id is number => id != null),
                },
                {
                  onSuccess: () => {
                    toast.add({ type: 'success', title: t('music.savedAsPlaylist') });
                    void invalidatePlaylists();
                  },
                },
              )
            }
            onBrowse={() => setView('browse')}
          />
        )}

        {smartBuilder != null && (
          <MusicSmartPlaylistBuilder
            key={String(smartBuilder)}
            initialName={typeof smartBuilder === 'number' ? (activePlaylist?.name ?? '') : ''}
            initialRules={
              typeof smartBuilder === 'number'
                ? (parseSmartPlaylistRules(activePlaylist?.rules) ?? undefined)
                : undefined
            }
            onPreview={async (rules) => (await previewSmart.mutateAsync({ rules })).count}
            onCancel={() => setSmartBuilder(null)}
            onSave={(name, rules) => {
              if (typeof smartBuilder === 'number') {
                updateSmartRules.mutate(
                  { id: smartBuilder, rules },
                  {
                    onSuccess: () => {
                      setSmartBuilder(null);
                      void invalidatePlaylists();
                    },
                  },
                );
              } else {
                createSmartPlaylist.mutate(
                  { name, rules },
                  {
                    onSuccess: (row) => {
                      setSmartBuilder(null);
                      setView(row.id);
                      void invalidatePlaylists();
                    },
                  },
                );
              }
            }}
          />
        )}

        {activePlaylist?.kind === 'smart' && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Sparkles className="size-4" />
            <span>{t('music.smartLive')}</span>
            <button
              type="button"
              className="text-xs underline"
              onClick={() => setSmartBuilder(activePlaylist.id)}
            >
              {t('music.smartEditRules')}
            </button>
            <button
              type="button"
              className="text-xs underline"
              onClick={() =>
                snapshotSmart.mutate(
                  { id: activePlaylist.id },
                  { onSuccess: () => void invalidatePlaylists() },
                )
              }
            >
              {t('music.smartSnapshot')}
            </button>
          </div>
        )}

        {activePlaylist && (
          <MusicPlaylistView
            name={activePlaylist.name}
            trackIds={activePlaylistIds}
            tracks={activePlaylistTracks}
            onPlay={(index) =>
              playContext(
                activePlaylistTracks.map(queueItemFor),
                index,
                activePlaylist.name,
                'playlist',
              )
            }
            onRename={() => {
              const name = window.prompt(t('music.renamePlaylist'), activePlaylist.name);
              if (name?.trim())
                renamePlaylist.mutate(
                  { id: activePlaylist.id, name: name.trim() },
                  { onSuccess: () => void invalidatePlaylists() },
                );
            }}
            onDuplicate={() =>
              duplicatePlaylist.mutate(
                { id: activePlaylist.id },
                { onSuccess: () => void invalidatePlaylists() },
              )
            }
            onDelete={() =>
              deletePlaylist.mutate(
                { id: activePlaylist.id },
                {
                  onSuccess: () => {
                    setView('browse');
                    void invalidatePlaylists();
                  },
                },
              )
            }
            onSetTracks={(trackIds) =>
              setPlaylistTracks.mutate(
                { id: activePlaylist.id, trackIds },
                { onSuccess: () => void invalidatePlaylists() },
              )
            }
            onBrowse={() => setView('browse')}
          />
        )}

        {activePlaylist && (
          <div className="mb-4 flex gap-2">
            {(['m3u8', 'csv', 'json'] as const).map((format) => (
              <button
                key={format}
                type="button"
                className="rounded-md border px-2 py-1 text-sm"
                onClick={() =>
                  exportPlaylist.mutate(
                    { id: activePlaylist.id, format },
                    { onSuccess: (data) => downloadExport(data.filename, data.content) },
                  )
                }
              >
                {t('music.exportPlaylist')} .{format}
              </button>
            ))}
          </div>
        )}

        {view === 'browse' && catalogue.isFetching && (
          <p className="text-sm text-muted-foreground">Searching catalogue…</p>
        )}
        {view === 'browse' &&
          submitted &&
          catalogue.data?.length === 0 &&
          !catalogue.isFetching && (
            <p className="text-sm text-muted-foreground">No catalogue results for “{submitted}”.</p>
          )}
        <div className="flex flex-col gap-1">
          {view === 'browse' &&
            filterExplicit(catalogue.data ?? [], musicSettings.explicitFilter).map((track) => (
              <div
                key={track.isrc ?? `${track.title}|${track.artist}`}
                className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
              >
                {track.artworkUrl ? (
                  <img src={track.artworkUrl} alt="" className="size-10 rounded" loading="lazy" />
                ) : (
                  <Disc3 className="size-10 shrink-0 text-muted-foreground" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {track.title}
                    {track.explicitness && (
                      <span className="ml-2 rounded border px-1 text-[10px] uppercase text-muted-foreground">
                        {track.explicitness === 'explicit'
                          ? t('music.enrichExplicit')
                          : t('music.enrichClean')}
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {track.artist}
                    {track.album ? ` · ${track.album}` : ''} · {formatDuration(track.durationMs)} ·{' '}
                    {track.providers.join(', ')}
                  </p>
                </div>
                {track.previewUrl && (
                  <button
                    type="button"
                    aria-label="Play preview"
                    onClick={() =>
                      play({
                        title: track.title,
                        artist: track.artist,
                        artworkUrl: track.artworkUrl,
                        url: track.previewUrl ?? '',
                      })
                    }
                  >
                    <Play className="size-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Lyrics"
                  className="text-xs underline"
                  onClick={() => setLyricsFor({ artist: track.artist, title: track.title })}
                >
                  Lyrics
                </button>
                <button
                  type="button"
                  aria-label="Match on YouTube"
                  onClick={() => setYoutubeFor({ artist: track.artist, title: track.title })}
                >
                  <MonitorPlay className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={t('music.addToQueue')}
                  onClick={() =>
                    enqueue(
                      {
                        trackId: null,
                        title: track.title,
                        artist: track.artist,
                        artworkUrl: track.artworkUrl,
                        url: track.previewUrl,
                        durationMs: track.durationMs,
                      },
                      false,
                    )
                  }
                >
                  <ListPlus className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label="Add to library"
                  onClick={() =>
                    addToLibrary.mutate(
                      {
                        title: track.title,
                        artist: track.artist,
                        album: track.album,
                        durationMs: track.durationMs,
                        isrc: track.isrc,
                        artworkUrl: track.artworkUrl,
                        previewUrl: track.previewUrl,
                        externalRefs: track.externalRefs,
                      },
                      {
                        onSuccess: () => {
                          toast.add({ type: 'success', title: 'Added' });
                          void invalidateLibrary();
                        },
                      },
                    )
                  }
                >
                  <Plus className="size-4" />
                </button>
              </div>
            ))}
        </div>

        {youtubeFor && (
          <section className="mt-4 rounded-lg border p-3">
            <p className="mb-2 text-sm font-medium">
              YouTube matches — {youtubeFor.artist} · {youtubeFor.title}
            </p>
            {youtube.isFetching && <p className="text-sm text-muted-foreground">Matching…</p>}
            {youtube.error && <p className="text-sm text-destructive">{youtube.error.message}</p>}
            {(youtube.data ?? []).map((candidate) => (
              <div key={candidate.id} className="flex items-center gap-2 py-1 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {candidate.title}{' '}
                  <span className="text-muted-foreground">
                    ({candidate.channel}, score {candidate.score})
                  </span>
                </span>
                <a href={candidate.url} target="_blank" rel="noreferrer" className="underline">
                  Open
                </a>
                <button type="button" className="underline" onClick={() => setLink(candidate.url)}>
                  Import
                </button>
              </div>
            ))}
          </section>
        )}

        {lyricsFor && (
          <section className="mt-4 rounded-lg border p-3">
            <p className="mb-2 text-sm font-medium">
              Lyrics — {lyricsFor.artist} · {lyricsFor.title}
            </p>
            {lyrics.isFetching && <p className="text-sm text-muted-foreground">Fetching lyrics…</p>}
            {lyrics.data?.synced ? (
              <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
                {parseSyncedLyrics(lyrics.data.synced).map((line, index, lines) => (
                  <button
                    key={`${line.atMs}-${line.text}`}
                    type="button"
                    className={`text-left text-sm ${index === activeLyricIndex(lines, positionMs) ? 'font-semibold text-primary' : 'text-muted-foreground'}`}
                    onClick={() => {
                      if (audioRef.current) audioRef.current.currentTime = line.atMs / 1000;
                    }}
                  >
                    {line.text || '♪'}
                  </button>
                ))}
              </div>
            ) : lyrics.data?.plain ? (
              <pre className="whitespace-pre-wrap font-sans text-sm">{lyrics.data.plain}</pre>
            ) : (
              !lyrics.isFetching && (
                <p className="text-sm text-muted-foreground">No lyrics found on LRCLIB.</p>
              )
            )}
          </section>
        )}
      </main>
    </div>
  );
}
   * and play from index; kind + label ride along (slice 43). */
    const next = buildContextQueue(items, {
    setQueue((current) => insertQueuedItems(current, [item], next ? 'next' : 'append', order));
      node.connect(gain).connect(analyser).connect(ctx.destination);
      graphRef.current = { ctx, gain, analyser, filters };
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
          ).connection,
      url: station.hls ? station.streamUrl : `/api/music/radio/${station.id}`,
      url: `/api/music/podcast-episode/${episode.episodeId}`,
