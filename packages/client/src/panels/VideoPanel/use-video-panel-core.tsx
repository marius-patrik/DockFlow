/** Video panel core state, playback engine and mutations (split from ../VideoPanel.tsx). */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useMutation } from '@tanstack/react-query';
import type JASSUB from 'jassub';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import shaka from 'shaka-player';
import { useVideoPlayback } from '@/components/video/use-video-playback';
import type { SnapshotPreview } from '@/components/video/VideoSnapshotSection';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '@/lib/account-mirror/remove-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { addRecentMedia } from '@/lib/add-recent-media';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { getSettingsValues } from '@/lib/get-settings-values';
import { normalizeOpenWithOptions } from '@/lib/normalize-open-with-options';
import { parseAudioClientPrefs } from '@/lib/parse-audio-client-prefs';
import { parseAudioPrefs } from '@/lib/parse-audio-prefs';
import { parseDisplayPrefs } from '@/lib/parse-display-prefs';
import { parseWindowPrefs } from '@/lib/parse-window-prefs';
import { redactStreamUrl } from '@/lib/redact-stream-url';
import { retryDelayMs } from '@/lib/retry-delay-ms';
import { useTRPC } from '@/lib/trpc';
import type { AudioClientPrefs, AudioEffectsState, AudioPrefs } from '@/lib/video-audio';
import {
  DEINTERLACE_MODES,
  type DeinterlaceMode,
  type DisplayPrefs,
  type WindowPrefs,
} from '@/lib/video-display';
import type { OpenWithOptions, QueueItem, RecentMedia } from '@/lib/video-open';
import {
  deriveVideoPreferenceEffects,
  videoPreferencesFromSettings,
} from '@/lib/video-preferences';
import {
  DEFAULT_SUBTITLE_PREFERENCES,
  DEFAULT_SUBTITLE_STYLE,
  normalizeSubtitleStyle,
  type SubtitlePreferences,
  type SubtitleStyle,
} from '@/lib/video-subtitles';
import {
  DEFAULT_OPTIONS,
  type OpenedVideo,
  type SubtitleTrack,
  type VideoOptionsState,
} from './shared';

