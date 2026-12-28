import { useMutation } from '@tanstack/react-query';
import JASSUB from 'jassub';
import { Clapperboard, FolderOpen, Link2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import shaka from 'shaka-player';
import { PanelEmpty, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { buildVideoToolbarContributions } from '@/components/video/build-video-toolbar-contributions';
import { useVideoPlayback } from '@/components/video/use-video-playback';
import { useVideoWindow } from '@/components/video/use-video-window';
import { VideoAudioSection, VideoAudioVisualisation } from '@/components/video/VideoAudioSection';
import { VideoDisplaySection } from '@/components/video/VideoDisplaySection';
import { VideoLibrarySidebar } from '@/components/video/VideoLibrarySidebar';
import { VideoOpenSection } from '@/components/video/VideoOpenSection';
import { VideoPlaylistSection } from '@/components/video/VideoPlaylistSection';
import {
  type SnapshotPreview,
  type SnapshotRequestInput,
  VideoSnapshotSection,
} from '@/components/video/VideoSnapshotSection';
import { VideoSubtitlesSection } from '@/components/video/VideoSubtitlesSection';
import { VideoTransport } from '@/components/video/VideoTransport';
import { useSession } from '@/lib/auth-client';
import { blobToDataUrl, recordClipboard } from '@/lib/clipboard';
import { useKeyCommand } from '@/lib/keybindings';
import { openPanel } from '@/lib/layout';
import { useOmnibarContribution } from '@/lib/omnibar';
import { getSettingsValues, useSetting } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import {
  type AudioClientPrefs,
  type AudioEffectsState,
  type AudioPrefs,
  DEFAULT_AUDIO_EFFECTS,
  fadeInFactor,
  fadeOutFactor,
  parseAudioClientPrefs,
  parseAudioPrefs,
  resolveAudioPrefs,
  storeAudioPrefs,
} from '@/lib/video-audio';
import {
  cycleAspect,
  cycleCrop,
  DEFAULT_DISPLAY,
  DEFAULT_EFFECTS,
  DEINTERLACE_MODES,
  type DeinterlaceMode,
  type DisplayPrefs,
  type DisplayState,
  displayStyle,
  type EffectsState,
  FIT_MODES,
  parseDisplayPrefs,
  parseWindowPrefs,
  resolveDisplayPrefs,
  storeDisplayPrefs,
  type WindowPrefs,
} from '@/lib/video-display';
import { liveAdjustmentCssFilter } from '@/lib/video-effects';
import {
  parseVideoOmnibarCommand,
  type RemoteCommand,
  VIDEO_CONTROL_ACTIONS,
} from '@/lib/video-extensions';
import {
  cycleTrackIndex,
  nextZoom,
  percentSeekTarget,
  VIDEO_HOTKEY_WHEN,
  VIDEO_HOTKEYS,
} from '@/lib/video-hotkeys';
import { formatVideoStatus, resolveAccessibility, resolveViewMode } from '@/lib/video-interface';
import {
  addRecentMedia,
  classifyPastedSource,
  enqueueItems,
  nextQueueIndex,
  normalizeOpenWithOptions,
  type OpenWithOptions,
  previousQueueIndex,
  type QueueItem,
  type RecentMedia,
} from '@/lib/video-open';
import {
  abLoopAction,
  clampDelayMs,
  clampRate,
  cycleAbLoop,
  EMPTY_AB_LOOP,
  nextTimeDisplayMode,
  normalizeBufferedRanges,
  osdVisible,
  parsePlaybackPrefs,
  presetRate,
  retryDelayMs,
  stepRate,
  stepVolume,
} from '@/lib/video-playback';
import { insertPlayNext, nextPlayIndex, shufflePlaylistOrder } from '@/lib/video-playlist';
import {
  deriveVideoPreferenceEffects,
  videoPreferencesFromSettings,
} from '@/lib/video-preferences';
import { redactStreamUrl } from '@/lib/video-privacy';
import { describeSnapshot, type FrameExtractionMode } from '@/lib/video-snapshot';
import {
  chooseSubtitleTrack,
  DEFAULT_SUBTITLE_PREFERENCES,
  DEFAULT_SUBTITLE_STYLE,
  normalizeSubtitleStyle,
  type SubtitlePreferences,
  type SubtitleStyle,
  subtitleCueCss,
  subtitleDirection,
} from '@/lib/video-subtitles';

/**
 * Video panel (VLC parity, docs/plans/video-player.md): Shaka Player is
 * the one playback engine (HLS + DASH + DRM + offline; hls.js is
 * HLS-only), JASSUB (libass WASM) renders ASS subtitles at full
 * fidelity, WebVTT tracks ride native <track>. The server probes and
 * prepares every byte (direct Range / remux / transcode HLS); this
 * panel is playback surface + input. Transport overlay is content
 * (auto-hides); tools mirror into the global toolbar.
 */

interface SubtitleTrack {
  index: number;
  codec: string;
  language: string | null;
  title: string | null;
  isDefault?: boolean;
  isForced?: boolean;
  ass: boolean;
  bitmap?: boolean;
  vttUrl: string;
  assUrl: string | null;
}

interface OpenedVideo {
  id: string;
  title: string;
  pipeline: string;
  reason: string;
  manifestUrl: string | null;
  streamUrl: string | null;
  subtitles: SubtitleTrack[];
  subtitleFonts?: Array<{ index: number; codec: string; title: string | null; url: string }>;
  durationSec: number | null;
  renditions: Array<{ id: string; width: number; height: number }>;
  audioTracks: Array<{
    index: number;
    codec: string;
    language: string | null;
    title: string | null;
    channels: number | null;
    isDefault: boolean;
  }>;
  chapters: Array<{ startSec: number; endSec: number; title: string | null }>;
  fps: number | null;
  tags: Record<string, string>;
}
interface VideoOptionsState {
  audioStream: number | null;
  burnSubtitle: number | null;
  deinterlace: DeinterlaceMode;
  effects: EffectsState;
  display: DisplayState;
  adjustments: {
    brightness: number;
    contrast: number;
    saturation: number;
    gamma: number;
    hue: number;
  };
  maxHeight: number | null;
  audioDelayMs: number;
  audio: AudioEffectsState;
}
const DEFAULT_OPTIONS: VideoOptionsState = {
  audioStream: null,
  burnSubtitle: null,
  deinterlace: 'off',
  effects: DEFAULT_EFFECTS,
  display: DEFAULT_DISPLAY,
  adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
  maxHeight: null,
  audioDelayMs: 0,
  audio: DEFAULT_AUDIO_EFFECTS,
};

function clientCapabilities() {
  const probe = document.createElement('video');
  const can = (type: string) => probe.canPlayType(type) !== '';
  const mse = (type: string) =>
    typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported(type);
  return {
    h264: can('video/mp4; codecs="avc1.640028"') || mse('video/mp4; codecs="avc1.640028"'),
    hevc: can('video/mp4; codecs="hvc1.1.6.L93.B0"') || mse('video/mp4; codecs="hvc1.1.6.L93.B0"'),
    vp9: can('video/webm; codecs="vp9"'),
    av1: can('video/mp4; codecs="av01.0.05M.08"'),
    aac: can('audio/mp4; codecs="mp4a.40.2"'),
    opus: can('audio/webm; codecs="opus"'),
    mp3: can('audio/mpeg'),
    flac: can('audio/flac'),
    mp4Container: can('video/mp4'),
    webmContainer: can('video/webm'),
  };
}

export function VideoPanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<shaka.Player | null>(null);
  const jassubRef = useRef<JASSUB | null>(null);
  // Dead-settings wiring (group C): canonical video.* settings seed
  // the panel's local prefs when no local value exists yet.
  const [initialEffects] = useState(() =>
    deriveVideoPreferenceEffects(videoPreferencesFromSettings(getSettingsValues())),
  );
  const [path, setPath] = useState(initialEffects.defaultDirectory);
  const [currentPath, setCurrentPath] = useState('');
  const [url, setUrl] = useState('');
  const [opened, setOpened] = useState<OpenedVideo | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [ambient, setAmbient] = useState(false);
  const [theatre, setTheatre] = useState(false);
  const [ambientColour, setAmbientColour] = useState<string | null>(null);
  const [subtitleIndex, setSubtitleIndex] = useState<number | null>(null);
  const [secondarySubtitleIndex, setSecondarySubtitleIndex] = useState<number | null>(null);
  const [externalLabel, setExternalLabel] = useState('External');
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>(() => {
    try {
      const stored = localStorage.getItem('dockflow.video.subtitleStyle');
      if (stored !== null) return normalizeSubtitleStyle(JSON.parse(stored) ?? null);
      return normalizeSubtitleStyle({
        ...DEFAULT_SUBTITLE_STYLE,
        fontSizePercent: initialEffects.subtitleFontSizePercent,
        bottomOffsetPercent: initialEffects.subtitlePositionPercent,
        outlineWidthPx: initialEffects.subtitleEffect === 'none' ? 0 : 1,
        backgroundOpacity:
          initialEffects.subtitleEffect === 'box'
            ? 0.85
            : initialEffects.subtitleEffect === 'none'
              ? 0
              : DEFAULT_SUBTITLE_STYLE.backgroundOpacity,
        bold: initialEffects.subtitleEffect === 'shadow',
      });
    } catch {
      return DEFAULT_SUBTITLE_STYLE;
    }
  });
  const [subtitlePrefs, setSubtitlePrefs] = useState<SubtitlePreferences>(() => {
    try {
      const stored = localStorage.getItem('dockflow.video.subtitlePrefs');
      if (stored !== null) {
        return {
          ...DEFAULT_SUBTITLE_PREFERENCES,
          ...(JSON.parse(stored) as object),
        };
      }
      return {
        ...DEFAULT_SUBTITLE_PREFERENCES,
        languages: initialEffects.subtitleLanguageOrder,
      };
    } catch {
      return DEFAULT_SUBTITLE_PREFERENCES;
    }
  });
  const subtitlePrefsRef = useRef(subtitlePrefs);
  subtitlePrefsRef.current = subtitlePrefs;
  const subtitleFontsRef = useRef<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<VideoOptionsState>(() => ({
    ...DEFAULT_OPTIONS,
    maxHeight: initialEffects.maxHeight,
    deinterlace: (DEINTERLACE_MODES as readonly string[]).includes(
      initialEffects.deinterlaceDefault,
    )
      ? (initialEffects.deinterlaceDefault as DeinterlaceMode)
      : DEFAULT_OPTIONS.deinterlace,
  }));
  const [quality, setQuality] = useState<number | null>(null);
  const [storyboard, setStoryboard] = useState<{
    intervalSec: number;
    count: number;
    urlTemplate: string;
  } | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [loop, setLoop] = useState<'off' | 'one' | 'all'>(
    () =>
      deriveVideoPreferenceEffects(videoPreferencesFromSettings(getSettingsValues())).loopDefault,
  );
  const [shuffle, setShuffle] = useState(
    () =>
      deriveVideoPreferenceEffects(videoPreferencesFromSettings(getSettingsValues()))
        .shuffleDefault,
  );
  const [skipWatched, setSkipWatched] = useState(() => {
    const stored = localStorage.getItem('dockflow.video.skipWatched');
    return stored === null
      ? deriveVideoPreferenceEffects(videoPreferencesFromSettings(getSettingsValues()))
          .skipWatchedDefault
      : stored === '1';
  });
  const [openWith, setOpenWith] = useState<OpenWithOptions>(normalizeOpenWithOptions({}));
  const [externalVttUrl, setExternalVttUrl] = useState<string | null>(null);
  const [recent, setRecent] = useState<RecentMedia[]>(() => {
    if (
      !deriveVideoPreferenceEffects(videoPreferencesFromSettings(getSettingsValues()))
        .rememberRecent
    ) {
      localStorage.removeItem('dockflow.video.recent');
      return [];
    }
    try {
      return JSON.parse(localStorage.getItem('dockflow.video.recent') ?? '[]') as RecentMedia[];
    } catch {
      return [];
    }
  });

  const [displayPrefs, setDisplayPrefs] = useState<DisplayPrefs>(() => {
    const stored = localStorage.getItem('dockflow.video.displayPrefs');
    const parsed = parseDisplayPrefs(stored);
    if (stored !== null) return parsed;
    return {
      ...parsed,
      global: {
        ...parsed.global,
        deinterlace: (DEINTERLACE_MODES as readonly string[]).includes(
          initialEffects.deinterlaceDefault,
        )
          ? (initialEffects.deinterlaceDefault as DeinterlaceMode)
          : parsed.global.deinterlace,
      },
    };
  });
  const displayPrefsRef = useRef(displayPrefs);
  displayPrefsRef.current = displayPrefs;
  const [windowPrefs, setWindowPrefs] = useState<WindowPrefs>(() => {
    const stored = localStorage.getItem('dockflow.video.windowPrefs');
    const parsed = parseWindowPrefs(stored);
    if (stored !== null) return parsed;
    // video.backgroundPlayback / video.miniPlayerOnHide seed window prefs.
    const values = getSettingsValues();
    return {
      ...parsed,
      backgroundPlayback: values['video.backgroundPlayback'] !== false,
      pauseWhenHidden: values['video.backgroundPlayback'] === false,
      miniPlayer: values['video.miniPlayerOnHide'] === true ? parsed.miniPlayer : false,
    };
  });
  const [nativeAspect, setNativeAspect] = useState<number | null>(null);
  const [audioPrefs, setAudioPrefs] = useState<AudioPrefs>(() => {
    const stored = localStorage.getItem('dockflow.video.audioPrefs');
    const parsed = parseAudioPrefs(stored);
    if (stored !== null) return parsed;
    // video.eqPresetDefault / normalisationDefault / resampleQuality
    // seed the global audio chain for new sessions.
    const eqPreset = getSettingsValues()['video.eqPresetDefault'];
    return {
      ...parsed,
      global: {
        ...parsed.global,
        eqEnabled: typeof eqPreset === 'string' && ['bass', 'treble', 'vocal'].includes(eqPreset),
        eqPreset: (typeof eqPreset === 'string' &&
        ['flat', 'bass', 'treble', 'vocal'].includes(eqPreset)
          ? eqPreset
          : 'flat') as AudioEffectsState['eqPreset'],
        // 'night' maps to the night compressor preset (no night EQ).
        compressorEnabled: eqPreset === 'night' ? true : parsed.global.compressorEnabled,
        compressorPreset: eqPreset === 'night' ? 'night' : parsed.global.compressorPreset,
        normalizeEnabled: initialEffects.normalisationTargetLufs !== null,
        normalizeTargetLufs:
          initialEffects.normalisationTargetLufs ?? parsed.global.normalizeTargetLufs,
        resampleQuality: initialEffects.resampleQuality === 'high' ? 'high' : 'standard',
      },
    };
  });
  const audioPrefsRef = useRef(audioPrefs);
  audioPrefsRef.current = audioPrefs;
  const [audioClientPrefs, setAudioClientPrefs] = useState<AudioClientPrefs>(() =>
    parseAudioClientPrefs(localStorage.getItem('dockflow.video.audioClientPrefs')),
  );
  const audioClientPrefsRef = useRef(audioClientPrefs);
  audioClientPrefsRef.current = audioClientPrefs;
  const fadeInStartRef = useRef<number | null>(null);
  const preloadedRef = useRef<string>('');

  const playNextRef = useRef<() => void>(() => undefined);
  const playPreviousRef = useRef<() => void>(() => undefined);
  const {
    volume,
    setVolume,
    muted,
    setMuted,
    rate,
    setRate,
    abLoop,
    setAbLoop,
    timeMode,
    setTimeMode,
    buffering,
    setBuffering,
    buffered,
    setBuffered,
    osd,
    subtitleDelayMs,
    setSubtitleDelayMs,
    subtitleFps,
    setSubtitleFps,
    videoHidden,
    setVideoHidden,
    playbackSettings,
    updatePlaybackSettings,
    sourceRef,
    retryAttemptRef,
    retryTimerRef,
    prefsKeyRef,
    showOsd,
    saveFilePrefs,
    applySubtitleSync,
    seekTo,
    jump,
    applyRate,
    applyVolume,
    frameStep,
    chapterStep,
    goTo,
    handleEnded,
    toggle,
  } = useVideoPlayback({
    videoRef,
    containerRef,
    openedTitle: opened?.title ?? null,
    playing,
    position,
    openedFps: opened?.fps ?? null,
    chapters: opened?.chapters ?? [],
    duration,
    loop,
    queueLength: queue.length,
    queueIndex,
    playNextRef,
    playPreviousRef,
    destroyEngines: async () => {
      if (jassubRef.current) {
        await jassubRef.current.destroy().catch(() => undefined);
        jassubRef.current = null;
      }
      if (playerRef.current) {
        await playerRef.current.destroy().catch(() => undefined);
        playerRef.current = null;
      }
    },
    setOpened: () => setOpened(null),
    setPosition,
  });

  const openMutation = useMutation(trpc.video.open.mutationOptions());
  const stateMutation = useMutation(trpc.video.state.mutationOptions());
  const closeMutation = useMutation(trpc.video.close.mutationOptions());
  const snapshotMutation = useMutation(trpc.video.snapshot.mutationOptions());
  const frameExtractionMutation = useMutation(trpc.video.frameExtraction.mutationOptions());
  const [lastSnapshot, setLastSnapshot] = useState<SnapshotPreview | null>(null);
  const [snapshotFrames, setSnapshotFrames] = useState<SnapshotPreview[]>([]);
  const storyboardMutation = useMutation(trpc.video.storyboard.mutationOptions());
  const watchStateMutation = useMutation(trpc.video.watchState.mutationOptions());
  const networkProbeMutation = useMutation(trpc.video.networkProbe.mutationOptions());
  const networkOpenMutation = useMutation(trpc.video.networkOpen.mutationOptions());
  const resolveTargetsMutation = useMutation(trpc.video.resolveOpenTargets.mutationOptions());
  const externalSubtitleMutation = useMutation(trpc.video.subtitleFile.mutationOptions());
  const bookmarkMutation = useMutation(trpc.video.bookmarkAdd.mutationOptions());
  const subtitleAutoLoadMutation = useMutation(trpc.video.subtitleAutoLoad.mutationOptions());

  const recordRecent = useCallback((target: string, kind: 'file' | 'url', title: string) => {
    setRecent((prior) => {
      const storedTarget = kind === 'url' ? redactStreamUrl(target) : target;
      const next = addRecentMedia(prior, {
        target: storedTarget,
        kind,
        title,
        lastOpenedAt: Date.now(),
      });
      localStorage.setItem('dockflow.video.recent', JSON.stringify(next));
      return next;
    });
  }, []);
  const updateRecent = useCallback((next: RecentMedia[]) => {
    localStorage.setItem('dockflow.video.recent', JSON.stringify(next));
    setRecent(next);
  }, []);

  const destroyEngines = useCallback(async () => {
    if (jassubRef.current) {
      await jassubRef.current.destroy().catch(() => undefined);
      jassubRef.current = null;
    }
    if (playerRef.current) {
      await playerRef.current.destroy().catch(() => undefined);
      playerRef.current = null;
    }
  }, []);

  const loadSource = useCallback(
    async (source: string, isManifest: boolean) => {
      const video = videoRef.current;
      if (!video) return;
      sourceRef.current = { source, isManifest };
      await destroyEngines();
      setError(null);
      shaka.polyfill.installAll();
      if (isManifest && shaka.Player.isBrowserSupported()) {
        const player = new shaka.Player(video);
        playerRef.current = player;
        // video.cacheFileMs / cacheNetworkMs size the Shaka buffer.
        const cacheEffects = deriveVideoPreferenceEffects(
          videoPreferencesFromSettings(getSettingsValues()),
        );
        const cacheMs = source.startsWith('http')
          ? cacheEffects.cacheNetworkMs
          : cacheEffects.cacheFileMs;
        player.configure({
          streaming: { bufferingGoal: Math.max(1, cacheMs / 1000) },
        });
        player.addEventListener('error', (event) => {
          const detail = (event as unknown as { detail?: { message?: string } }).detail;
          setError(detail?.message ?? 'Playback error');
          retryRef.current?.();
        });
        await player.load(source);
      } else {
        video.src = source;
      }
      await video.play().catch(() => undefined);
    },
    [destroyEngines, sourceRef],
  );

  const retryRef = useRef<(() => void) | null>(null);
  const scheduleRetry = useCallback(() => {
    const delay = retryDelayMs(retryAttemptRef.current);
    const last = sourceRef.current;
    if (delay === null || !last) return;
    retryAttemptRef.current += 1;
    const resumeAt = videoRef.current?.currentTime ?? 0;
    const wasPaused = videoRef.current?.paused ?? false;
    showOsd(`Stream error — retrying in ${Math.round(delay / 1000)}s`);
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = setTimeout(() => {
      void loadSource(last.source, last.isManifest).then(() => {
        if (videoRef.current) {
          videoRef.current.currentTime = resumeAt;
          if (wasPaused) videoRef.current.pause();
        }
        setError(null);
      });
    }, delay);
  }, [
    loadSource,
    showOsd,
    sourceRef.current,
    retryTimerRef.current,
    retryAttemptRef,
    retryTimerRef,
  ]);
  retryRef.current = scheduleRetry;

  const openPath = useCallback(
    async (
      nextOptions: VideoOptionsState = options,
      resumeAt = 0,
      explicitPath?: string,
      withOverride?: OpenWithOptions,
      usePrefs = true,
    ) => {
      const effectiveOpenWith = withOverride ?? openWith;
      const target = (explicitPath ?? path).trim();
      if (!target) return;
      // video.rememberPosition / continuePlayback govern resume:
      // never (or remembering off) starts from the beginning, ask
      // confirms, always resumes silently.
      const resumeEffects = deriveVideoPreferenceEffects(
        videoPreferencesFromSettings(getSettingsValues()),
      );
      if (
        usePrefs &&
        resumeAt > 0 &&
        (!resumeEffects.rememberPosition || resumeEffects.continuePlayback === 'never')
      ) {
        resumeAt = 0;
      } else if (
        usePrefs &&
        resumeAt > 0 &&
        resumeEffects.continuePlayback === 'ask' &&
        !window.confirm(
          `Resume from ${Math.floor(resumeAt / 60)}:${String(Math.floor(resumeAt % 60)).padStart(2, '0')}?`,
        )
      ) {
        resumeAt = 0;
      }
      const prefs = usePrefs
        ? (parsePlaybackPrefs(localStorage.getItem('dockflow.video.filePrefs'))[target] ?? {})
        : {};
      const resolvedDisplay = resolveDisplayPrefs(displayPrefsRef.current, target);
      const effectiveOptions: VideoOptionsState = {
        ...nextOptions,
        audio: usePrefs ? resolveAudioPrefs(audioPrefsRef.current, target) : nextOptions.audio,
        audioDelayMs: usePrefs ? (prefs.audioDelayMs ?? 0) : nextOptions.audioDelayMs,
        ...(usePrefs
          ? {
              effects: resolvedDisplay.effects,
              display: resolvedDisplay.display,
              adjustments: resolvedDisplay.adjustments,
              deinterlace: resolvedDisplay.deinterlace,
            }
          : {}),
      };
      try {
        const result = await openMutation.mutateAsync({
          path: target,
          capabilities: clientCapabilities(),
          options: effectiveOptions,
        });
        setOpened({
          id: result.id,
          title: result.title,
          pipeline: result.pipeline,
          reason: result.reason,
          manifestUrl: result.manifestUrl,
          streamUrl: result.streamUrl,
          subtitles: result.subtitles,
          subtitleFonts: result.subtitleFonts,
          durationSec: result.probe.durationSec,
          renditions: result.renditions,
          audioTracks: result.audioTracks,
          chapters: result.chapters,
          fps: result.probe.streams.find((stream) => stream.kind === 'video')?.fps ?? null,
          tags: result.probe.tags,
        });
        setOptions(effectiveOptions);
        prefsKeyRef.current = target;
        retryAttemptRef.current = 0;
        setAbLoop(EMPTY_AB_LOOP);
        setSubtitleDelayMs(prefs.subtitleDelayMs ?? 0);
        setSubtitleFps({ from: prefs.subtitleFpsFrom ?? null, to: prefs.subtitleFpsTo ?? null });
        if (prefs.volume !== undefined) setVolume(prefs.volume);
        if (prefs.muted !== undefined) setMuted(prefs.muted);
        setCurrentPath(target);
        setPath(target);
        watchStateMutation.mutate({
          path: target,
          positionSec: resumeAt,
          durationSec: result.probe.durationSec,
          started: true,
        });
        setQuality(null);
        // video.metadataFetch: manual/never skip automatic
        // storyboard/metadata fetching on open.
        if (resumeEffects.metadataFetch === 'auto') {
          void storyboardMutation
            .mutateAsync({ id: result.id })
            .then(setStoryboard)
            .catch(() => setStoryboard(null));
        } else {
          setStoryboard(null);
        }
        // video.fullscreenDefault: open new media in fullscreen.
        if (resumeEffects.fullscreenDefault && !document.fullscreenElement) {
          void containerRef.current?.requestFullscreen().catch(() => undefined);
        }
        setSubtitleIndex(null);
        setSecondarySubtitleIndex(null);
        subtitleFontsRef.current = (result.subtitleFonts ?? []).map((font) => font.url);
        const source = result.manifestUrl ?? result.streamUrl;
        if (source) await loadSource(source, Boolean(result.manifestUrl));
        // video.audioLanguageOrder: switch to the preferred-language
        // audio track when it is not the one already playing.
        const preferredAudio = result.audioTracks
          .map((track) => ({
            track,
            rank: track.language
              ? resumeEffects.audioLanguageOrder.indexOf(track.language.toLowerCase())
              : -1,
          }))
          .filter((entry) => entry.rank >= 0)
          .sort((a, b) => a.rank - b.rank)[0]?.track;
        if (
          preferredAudio &&
          !preferredAudio.isDefault &&
          effectiveOptions.audioStream !== preferredAudio.index
        ) {
          void openPath(
            { ...effectiveOptions, audioStream: preferredAudio.index },
            resumeAt,
            target,
            withOverride,
            false,
          );
          return;
        }
        recordRecent(target, 'file', result.title);
        const startAt = resumeAt > 0 ? resumeAt : (effectiveOpenWith.startSec ?? 0);
        if (startAt > 0 && videoRef.current) videoRef.current.currentTime = startAt;
        if (videoRef.current) {
          const initialRate = clampRate(prefs.rate ?? effectiveOpenWith.rate);
          videoRef.current.playbackRate = initialRate;
          videoRef.current.preservesPitch = playbackSettings.preservePitch;
          if (prefs.volume !== undefined) videoRef.current.volume = prefs.volume;
          if (prefs.muted !== undefined) videoRef.current.muted = prefs.muted;
          if (fadeInStartRef.current !== null) videoRef.current.volume = 0;
          const sink = videoRef.current as HTMLVideoElement & {
            setSinkId?: (deviceId: string) => Promise<void>;
          };
          if (audioClientPrefsRef.current.outputDeviceId && sink.setSinkId)
            void sink.setSinkId(audioClientPrefsRef.current.outputDeviceId).catch(() => undefined);
          setRate(initialRate);
          if (effectiveOpenWith.playAndPause) videoRef.current.pause();
        }
        showOsd(result.title);
        if (effectiveOpenWith.subtitlePath) {
          const sub = await externalSubtitleMutation
            .mutateAsync({
              path: effectiveOpenWith.subtitlePath,
              // video.subtitleEncoding: fallback charset for external subs.
              charset:
                resumeEffects.subtitleEncoding === 'auto'
                  ? null
                  : (resumeEffects.subtitleEncoding as
                      | 'utf-8'
                      | 'windows-1250'
                      | 'windows-1252'
                      | 'iso-8859-1'
                      | 'iso-8859-2'),
              fps: 25,
            })
            .catch(() => null);
          if (sub) {
            setExternalLabel(sub.path);
            setExternalVttUrl(URL.createObjectURL(new Blob([sub.vtt], { type: 'text/vtt' })));
          } else toast.add({ title: 'External subtitle could not be loaded.' });
        } else {
          // Slice 10: preferred-language/forced/SDH auto-select, else
          // auto-load a matching external file beside the media.
          // video.subtitleAutoLoad off = no automatic selection.
          const chosen = resumeEffects.subtitleAutoLoad
            ? chooseSubtitleTrack(result.subtitles, subtitlePrefsRef.current)
            : null;
          if (chosen) {
            const track = result.subtitles.find((entry) => entry.index === chosen.index);
            if (track) void selectSubtitleRef.current(track);
          } else if (
            resumeEffects.subtitleAutoLoad &&
            subtitlePrefsRef.current.languages.length > 0
          ) {
            const auto = await subtitleAutoLoadMutation
              .mutateAsync({
                mediaPath: target,
                preferredLanguages: subtitlePrefsRef.current.languages,
                loadBest: true,
              })
              .catch(() => null);
            if (auto?.best) {
              setExternalLabel(auto.best.path);
              setExternalVttUrl(
                URL.createObjectURL(new Blob([auto.best.vtt], { type: 'text/vtt' })),
              );
            }
          }
        }
        toast.add({ title: `${result.title} — ${result.pipeline}` });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [
      openMutation,
      path,
      loadSource,
      options,
      storyboardMutation,
      watchStateMutation,
      recordRecent,
      openWith,
      externalSubtitleMutation,
      subtitleAutoLoadMutation,
      playbackSettings.preservePitch,
      showOsd,
      setSubtitleFps,
      setRate,
      retryAttemptRef,
      setVolume,
      setSubtitleDelayMs,
      setMuted,
      setAbLoop,
      prefsKeyRef,
    ],
  );

  /**
   * Slice 5 network routing: probe first — HLS/DASH/progressive play
   * direct in Shaka, RTSP/RTMP/SRT/UDP/FTP/radio relay through the
   * server into HLS, podcast feeds point at the episode list.
   */
  const openNetworkUrl = useCallback(
    async (target: string) => {
      const trimmed = target.trim();
      if (!trimmed) return;
      try {
        const probe = await networkProbeMutation.mutateAsync({ url: trimmed, headers: {} });
        const { classification } = probe;
        if (classification.kind === 'podcast') {
          setError(
            `Podcast feed "${probe.podcast?.title ?? trimmed}" — pick an episode in the Network section of the sidebar.`,
          );
          return;
        }
        let source = trimmed;
        let reason = `${classification.label} played direct.`;
        if (classification.needsRelay) {
          const networkEffects = deriveVideoPreferenceEffects(
            videoPreferencesFromSettings(getSettingsValues()),
          );
          const relay = await networkOpenMutation.mutateAsync({
            url: trimmed,
            headers: {},
            proxyUrl: networkEffects.networkProxy.trim() || null,
            cacheMs: networkEffects.cacheNetworkMs,
          });
          source = relay.playlistUrl;
          reason = `${classification.label} via server relay (${relay.copyCodecs ? 'codec copy' : 'transcode'}).`;
        }
        setOpened({
          id: '',
          title: trimmed,
          pipeline: classification.needsRelay ? 'transcode' : 'direct',
          reason,
          manifestUrl: source,
          streamUrl: null,
          subtitles: [],
          durationSec: probe.dash?.durationSec ?? null,
          renditions: [],
          audioTracks: [],
          chapters: [],
          fps: null,
          tags: {},
        });
        prefsKeyRef.current = trimmed;
        retryAttemptRef.current = 0;
        setAbLoop(EMPTY_AB_LOOP);
        recordRecent(trimmed, 'url', trimmed);
        await loadSource(source, true);
        if (videoRef.current) videoRef.current.playbackRate = openWith.rate;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [
      networkProbeMutation,
      networkOpenMutation,
      loadSource,
      recordRecent,
      openWith.rate,
      setAbLoop,
      retryAttemptRef,
      prefsKeyRef,
    ],
  );
  const openUrl = useCallback(() => void openNetworkUrl(url), [openNetworkUrl, url]);

  const playQueueItem = useCallback(
    (items: QueueItem[], index: number, withOverride?: OpenWithOptions) => {
      const item = items[index];
      if (!item) return;
      setQueue(items);
      setQueueIndex(index);
      if (item.kind === 'url') void openNetworkUrl(item.target);
      else void openPath(options, 0, item.target, withOverride);
    },
    [openNetworkUrl, openPath, options],
  );
  const playTargets = useCallback(
    async (targets: string[], withOptions: OpenWithOptions) => {
      setOpenWith(withOptions);
      const result = await resolveTargetsMutation
        .mutateAsync({ targets })
        .catch((cause: unknown) => {
          setError(cause instanceof Error ? cause.message : String(cause));
          return null;
        });
      if (!result) return;
      for (const failure of result.errors) toast.add({ title: failure.message });
      if (result.queue.length > 0) {
        playQueueItem(enqueueItems([], result.queue), 0, withOptions);
      }
    },
    [resolveTargetsMutation, playQueueItem],
  );
  const enqueueTargets = useCallback(
    async (targets: string[]) => {
      const result = await resolveTargetsMutation.mutateAsync({ targets }).catch(() => null);
      if (!result) return;
      for (const failure of result.errors) toast.add({ title: failure.message });
      setQueue((prior) => enqueueItems(prior, result.queue));
      toast.add({ title: `Enqueued ${result.queue.length} item(s)` });
    },
    [resolveTargetsMutation],
  );
  const playNextTargets = useCallback(
    async (targets: string[]) => {
      const result = await resolveTargetsMutation.mutateAsync({ targets }).catch(() => null);
      if (!result) return;
      for (const failure of result.errors) toast.add({ title: failure.message });
      if (queue.length === 0) {
        playQueueItem(result.queue, 0);
        return;
      }
      setQueue((prior) => insertPlayNext(prior, queueIndex, result.queue));
      toast.add({ title: `Playing next: ${result.queue.length} item(s)` });
    },
    [resolveTargetsMutation, queue.length, queueIndex, playQueueItem],
  );
  const toggleShuffle = useCallback(
    (enabled: boolean) => {
      setShuffle(enabled);
      if (enabled && queue.length > 1) {
        // Materialise the shuffle order, playing entry stays first.
        setQueue(shufflePlaylistOrder(queue, Date.now() % 100_000, queueIndex));
        setQueueIndex(0);
      }
    },
    [queue, queueIndex],
  );
  const playNext = useCallback(() => {
    const next = nextPlayIndex({
      length: queue.length,
      current: queueIndex,
      repeat: loop,
      watched: queue.map((item) => item.watched ?? false),
      skipWatched,
    });
    if (next !== null) {
      if (audioClientPrefsRef.current.crossfadeSec > 0) fadeInStartRef.current = Date.now();
      playQueueItem(queue, next);
    }
  }, [queue, queueIndex, loop, skipWatched, playQueueItem]);
  const playPrevious = useCallback(() => {
    const prev = previousQueueIndex(queue, queueIndex);
    if (prev !== null) playQueueItem(queue, prev);
  }, [queue, queueIndex, playQueueItem]);

  playNextRef.current = playNext;
  playPreviousRef.current = playPrevious;

  const handlePastedText = useCallback(
    (text: string) => {
      const classified = classifyPastedSource(text);
      if (classified.kind === 'magnet') {
        setError(classified.status);
        toast.add({ title: classified.status });
      } else if (classified.kind === 'url') void openNetworkUrl(classified.url);
      else if (classified.kind === 'playlist-url') void playTargets([classified.url], openWith);
      else if (classified.kind === 'path') void playTargets([classified.path], openWith);
    },
    [openNetworkUrl, playTargets, openWith],
  );

  const stop = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    if (opened?.id) closeMutation.mutate({ id: opened.id });
    setOpened(null);
    void destroyEngines();
  }, [opened, closeMutation, destroyEngines]);

  const applySubtitleSelection = useCallback(
    async (primary: SubtitleTrack | null, secondary: SubtitleTrack | null) => {
      const video = videoRef.current;
      if (!video) return;
      if (jassubRef.current) {
        await jassubRef.current.destroy().catch(() => undefined);
        jassubRef.current = null;
      }
      for (const textTrack of Array.from(video.textTracks)) textTrack.mode = 'disabled';
      setSubtitleIndex(primary?.index ?? null);
      setSecondarySubtitleIndex(secondary?.index ?? null);
      const showNative = (track: SubtitleTrack) => {
        const element = video.querySelector<HTMLTrackElement>(`track[data-index="${track.index}"]`);
        if (element?.track) element.track.mode = 'showing';
      };
      if (primary?.ass && primary.assUrl) {
        jassubRef.current = new JASSUB({
          video,
          subUrl: primary.assUrl,
          fonts: subtitleFontsRef.current,
          workerUrl: new URL('jassub/dist/worker/worker.js', import.meta.url).toString(),
          wasmUrl: new URL('jassub/dist/wasm/jassub-worker.wasm', import.meta.url).toString(),
          modernWasmUrl: new URL(
            'jassub/dist/wasm/jassub-worker-modern.wasm',
            import.meta.url,
          ).toString(),
        } as ConstructorParameters<typeof JASSUB>[0]);
      } else if (primary) showNative(primary);
      // Dual subtitles: secondary native track renders alongside.
      if (secondary && secondary.index !== primary?.index) showNative(secondary);
    },
    [],
  );
  const selectSubtitle = useCallback(
    async (track: SubtitleTrack | null) => {
      const secondary =
        opened?.subtitles.find((entry) => entry.index === secondarySubtitleIndex) ?? null;
      await applySubtitleSelection(track, secondary);
    },
    [applySubtitleSelection, opened, secondarySubtitleIndex],
  );
  const selectSecondarySubtitle = useCallback(
    async (track: SubtitleTrack | null) => {
      const primary = opened?.subtitles.find((entry) => entry.index === subtitleIndex) ?? null;
      await applySubtitleSelection(primary, track);
    },
    [applySubtitleSelection, opened, subtitleIndex],
  );
  const selectSubtitleRef = useRef(selectSubtitle);
  selectSubtitleRef.current = selectSubtitle;

  // Position heartbeat to the server session (resume across tabs).
  useEffect(() => {
    if (!opened?.id) return;
    const timer = setInterval(() => {
      const video = videoRef.current;
      if (video && !video.paused) {
        stateMutation.mutate({ id: opened.id, positionSec: video.currentTime });
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [opened?.id, stateMutation]);

  useEffect(() => () => void destroyEngines(), [destroyEngines]);

  const reopen = useCallback(
    (next: VideoOptionsState) => {
      void openPath(next, videoRef.current?.currentTime ?? 0, undefined, undefined, false);
    },
    [openPath],
  );
  const snapshotRequest = useCallback((input?: SnapshotRequestInput) => {
    const effects = deriveVideoPreferenceEffects(videoPreferencesFromSettings(getSettingsValues()));
    const video = videoRef.current;
    return {
      options: {
        format: input?.options.format ?? effects.snapshotFormat,
        includeSubtitles: input?.options.includeSubtitles ?? effects.snapshotWithSubtitles,
        includeAdjustments: input?.options.includeAdjustments ?? true,
        includeCrop: input?.options.includeCrop ?? true,
        resolution: input?.options.resolution ?? effects.snapshotResolution,
        displayWidth: Math.round(video?.clientWidth || 1280),
        displayHeight: Math.round(video?.clientHeight || 720),
      },
      directory: input?.directory ?? effects.snapshotDirectory,
      pattern: input?.pattern ?? effects.snapshotPattern,
    };
  }, []);
  const showSnapshotPreview = useCallback((preview: SnapshotPreview) => {
    setLastSnapshot(preview);
    toast.add({
      title: 'Snapshot saved',
      description: preview.savedPath
        ? `${preview.description} · ${preview.savedPath}`
        : preview.description,
      actionProps: preview.savedPath
        ? {
            children: 'Reveal',
            onClick: () => openPanel('files'),
          }
        : {
            children: 'Open',
            onClick: () => window.open(preview.url, '_blank', 'noopener'),
          },
    });
  }, []);
  const takeSnapshot = useCallback(
    async (input?: SnapshotRequestInput) => {
      if (!opened?.id) return;
      const request = snapshotRequest(input);
      const result = await snapshotMutation.mutateAsync({
        id: opened.id,
        positionSec: videoRef.current?.currentTime ?? 0,
        display: options.display,
        options: request.options,
        subtitleIndex,
        directory: request.directory,
        pattern: request.pattern,
        title: opened.title,
      });
      if (!result.savedPath) {
        const anchor = document.createElement('a');
        anchor.href = result.url;
        anchor.download = result.fileName;
        anchor.click();
      }
      showSnapshotPreview({
        url: result.url,
        fileName: result.fileName,
        description: describeSnapshot(result),
        savedPath: result.savedPath,
      });
    },
    [
      opened,
      options.display,
      showSnapshotPreview,
      snapshotMutation,
      snapshotRequest,
      subtitleIndex,
    ],
  );
  const copyFrame = useCallback(
    async (input: SnapshotRequestInput) => {
      if (!opened?.id) return;
      const request = snapshotRequest(input);
      const result = await snapshotMutation.mutateAsync({
        id: opened.id,
        positionSec: videoRef.current?.currentTime ?? 0,
        display: options.display,
        // Clipboard images are PNG in every browser that supports them.
        options: { ...request.options, format: 'png' },
        subtitleIndex,
        directory: '',
        pattern: request.pattern,
        title: opened.title,
      });
      const blob = await (await fetch(result.url)).blob();
      const dataUrl = await blobToDataUrl(blob);
      recordClipboard({ imageDataUrl: dataUrl, text: result.fileName }, 'Video snapshot');
      let copied = false;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        copied = true;
      } catch {
        copied = false;
      }
      showSnapshotPreview({
        url: result.url,
        fileName: result.fileName,
        description: describeSnapshot(result),
        savedPath: null,
      });
      toast.add({
        title: copied
          ? 'Frame copied to clipboard'
          : 'Frame saved to clipboard history (browser refused image copy)',
      });
    },
    [
      opened,
      options.display,
      showSnapshotPreview,
      snapshotMutation,
      snapshotRequest,
      subtitleIndex,
    ],
  );
  const extractFrames = useCallback(
    async (
      input: SnapshotRequestInput & {
        mode: FrameExtractionMode;
        count: number;
        intervalSec: number;
        sceneThreshold: number;
      },
    ) => {
      if (!opened?.id) return;
      const request = snapshotRequest(input);
      const result = await frameExtractionMutation.mutateAsync({
        id: opened.id,
        mode: input.mode,
        startSec: input.mode === 'burst' ? (videoRef.current?.currentTime ?? 0) : 0,
        endSec: null,
        count: input.count,
        intervalSec: input.intervalSec,
        sceneThreshold: input.sceneThreshold,
        display: options.display,
        options: request.options,
        subtitleIndex,
        directory: request.directory,
        pattern: request.pattern,
        title: opened.title,
      });
      const previews = result.frames.map((frame) => ({
        url: frame.url,
        fileName: frame.fileName,
        description: describeSnapshot(frame),
        savedPath: frame.savedPath,
      }));
      setSnapshotFrames(previews);
      if (previews[0]) showSnapshotPreview(previews[0]);
      toast.add({
        title: `Extracted ${previews.length} frame${previews.length === 1 ? '' : 's'} (${result.mode})`,
      });
    },
    [
      frameExtractionMutation,
      opened,
      options.display,
      showSnapshotPreview,
      snapshotRequest,
      subtitleIndex,
    ],
  );
  const setQualityHeight = useCallback((height: number | null) => {
    setQuality(height);
    const player = playerRef.current as unknown as {
      configure: (c: unknown) => void;
      getVariantTracks: () => Array<{ height?: number | undefined; active: boolean }>;
      selectVariantTrack: (t: unknown, clearBuffer?: boolean) => void;
    } | null;
    if (!player) return;
    if (height === null) {
      player.configure({ abr: { enabled: true } });
      return;
    }
    const track = player
      .getVariantTracks()
      .filter((t) => (t.height ?? 0) <= height)
      .sort((a, b) => (b.height ?? 0) - (a.height ?? 0))[0];
    if (track) {
      player.configure({ abr: { enabled: false } });
      player.selectVariantTrack(track, true);
    }
  }, []);

  const updateSubtitleStyle = useCallback((next: SubtitleStyle) => {
    setSubtitleStyle(next);
    localStorage.setItem('dockflow.video.subtitleStyle', JSON.stringify(next));
  }, []);
  const updateSubtitlePrefs = useCallback((next: SubtitlePreferences) => {
    setSubtitlePrefs(next);
    localStorage.setItem('dockflow.video.subtitlePrefs', JSON.stringify(next));
  }, []);
  // Text-subtitle styling + bottom safe-area offset via ::cue + cue line.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-apply when tracks change
  useEffect(() => {
    const element = document.createElement('style');
    element.textContent = subtitleCueCss('video[data-dockflow-video]', subtitleStyle);
    document.head.append(element);
    const video = videoRef.current;
    if (video) {
      for (const track of Array.from(video.textTracks)) {
        for (const cue of Array.from(track.cues ?? [])) {
          const textCue = cue as VTTCue;
          textCue.line = 100 - subtitleStyle.bottomOffsetPercent;
          textCue.snapToLines = false;
        }
      }
    }
    return () => element.remove();
  }, [subtitleStyle, opened, externalVttUrl]);

  useToolbarContributions(
    'video',
    buildVideoToolbarContributions({
      opened,
      playing,
      queueLength: queue.length,
      rate,
      preservePitch: playbackSettings.preservePitch,
      subtitleIndex,
      quality,
      options,
      abLoop,
      jumps: playbackSettings.jumps,
      position,
      duration,
      toggle,
      stop,
      playPrevious,
      playNext,
      onFullscreen: () => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void containerRef.current?.requestFullscreen();
      },
      onPip: () => void videoRef.current?.requestPictureInPicture(),
      applyRate,
      onPreservePitch: (value) => {
        updatePlaybackSettings({ preservePitch: value });
        if (videoRef.current) videoRef.current.preservesPitch = value;
      },
      selectSubtitle: (track) => void selectSubtitle(track),
      setQualityHeight,
      reopen,
      onSeek: seekTo,
      jump,
      frameStep,
      onAbCycle: () => setAbLoop((prior) => cycleAbLoop(prior, videoRef.current?.currentTime ?? 0)),
      takeSnapshot,
    }),
  );

  const persistDisplayValue = useCallback(
    (value: {
      display: DisplayState;
      effects: EffectsState;
      adjustments: VideoOptionsState['adjustments'];
      deinterlace: DeinterlaceMode;
    }) => {
      setDisplayPrefs((prior) => {
        const next = storeDisplayPrefs(prior, currentPath, value);
        localStorage.setItem('dockflow.video.displayPrefs', JSON.stringify(next));
        return next;
      });
    },
    [currentPath],
  );
  const updateDisplay = useCallback(
    (display: DisplayState) => {
      setOptions((prior) => {
        persistDisplayValue({
          display,
          effects: prior.effects,
          adjustments: prior.adjustments,
          deinterlace: prior.deinterlace,
        });
        return { ...prior, display };
      });
      showOsd(`Aspect ${display.aspect} · crop ${display.crop} · zoom ${display.zoom.toFixed(2)}x`);
    },
    [persistDisplayValue, showOsd],
  );
  const applyEffects = useCallback(
    (
      effects: EffectsState,
      adjustments: VideoOptionsState['adjustments'],
      deinterlace: DeinterlaceMode,
    ) => {
      persistDisplayValue({ display: options.display, effects, adjustments, deinterlace });
      reopen({ ...options, effects, adjustments, deinterlace });
    },
    [options, persistDisplayValue, reopen],
  );
  const applyAudio = useCallback(
    (audio: AudioEffectsState) => {
      setAudioPrefs((prior) => {
        const next = storeAudioPrefs(prior, currentPath, audio);
        localStorage.setItem('dockflow.video.audioPrefs', JSON.stringify(next));
        return next;
      });
      showOsd(audio.bypassAll ? 'Audio effects bypassed' : 'Audio chain applied');
      reopen({ ...options, audio });
    },
    [currentPath, options, reopen, showOsd],
  );
  const updateAudioClientPrefs = useCallback((prefs: AudioClientPrefs) => {
    setAudioClientPrefs(prefs);
    localStorage.setItem('dockflow.video.audioClientPrefs', JSON.stringify(prefs));
  }, []);
  // §25 control surface: one dispatcher behind rebindable commands,
  // omnibar verbs and the phone remote.
  const runControlAction = useCallback(
    (actionId: string, value: number | null = null) => {
      switch (actionId) {
        case 'play-pause':
          toggle();
          break;
        case 'stop':
          stop();
          break;
        case 'next':
          playNext();
          break;
        case 'previous':
          playPrevious();
          break;
        case 'seek-back':
          jump(-(value ?? playbackSettings.jumps.shortSec));
          break;
        case 'seek-forward':
          jump(value ?? playbackSettings.jumps.shortSec);
          break;
        case 'volume-up':
          applyVolume(Math.min(1, volume + 0.1));
          break;
        case 'volume-down':
          applyVolume(Math.max(0, volume - 0.1));
          break;
        case 'volume-set':
          if (value !== null) applyVolume(value);
          break;
        case 'mute':
          applyVolume(muted ? volume || 0.5 : 0);
          break;
        case 'rate-up':
          applyRate(rate * 1.25);
          break;
        case 'rate-down':
          applyRate(rate / 1.25);
          break;
        case 'rate-set':
          if (value !== null) applyRate(value);
          break;
        case 'fullscreen':
          if (document.fullscreenElement) void document.exitFullscreen();
          else void containerRef.current?.requestFullscreen();
          break;
        case 'snapshot':
          void takeSnapshot();
          break;
        case 'loop':
          setLoop((prior) => (prior === 'off' ? 'all' : prior === 'all' ? 'one' : 'off'));
          break;
        case 'shuffle':
          setShuffle((prior) => !prior);
          break;
        default:
          break;
      }
    },
    [
      applyRate,
      applyVolume,
      jump,
      muted,
      playNext,
      playPrevious,
      playbackSettings.jumps.shortSec,
      rate,
      stop,
      takeSnapshot,
      toggle,
      volume,
    ],
  );
  const runRemoteCommand = useCallback(
    (command: RemoteCommand) => {
      if (command.kind === 'play') void videoRef.current?.play();
      else if (command.kind === 'pause') videoRef.current?.pause();
      else if (command.kind === 'seek-to' && command.value !== null) seekTo(command.value);
      else if (command.kind === 'volume' && command.value !== null) applyVolume(command.value);
      else if (command.kind === 'rate' && command.value !== null) applyRate(command.value);
      else runControlAction(command.kind === 'toggle' ? 'play-pause' : command.kind, command.value);
    },
    [applyRate, applyVolume, runControlAction, seekTo],
  );
  // §27 VLC hotkeys: one dispatcher behind the rebindable catalogue
  // (src/lib/video-hotkeys.ts), gated to the active Video panel.
  const runHotkeyAction = useCallback(
    (action: string) => {
      const jumps = playbackSettings.jumps;
      const percent = /^seek-percent-(\d)$/.exec(action);
      if (percent) {
        const target = percentSeekTarget(Number(percent[1]), duration);
        if (target !== null) seekTo(target);
        else showOsd('Seek % needs a known duration');
        return;
      }
      switch (action) {
        case 'play-pause':
        case 'stop':
        case 'next':
        case 'previous':
        case 'loop':
        case 'shuffle':
        case 'fullscreen':
        case 'snapshot':
          runControlAction(action);
          break;
        case 'exit-fullscreen':
          if (document.fullscreenElement) void document.exitFullscreen();
          break;
        case 'seek-back':
          jump(-jumps.shortSec);
          break;
        case 'seek-forward':
          jump(jumps.shortSec);
          break;
        case 'seek-back-long':
          jump(-jumps.longSec);
          break;
        case 'seek-forward-long':
          jump(jumps.longSec);
          break;
        case 'seek-back-medium':
          jump(-jumps.mediumSec);
          break;
        case 'seek-forward-medium':
          jump(jumps.mediumSec);
          break;
        case 'frame-step':
          frameStep(1);
          break;
        case 'go-to-time':
          window.dispatchEvent(new CustomEvent('dockflow:video-go-to-time'));
          break;
        case 'ab-loop':
          setAbLoop((prior) => cycleAbLoop(prior, videoRef.current?.currentTime ?? 0));
          showOsd('A–B loop');
          break;
        case 'volume-up':
          applyVolume(stepVolume(volume, 1));
          break;
        case 'volume-down':
          applyVolume(stepVolume(volume, -1));
          break;
        case 'mute':
          runControlAction('mute');
          break;
        case 'audio-delay-down':
        case 'audio-delay-up': {
          const next = clampDelayMs(options.audioDelayMs + (action.endsWith('up') ? 50 : -50));
          if (next !== options.audioDelayMs) {
            saveFilePrefs({ audioDelayMs: next });
            showOsd(`Audio delay ${next} ms`);
            reopen({ ...options, audioDelayMs: next });
          }
          break;
        }
        case 'rate-up':
          applyRate(presetRate(rate, 1));
          break;
        case 'rate-down':
          applyRate(presetRate(rate, -1));
          break;
        case 'rate-normal':
          applyRate(1);
          break;
        case 'rate-step-down':
        case 'rate-fine-down':
          applyRate(stepRate(rate, -1));
          break;
        case 'rate-step-up':
        case 'rate-fine-up':
          applyRate(stepRate(rate, 1));
          break;
        case 'aspect-cycle':
          updateDisplay(cycleAspect(options.display));
          break;
        case 'crop-cycle':
          updateDisplay(cycleCrop(options.display));
          break;
        case 'fit-cycle': {
          const index = FIT_MODES.indexOf(options.display.fit);
          const fit = FIT_MODES[(index + 1) % FIT_MODES.length] ?? 'fit';
          updateDisplay({ ...options.display, fit });
          break;
        }
        case 'zoom-cycle':
          updateDisplay({ ...options.display, zoom: nextZoom(options.display.zoom) });
          break;
        case 'deinterlace-cycle': {
          const index = DEINTERLACE_MODES.indexOf(options.deinterlace);
          const deinterlace = DEINTERLACE_MODES[(index + 1) % DEINTERLACE_MODES.length] ?? 'off';
          showOsd(`Deinterlace ${deinterlace}`);
          reopen({ ...options, deinterlace });
          break;
        }
        case 'time-display':
          setTimeMode((prior) => nextTimeDisplayMode(prior));
          break;
        case 'subtitle-cycle': {
          const tracks = opened?.subtitles ?? [];
          const current = tracks.findIndex((track) => track.index === subtitleIndex);
          const next = cycleTrackIndex(current === -1 ? null : current, tracks.length);
          const track = next === -1 ? null : (tracks[next] ?? null);
          void selectSubtitle(track);
          showOsd(
            track ? `Subtitles ${track.title ?? track.language ?? track.index}` : 'Subtitles off',
          );
          break;
        }
        case 'audio-cycle': {
          const tracks = opened?.audioTracks ?? [];
          const current = tracks.findIndex(
            (track) =>
              track.index === options.audioStream ||
              (options.audioStream === null && track.isDefault),
          );
          const next = cycleTrackIndex(current === -1 ? null : current, tracks.length);
          const track = next === -1 ? null : (tracks[next] ?? null);
          if (track) {
            showOsd(`Audio ${track.title ?? track.language ?? track.index}`);
            reopen({ ...options, audioStream: track.index });
          } else showOsd('No audio tracks');
          break;
        }
        case 'subtitle-delay-down':
        case 'subtitle-delay-up': {
          const next = clampDelayMs(subtitleDelayMs + (action.endsWith('up') ? 50 : -50));
          setSubtitleDelayMs(next);
          saveFilePrefs({ subtitleDelayMs: next });
          applySubtitleSync(next, subtitleFps.from, subtitleFps.to);
          showOsd(`Subtitle delay ${next} ms`);
          break;
        }
        case 'bookmark-here':
          if (currentPath) {
            bookmarkMutation.mutate(
              { path: currentPath, positionSec: videoRef.current?.currentTime ?? position },
              {
                onSuccess: () => showOsd('Bookmark added'),
                onError: (bookmarkError) => toast.error(bookmarkError.message),
              },
            );
          } else showOsd('Open a file to bookmark it');
          break;
        case 'record-toggle':
          window.dispatchEvent(new CustomEvent('dockflow:video-record-toggle'));
          break;
        default:
          break;
      }
    },
    [
      applyRate,
      applySubtitleSync,
      applyVolume,
      bookmarkMutation,
      currentPath,
      duration,
      frameStep,
      jump,
      opened,
      options,
      playbackSettings.jumps,
      position,
      rate,
      reopen,
      runControlAction,
      saveFilePrefs,
      seekTo,
      selectSubtitle,
      setAbLoop,
      setSubtitleDelayMs,
      setTimeMode,
      showOsd,
      subtitleDelayMs,
      subtitleFps.from,
      subtitleFps.to,
      subtitleIndex,
      updateDisplay,
      volume,
    ],
  );
  for (const hotkey of VIDEO_HOTKEYS) {
    // biome-ignore lint/correctness/useHookAtTopLevel: fixed catalogue, hook order is stable
    useKeyCommand({
      id: hotkey.commandId,
      label: `Video: ${hotkey.label}`,
      category: 'Video',
      defaultBinding: hotkey.defaultBinding,
      whenClause: VIDEO_HOTKEY_WHEN,
      handler: () => runHotkeyAction(hotkey.action),
    });
  }
  useOmnibarContribution('video', {
    placeholder: 'Video command (play, seek +30, volume 50, rate 1.5) or stream URL',
    modeLabel: 'Video',
    icon: Clapperboard,
    suggestions: (query) =>
      VIDEO_CONTROL_ACTIONS.filter((action) =>
        action.label.toLowerCase().includes(query.trim().toLowerCase()),
      ).map((action) => ({
        id: action.id,
        label: action.label,
        description: action.commandId,
        icon: Clapperboard,
        onSelect: () => runControlAction(action.id),
      })),
    onSubmit: (value) => {
      const command = parseVideoOmnibarCommand(value);
      if (command) runControlAction(command.actionId, command.value);
      else handlePastedText(value.trim());
    },
  });

  const viewModeSetting = useSetting<string>('video.viewMode');
  const statusReadoutSetting = useSetting<boolean>('video.statusReadout');
  const reducedMotionSetting = useSetting<string>('video.reducedMotion');
  const highContrastSetting = useSetting<boolean>('video.highContrast');
  const colourBlindSafeSetting = useSetting<boolean>('video.colourBlindSafe');
  const doubleClickSetting = useSetting<string>('video.doubleClick');
  const playlistInSidebar = useSetting<boolean>('video.playlistInSidebar') !== false;
  const canVisualise = Boolean(
    opened &&
      ((opened.manifestUrl?.startsWith('/') ?? false) ||
        (opened.streamUrl?.startsWith('/') ?? false)),
  );
  const {
    isFullscreen,
    controlsVisible,
    touchBrightness,
    onMouseMoveControls,
    toggleFullscreen,
    updateWindowPrefs,
    touchHandlers,
  } = useVideoWindow({
    openedTitle: opened?.title ?? null,
    playing,
    windowPrefs,
    setWindowPrefs,
    display: options.display,
    updateDisplay,
    containerRef,
    videoRef,
    jump,
    applyVolume,
    volume,
  });

  // video.miniPlayerOnHide: shrink to mini-player when the tab/panel
  // is hidden instead of pausing (backgroundPlayback still applies).
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return;
      if (getSettingsValues()['video.miniPlayerOnHide'] !== true) return;
      setWindowPrefs((prior) => {
        if (prior.miniPlayer) return prior;
        const next = { ...prior, miniPlayer: true };
        localStorage.setItem('dockflow.video.windowPrefs', JSON.stringify(next));
        return next;
      });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!ambient) return;
    const sample = () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 9;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return;
        context.drawImage(video, 0, 0, 16, 9);
        const data = context.getImageData(0, 0, 16, 9).data;
        let r = 0;
        let g = 0;
        let b = 0;
        const pixels = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i] ?? 0;
          g += data[i + 1] ?? 0;
          b += data[i + 2] ?? 0;
        }
        setAmbientColour(
          `rgb(${Math.round(r / pixels)}, ${Math.round(g / pixels)}, ${Math.round(b / pixels)})`,
        );
      } catch {
        // Cross-origin frames cannot be sampled; ambient stays neutral.
      }
    };
    sample();
    const timer = setInterval(sample, 2000);
    return () => clearInterval(timer);
  }, [ambient]);

  if (!session) return <SignInRequired description="Sign in to play video." />;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: panel-wide drop/paste target, keyboard path is the Open section
    <div
      ref={containerRef}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const text =
          event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain');
        if (text) {
          handlePastedText(
            text.split(/\r?\n/).find((line) => line && !line.startsWith('#')) ?? text,
          );
          return;
        }
        const names = [...event.dataTransfer.files].map((file) => file.name);
        if (names.length > 0)
          toast.add({
            title: `Dropped ${names.length} file(s) from outside the workspace — open them from the workspace browser so the server can read them.`,
          });
      }}
      onPaste={(event) => {
        const target = event.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        const text = event.clipboardData.getData('text/plain');
        if (text) handlePastedText(text);
      }}
      className={`flex h-full bg-black ${resolveAccessibility({ reducedMotion: reducedMotionSetting, highContrast: highContrastSetting, colourBlindSafe: colourBlindSafeSetting }, typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches).classes.join(' ')} ${highContrastSetting ? 'contrast-more' : ''} ${reducedMotionSetting === 'on' ? '' : 'transition-colors duration-700'}`}
      style={{
        ...(ambient && ambientColour ? { backgroundColor: ambientColour } : {}),
        cursor: isFullscreen && windowPrefs.cursorAutoHide && !controlsVisible ? 'none' : undefined,
      }}
      onMouseMove={onMouseMoveControls}
    >
      {theatre ||
      windowPrefs.miniPlayer ||
      windowPrefs.minimal ||
      !initialEffects.windowDecorations ||
      resolveViewMode(viewModeSetting, isFullscreen).showSidebar === false ? null : (
        <VideoLibrarySidebar
          statusLine={{
            codec: opened?.pipeline ?? null,
            bufferedSec: buffered.length
              ? Math.max(...buffered.map((range) => range.endSec - position))
              : null,
            rate,
            buffering,
          }}
          currentPath={currentPath}
          currentTitle={opened?.title ?? ''}
          onApplyFilter={(chain) =>
            applyEffects(
              { ...options.effects, customChain: chain },
              options.adjustments,
              options.deinterlace,
            )
          }
          onRemoteCommand={runRemoteCommand}
          positionSec={position}
          onPlay={(itemPath, resumeSec) => void openPath(options, resumeSec, itemPath)}
          onSeek={(sec) => {
            if (videoRef.current) videoRef.current.currentTime = sec;
          }}
          onPlayUrl={(target) => void openNetworkUrl(target)}
          ambient={ambient}
          theatre={theatre}
          onToggleAmbient={() => setAmbient((value) => !value)}
          onToggleTheatre={() => setTheatre((value) => !value)}
          openSection={
            <VideoOpenSection
              queue={queue}
              queueIndex={queueIndex}
              loop={loop}
              recent={recent}
              onPlayTargets={(targets, withOptions) => void playTargets(targets, withOptions)}
              onEnqueueTargets={(targets) => void enqueueTargets(targets)}
              onPlayQueueIndex={(index) => playQueueItem(queue, index)}
              onNext={playNext}
              onPrevious={playPrevious}
              onLoopChange={setLoop}
              onRecentChange={updateRecent}
              onPlayRecent={(item) =>
                item.kind === 'url'
                  ? void openNetworkUrl(item.target)
                  : void playTargets([item.target], openWith)
              }
            />
          }
          playlistSection={
            !playlistInSidebar ? undefined : (
              <VideoPlaylistSection
                queue={queue}
                queueIndex={queueIndex}
                loop={loop}
                shuffle={shuffle}
                skipWatched={skipWatched}
                chapters={opened?.chapters ?? []}
                currentPath={currentPath}
                positionSec={position}
                onQueueChange={(nextQueue, nextIndex) => {
                  setQueue(nextQueue);
                  setQueueIndex(nextIndex);
                }}
                onPlayQueueIndex={(index) => playQueueItem(queue, index)}
                onLoopChange={setLoop}
                onShuffleChange={toggleShuffle}
                onSkipWatchedChange={(skip) => {
                  setSkipWatched(skip);
                  localStorage.setItem('dockflow.video.skipWatched', skip ? '1' : '0');
                }}
                onSeek={(sec) => {
                  if (videoRef.current) videoRef.current.currentTime = sec;
                }}
                onPlayTargets={(targets) => void playTargets(targets, openWith)}
                onEnqueueTargets={(targets) => void enqueueTargets(targets)}
                onPlayNextTargets={(targets) => void playNextTargets(targets)}
              />
            )
          }
          displaySection={
            <VideoDisplaySection
              display={options.display}
              effects={options.effects}
              adjustments={options.adjustments}
              deinterlace={options.deinterlace}
              scope={displayPrefs.scope}
              windowPrefs={windowPrefs}
              onDisplay={updateDisplay}
              onApplyEffects={applyEffects}
              onScope={(scope) =>
                setDisplayPrefs((prior) => {
                  const next = { ...prior, scope };
                  localStorage.setItem('dockflow.video.displayPrefs', JSON.stringify(next));
                  return next;
                })
              }
              onWindowPrefs={updateWindowPrefs}
              onFullscreen={toggleFullscreen}
              onPip={() => void videoRef.current?.requestPictureInPicture()}
            />
          }
          audioSection={
            <VideoAudioSection
              audio={options.audio}
              scope={audioPrefs.scope}
              currentPath={currentPath}
              videoRef={videoRef}
              clientPrefs={audioClientPrefs}
              canVisualise={canVisualise}
              onScope={(scope) =>
                setAudioPrefs((prior) => {
                  const next = { ...prior, scope };
                  localStorage.setItem('dockflow.video.audioPrefs', JSON.stringify(next));
                  return next;
                })
              }
              onApply={applyAudio}
              onClientPrefs={updateAudioClientPrefs}
            />
          }
          snapshotSection={
            <VideoSnapshotSection
              disabled={!opened}
              busy={snapshotMutation.isPending || frameExtractionMutation.isPending}
              lastSnapshot={lastSnapshot}
              frames={snapshotFrames}
              onTake={(input) => void takeSnapshot(input)}
              onCopyFrame={(input) => void copyFrame(input)}
              onExtract={(input) => void extractFrames(input)}
            />
          }
          subtitlesSection={
            <VideoSubtitlesSection
              currentPath={currentPath}
              tracks={opened?.subtitles ?? []}
              subtitleIndex={subtitleIndex}
              secondaryIndex={secondarySubtitleIndex}
              onSelect={(track) => void selectSubtitle(track)}
              onSelectSecondary={(track) => void selectSecondarySubtitle(track)}
              onExternalVtt={(vtt, label) => {
                setExternalLabel(label);
                setExternalVttUrl(URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' })));
              }}
              style={subtitleStyle}
              onStyle={updateSubtitleStyle}
              prefs={subtitlePrefs}
              onPrefs={updateSubtitlePrefs}
            />
          }
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1">
          {/* biome-ignore lint/a11y/useMediaCaption: caption <track> elements render from the opened file's subtitle streams below */}
          <video
            ref={videoRef}
            data-dockflow-video="true"
            dir={subtitleDirection(
              opened?.subtitles.find((entry) => entry.index === subtitleIndex)?.language,
            )}
            className={videoHidden ? 'h-full w-full opacity-0' : 'h-full w-full'}
            style={{
              ...displayStyle(options.display, nativeAspect),
              filter:
                [
                  liveAdjustmentCssFilter(options.adjustments),
                  touchBrightness !== 1 ? `brightness(${touchBrightness})` : undefined,
                ]
                  .filter(Boolean)
                  .join(' ') || undefined,
            }}
            onClick={toggle}
            onDoubleClick={() => {
              if (doubleClickSetting === 'play-pause') toggle();
              else if (doubleClickSetting !== 'none') toggleFullscreen();
            }}
            {...touchHandlers}
            onEnded={handleEnded}
            onWaiting={() => setBuffering(true)}
            onCanPlay={() => setBuffering(false)}
            onError={() => {
              if (opened) scheduleRetry();
            }}
            onProgress={(event) => {
              const ranges: Array<[number, number]> = [];
              for (let i = 0; i < event.currentTarget.buffered.length; i++)
                ranges.push([
                  event.currentTarget.buffered.start(i),
                  event.currentTarget.buffered.end(i),
                ]);
              setBuffered(normalizeBufferedRanges(ranges, event.currentTarget.duration || 0));
            }}
            onWheel={(event) => {
              if (!opened) return;
              const effects = deriveVideoPreferenceEffects(
                videoPreferencesFromSettings(getSettingsValues()),
              );
              if (effects.mouseWheel === 'seek') {
                jump(event.deltaY > 0 ? -effects.wheelStepSec : effects.wheelStepSec);
              } else if (effects.mouseWheel === 'volume' && videoRef.current) {
                const step = effects.volumeStepPercent / 100;
                videoRef.current.volume = Math.min(
                  1,
                  Math.max(0, videoRef.current.volume + (event.deltaY > 0 ? -step : step)),
                );
              }
            }}
            onPlay={() => {
              setPlaying(true);
              setBuffering(false);
              retryAttemptRef.current = 0;
            }}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(event) => {
              const now = event.currentTarget.currentTime;
              setPosition(now);
              // Slice 12: queue crossfade fades + gapless preload of
              // the next item's server session (segments warm early).
              const clientPrefs = audioClientPrefsRef.current;
              const mediaDuration = event.currentTarget.duration || 0;
              const nextIndex = nextQueueIndex(queue, queueIndex, loop);
              const nextItem = nextIndex !== null ? queue[nextIndex] : undefined;
              if (
                clientPrefs.gaplessPreload &&
                nextItem?.kind === 'file' &&
                mediaDuration > 0 &&
                mediaDuration - now < 30 &&
                preloadedRef.current !== `${nextIndex}:${nextItem.target}`
              ) {
                preloadedRef.current = `${nextIndex}:${nextItem.target}`;
                openMutation.mutate({
                  path: nextItem.target,
                  capabilities: clientCapabilities(),
                  options: {
                    ...options,
                    audio: resolveAudioPrefs(audioPrefsRef.current, nextItem.target),
                  },
                });
              }
              if (clientPrefs.crossfadeSec > 0) {
                let factor = 1;
                if (fadeInStartRef.current !== null) {
                  factor = fadeInFactor(
                    (Date.now() - fadeInStartRef.current) / 1000,
                    clientPrefs.crossfadeSec,
                  );
                  if (factor >= 1) fadeInStartRef.current = null;
                } else if (nextItem && mediaDuration > 0) {
                  factor = fadeOutFactor(mediaDuration - now, clientPrefs.crossfadeSec);
                }
                event.currentTarget.volume = (muted ? 0 : volume) * factor;
              }
              const ab = abLoopAction(abLoop, now);
              if (ab.kind === 'seek-a' && abLoop.aSec !== null) {
                event.currentTarget.currentTime = abLoop.aSec;
                setAbLoop(ab.loop);
              } else if (ab.kind === 'finished') setAbLoop(ab.loop);
              if (openWith.endSec !== null && now >= openWith.endSec) {
                event.currentTarget.pause();
                playNext();
              }
              if (
                currentPath &&
                initialEffects.rememberPosition &&
                Math.floor(now) % 10 === 0 &&
                Math.abs(now - Math.floor(now)) < 0.3
              )
                watchStateMutation.mutate({
                  path: currentPath,
                  positionSec: now,
                  durationSec: event.currentTarget.duration || null,
                  started: false,
                });
            }}
            onLoadedMetadata={(event) => {
              setDuration(event.currentTarget.duration);
              if (event.currentTarget.videoHeight > 0)
                setNativeAspect(event.currentTarget.videoWidth / event.currentTarget.videoHeight);
            }}
            onDurationChange={(event) => setDuration(event.currentTarget.duration)}
            playsInline
          >
            {externalVttUrl ? (
              <track
                kind="captions"
                src={externalVttUrl}
                srcLang="und"
                label={externalLabel}
                default
              />
            ) : null}
            {(opened?.subtitles ?? [])
              .filter((track) => !track.ass)
              .map((track) => (
                <track
                  key={track.index}
                  data-index={track.index}
                  kind="captions"
                  src={track.vttUrl}
                  srcLang={track.language ?? 'und'}
                  label={track.title ?? track.codec}
                  onLoad={() =>
                    applySubtitleSync(subtitleDelayMs, subtitleFps.from, subtitleFps.to)
                  }
                />
              ))}
          </video>
          {osdVisible(osd, Date.now()) && osd ? (
            <div
              className={`pointer-events-none absolute left-4 z-10 rounded bg-black/70 px-3 py-1.5 text-sm text-white ${
                initialEffects.osdPosition === 'bottom'
                  ? 'bottom-16'
                  : initialEffects.osdPosition === 'centre'
                    ? 'top-1/2 -translate-y-1/2'
                    : 'top-4'
              }`}
            >
              {osd.text}
            </div>
          ) : null}
          {videoHidden && opened ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background text-center">
              <div>
                <p className="text-lg font-medium">{opened.title}</p>
                <p className="text-sm text-muted-foreground">Audio only</p>
              </div>
            </div>
          ) : null}
          {opened &&
          audioClientPrefs.visualisation !== 'off' &&
          (audioClientPrefs.visualisation === 'cover' || canVisualise) ? (
            <VideoAudioVisualisation
              videoRef={videoRef}
              mode={audioClientPrefs.visualisation}
              title={opened.title}
              artist={opened.tags.artist ?? opened.tags.ARTIST ?? null}
              album={opened.tags.album ?? opened.tags.ALBUM ?? null}
              outputDeviceId={audioClientPrefs.outputDeviceId}
            />
          ) : null}
          {buffering && opened ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="rounded bg-black/70 px-3 py-1.5 text-sm text-white">Buffering…</span>
            </div>
          ) : null}
          {theatre || windowPrefs.miniPlayer || windowPrefs.minimal ? (
            <Button
              size="sm"
              variant="outline"
              className="absolute right-3 top-3 z-10"
              onClick={() => {
                setTheatre(false);
                updateWindowPrefs({ ...windowPrefs, miniPlayer: false, minimal: false });
              }}
            >
              Exit {theatre ? 'theatre' : windowPrefs.minimal ? 'minimal' : 'mini-player'}
            </Button>
          ) : null}
          {!opened ? (
            <div className="absolute inset-0 bg-background">
              <PanelEmpty
                icon={<Clapperboard />}
                title={t('video.title', { defaultValue: 'Video' })}
                description="Open a workspace video file or a stream URL. The server probes it and picks direct, remux or transcode playback."
              >
                <div className="flex w-full max-w-xl flex-col gap-2">
                  <div className="flex gap-2">
                    <Input
                      value={path}
                      onChange={(event) => setPath(event.target.value)}
                      onKeyDown={(event) => event.key === 'Enter' && void openPath()}
                      placeholder="Workspace path, e.g. media/movie.mkv"
                      aria-label="Workspace video path"
                    />
                    <Button onClick={() => void openPath()} disabled={openMutation.isPending}>
                      <FolderOpen /> Open
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      value={url}
                      onChange={(event) => setUrl(event.target.value)}
                      onKeyDown={(event) => event.key === 'Enter' && void openUrl()}
                      placeholder="HLS/DASH, RTSP camera, radio, podcast feed URL"
                      aria-label="Stream URL"
                    />
                    <Button variant="outline" onClick={() => void openUrl()}>
                      <Link2 /> Play URL
                    </Button>
                  </div>
                  {error ? <p className="text-sm text-destructive">{error}</p> : null}
                </div>
              </PanelEmpty>
            </div>
          ) : null}
        </div>
        {opened &&
        !windowPrefs.minimal &&
        (initialEffects.windowDecorations || controlsVisible) &&
        (!isFullscreen || controlsVisible) ? (
          <VideoTransport
            playing={playing}
            position={position}
            duration={duration}
            volume={volume}
            muted={muted}
            buffering={buffering}
            buffered={buffered}
            chapters={opened.chapters}
            storyboard={storyboard}
            title={opened.title}
            pipeline={opened.pipeline}
            rate={rate}
            preservePitch={playbackSettings.preservePitch}
            abLoop={abLoop}
            timeMode={timeMode}
            showMs={playbackSettings.showMs}
            jumps={playbackSettings.jumps}
            endBehaviour={playbackSettings.endBehaviour}
            osdEnabled={playbackSettings.osdEnabled}
            audioDelayMs={options.audioDelayMs}
            subtitleDelayMs={subtitleDelayMs}
            subtitleFpsFrom={subtitleFps.from}
            subtitleFpsTo={subtitleFps.to}
            videoHidden={videoHidden}
            onToggle={toggle}
            onSeek={seekTo}
            onVolume={applyVolume}
            onMute={() => applyVolume(muted ? volume || 0.5 : 0)}
            onJump={jump}
            onFrameStep={frameStep}
            onChapterStep={chapterStep}
            onRate={applyRate}
            onPreservePitch={(value) => {
              updatePlaybackSettings({ preservePitch: value });
              if (videoRef.current) videoRef.current.preservesPitch = value;
            }}
            onAbCycle={() =>
              setAbLoop((prior) => cycleAbLoop(prior, videoRef.current?.currentTime ?? 0))
            }
            onAbRepeats={(repeats) => setAbLoop((prior) => ({ ...prior, repeatsLeft: repeats }))}
            onGoTo={goTo}
            onTimeModeCycle={() => setTimeMode((prior) => nextTimeDisplayMode(prior))}
            onShowMs={(value) => updatePlaybackSettings({ showMs: value })}
            onJumps={(jumps) => updatePlaybackSettings({ jumps })}
            onEndBehaviour={(value) => updatePlaybackSettings({ endBehaviour: value })}
            onOsdEnabled={(value) => updatePlaybackSettings({ osdEnabled: value })}
            onAudioDelay={(ms) => {
              const next = clampDelayMs(ms);
              if (next === options.audioDelayMs) return;
              saveFilePrefs({ audioDelayMs: next });
              showOsd(`Audio delay ${next} ms`);
              reopen({ ...options, audioDelayMs: next });
            }}
            onSubtitleDelay={(ms) => {
              const next = clampDelayMs(ms);
              setSubtitleDelayMs(next);
              saveFilePrefs({ subtitleDelayMs: next });
              applySubtitleSync(next, subtitleFps.from, subtitleFps.to);
            }}
            onSubtitleFps={(from, to) => {
              setSubtitleFps({ from, to });
              saveFilePrefs({ subtitleFpsFrom: from ?? undefined, subtitleFpsTo: to ?? undefined });
              applySubtitleSync(subtitleDelayMs, from, to);
            }}
            onVideoHidden={setVideoHidden}
          />
        ) : null}
        {opened && statusReadoutSetting !== false ? (
          <p role="status" className="bg-background px-3 pb-1 text-xs text-muted-foreground">
            {formatVideoStatus(
              {
                codec: opened.pipeline,
                bufferedSec: buffered.length
                  ? Math.max(...buffered.map((range) => range.endSec - position))
                  : null,
                rate,
                buffering,
              },
              undefined,
            )}
          </p>
        ) : null}
        {error && opened ? (
          <p className="bg-background px-3 pb-2 text-sm text-destructive">{error}</p>
        ) : null}
      </div>
    </div>
  );
}