export function useVideoPanelCore() {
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
      const stored = readScopedMirror('dockflow.video.subtitleStyle');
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
      const stored = readScopedMirror('dockflow.video.subtitlePrefs');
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
    const stored = readScopedMirror('dockflow.video.skipWatched');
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
      removeScopedMirror('dockflow.video.recent');
      return [];
    }
    try {
      return JSON.parse(readScopedMirror('dockflow.video.recent') ?? '[]') as RecentMedia[];
    } catch (error) {
      ignoreCaughtError(
        'read recent video media',
        error,
        'unreadable stored recents read as empty',
      );
      return [];
    }
  });

  const [displayPrefs, setDisplayPrefs] = useState<DisplayPrefs>(() => {
    const stored = readScopedMirror('dockflow.video.displayPrefs');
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
    const stored = readScopedMirror('dockflow.video.windowPrefs');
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
    const stored = readScopedMirror('dockflow.video.audioPrefs');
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
    parseAudioClientPrefs(readScopedMirror('dockflow.video.audioClientPrefs')),
  );
  const audioClientPrefsRef = useRef(audioClientPrefs);
  audioClientPrefsRef.current = audioClientPrefs;
  const fadeInStartRef = useRef<number | null>(null);
  const preloadedRef = useRef<string>('');

  const playNextRef = useRef<() => void>(() => undefined);
  const selectSubtitleRef = useRef<(track: SubtitleTrack | null) => Promise<void>>(
    async () => undefined,
  );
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
        await jassubRef.current.destroy().catch((error) => {
          ignoreCaughtError(
            'destroy video subtitle engine',
            error,
            'teardown proceeds whether the engine already stopped',
          );
          return undefined;
        });
        jassubRef.current = null;
      }
      if (playerRef.current) {
        await playerRef.current.destroy().catch((error) => {
          ignoreCaughtError(
            'destroy video player engine',
            error,
            'teardown proceeds whether the engine already stopped',
          );
          return undefined;
        });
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
      writeScopedMirror('dockflow.video.recent', JSON.stringify(next));
      return next;
    });
  }, []);
  const updateRecent = useCallback((next: RecentMedia[]) => {
    writeScopedMirror('dockflow.video.recent', JSON.stringify(next));
    setRecent(next);
  }, []);

  const destroyEngines = useCallback(async () => {
    if (jassubRef.current) {
      await jassubRef.current.destroy().catch((error) => {
        ignoreCaughtError(
          'destroy video subtitle engine',
          error,
          'teardown proceeds whether the engine already stopped',
        );
        return undefined;
      });
      jassubRef.current = null;
    }
    if (playerRef.current) {
      await playerRef.current.destroy().catch((error) => {
        ignoreCaughtError(
          'destroy video player engine',
          error,
          'teardown proceeds whether the engine already stopped',
        );
        return undefined;
      });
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
      await video.play().catch((error) => {
        ignoreCaughtError(
          'play video',
          error,
          'a blocked autoplay leaves playback paused for the user',
        );
        return undefined;
      });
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
      fireAndForget(
        'load video source',
        loadSource(last.source, last.isManifest).then(() => {
          if (videoRef.current) {
            videoRef.current.currentTime = resumeAt;
            if (wasPaused) videoRef.current.pause();
          }
          setError(null);
        }),
      );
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

  return {
    t,
    trpc,
    session,
    videoRef,
    containerRef,
    playerRef,
    jassubRef,
    initialEffects,
    path,
    setPath,
    currentPath,
    setCurrentPath,
    url,
    setUrl,
    opened,
    setOpened,
    playing,
    setPlaying,
    position,
    setPosition,
    duration,
    setDuration,
    ambient,
    setAmbient,
    theatre,
    setTheatre,
    ambientColour,
    setAmbientColour,
    subtitleIndex,
    setSubtitleIndex,
    secondarySubtitleIndex,
    setSecondarySubtitleIndex,
    externalLabel,
    setExternalLabel,
    subtitleStyle,
    setSubtitleStyle,
    subtitlePrefs,
    setSubtitlePrefs,
    subtitlePrefsRef,
    selectSubtitleRef,
    subtitleFontsRef,
    error,
    setError,
    options,
    setOptions,
    quality,
    setQuality,
    storyboard,
    setStoryboard,
    queue,
    setQueue,
    queueIndex,
    setQueueIndex,
    loop,
    setLoop,
    shuffle,
    setShuffle,
    skipWatched,
    setSkipWatched,
    openWith,
    setOpenWith,
    externalVttUrl,
    setExternalVttUrl,
    recent,
    setRecent,
    displayPrefs,
    setDisplayPrefs,
    displayPrefsRef,
    windowPrefs,
    setWindowPrefs,
    nativeAspect,
    setNativeAspect,
    audioPrefs,
    setAudioPrefs,
    audioPrefsRef,
    audioClientPrefs,
    setAudioClientPrefs,
    audioClientPrefsRef,
    fadeInStartRef,
    preloadedRef,
    playNextRef,
    playPreviousRef,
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
    openMutation,
    stateMutation,
    closeMutation,
    snapshotMutation,
    frameExtractionMutation,
    lastSnapshot,
    setLastSnapshot,
    snapshotFrames,
    setSnapshotFrames,
    storyboardMutation,
    watchStateMutation,
    networkProbeMutation,
    networkOpenMutation,
    resolveTargetsMutation,
    externalSubtitleMutation,
    bookmarkMutation,
    subtitleAutoLoadMutation,
    recordRecent,
    updateRecent,
    destroyEngines,
    loadSource,
    retryRef,
    scheduleRetry,
  };
}

export type VideoPanelCore = ReturnType<typeof useVideoPanelCore>;
