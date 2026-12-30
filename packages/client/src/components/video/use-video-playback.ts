import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { clampRate } from '@/lib/clamp-rate';
import { clampSeek } from '@/lib/clamp-seek';
import { decideEndAction } from '@/lib/decide-end-action';
import { formatPlaybackTime } from '@/lib/format-playback-time';
import { frameStepTarget } from '@/lib/frame-step-target';
import { getSettingsValues } from '@/lib/get-settings-values';
import { jumpTarget } from '@/lib/jump-target';
import { mediaSessionMetadata } from '@/lib/media-session-metadata';
import { mediaSessionPosition } from '@/lib/media-session-position';
import { normalizeJumps } from '@/lib/normalize-jumps';
import { parseGoToTime } from '@/lib/parse-go-to-time';
import { parsePlaybackPrefs } from '@/lib/parse-playback-prefs';
import { resyncCueTime } from '@/lib/resync-cue-time';
import {
  type AbLoop,
  type BufferedRange,
  EMPTY_AB_LOOP,
  type EndBehaviour,
  type JumpConfig,
  type OsdState,
  type TimeDisplayMode,
} from '@/lib/video-playback';
import { chapterStepTarget } from '@/lib/video-playback-chapter-step-target';
import { withFilePrefs } from '@/lib/with-file-prefs';

/**
 * Playback-controls state + gestures for the Video panel (slice 9):
 * rate/volume/A-B loop/OSD/sync delays/per-file prefs and
 * OS media-session handlers. Extracted from VideoPanel (god-file rule);
 * pure decisions live in packages/client/src/lib/video-playback.ts.
 */
export interface VideoPlaybackParams {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  openedTitle: string | null;
  playing: boolean;
  position: number;
  openedFps: number | null;
  chapters: Array<{ startSec: number; endSec: number; title: string | null }>;
  duration: number;
  loop: 'off' | 'one' | 'all';
  queueLength: number;
  queueIndex: number;
  playNextRef: React.RefObject<() => void>;
  playPreviousRef: React.RefObject<() => void>;
  destroyEngines: () => Promise<void>;
  setOpened: (value: null) => void;
  setPosition: (value: number) => void;
}

export function useVideoPlayback({
  videoRef,
  containerRef,
  openedTitle,
  playing,
  position,
  openedFps,
  chapters,
  duration,
  loop,
  queueLength,
  queueIndex,
  playNextRef,
  playPreviousRef,
  destroyEngines,
  setOpened,
  setPosition,
}: VideoPlaybackParams) {
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [abLoop, setAbLoop] = useState<AbLoop>(EMPTY_AB_LOOP);
  const [timeMode, setTimeMode] = useState<TimeDisplayMode>('elapsed');
  const [buffering, setBuffering] = useState(false);
  const [buffered, setBuffered] = useState<BufferedRange[]>([]);
  const [osd, setOsd] = useState<OsdState | null>(null);
  const [subtitleDelayMs, setSubtitleDelayMs] = useState(0);
  const [subtitleFps, setSubtitleFps] = useState<{ from: number | null; to: number | null }>({
    from: null,
    to: null,
  });
  const [videoHidden, setVideoHidden] = useState(false);
  const [playbackSettings, setPlaybackSettings] = useState(() => {
    try {
      const raw = JSON.parse(readScopedMirror('dockflow.video.playback') ?? '{}') as {
        jumps?: Partial<JumpConfig>;
        endBehaviour?: EndBehaviour;
        osdEnabled?: boolean;
        showMs?: boolean;
        preservePitch?: boolean;
      };
      return {
        jumps: normalizeJumps(raw.jumps),
        endBehaviour: raw.endBehaviour ?? ('next' as EndBehaviour),
        // video.osdEnabled seeds OSD until toggled in the panel.
        osdEnabled: raw.osdEnabled ?? getSettingsValues()['video.osdEnabled'] !== false,
        showMs: raw.showMs ?? false,
        preservePitch: raw.preservePitch ?? true,
      };
    } catch {
      return {
        jumps: normalizeJumps(null),
        endBehaviour: 'next' as EndBehaviour,
        osdEnabled: true,
        showMs: false,
        preservePitch: true,
      };
    }
  });
  const sourceRef = useRef<{ source: string; isManifest: boolean } | null>(null);
  const retryAttemptRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cueOriginalsRef = useRef(new WeakMap<object, [number, number]>());
  const prefsKeyRef = useRef('');

  const showOsd = useCallback(
    (text: string) => {
      if (!playbackSettings.osdEnabled) return;
      setOsd({ text, shownAtMs: Date.now(), durationMs: 1800 });
    },
    [playbackSettings.osdEnabled],
  );
  const updatePlaybackSettings = useCallback((patch: Partial<typeof playbackSettings>) => {
    setPlaybackSettings((prior) => {
      const next = { ...prior, ...patch, jumps: normalizeJumps(patch.jumps ?? prior.jumps) };
      writeScopedMirror('dockflow.video.playback', JSON.stringify(next));
      return next;
    });
  }, []);
  const saveFilePrefs = useCallback((patch: Parameters<typeof withFilePrefs>[2]) => {
    const key = prefsKeyRef.current;
    if (!key) return;
    const store = parsePlaybackPrefs(readScopedMirror('dockflow.video.filePrefs'));
    writeScopedMirror('dockflow.video.filePrefs', JSON.stringify(withFilePrefs(store, key, patch)));
  }, []);
  const applySubtitleSync = useCallback(
    (delayMs: number, fpsFrom: number | null, fpsTo: number | null) => {
      const video = videoRef.current;
      if (!video) return;
      for (const track of Array.from(video.textTracks)) {
        if (!track.cues) continue;
        for (const cue of Array.from(track.cues)) {
          const original =
            cueOriginalsRef.current.get(cue) ?? ([cue.startTime, cue.endTime] as [number, number]);
          cueOriginalsRef.current.set(cue, original);
          cue.startTime = resyncCueTime(original[0], delayMs, fpsFrom, fpsTo);
          cue.endTime = Math.max(
            cue.startTime + 0.01,
            resyncCueTime(original[1], delayMs, fpsFrom, fpsTo),
          );
        }
      }
    },
    [videoRef.current],
  );

  const seekTo = useCallback(
    (sec: number) => {
      const video = videoRef.current;
      if (!video) return;
      const target = clampSeek(sec, video.duration || duration);
      video.currentTime = target;
      setPosition(target);
      showOsd(formatPlaybackTime(target));
    },
    [duration, showOsd, setPosition, videoRef.current],
  );
  const jump = useCallback(
    (deltaSec: number) => {
      const video = videoRef.current;
      if (video) seekTo(jumpTarget(video.currentTime, deltaSec, video.duration || duration));
    },
    [duration, seekTo, videoRef.current],
  );
  const applyRate = useCallback(
    (value: number) => {
      const next = clampRate(value);
      setRate(next);
      if (videoRef.current) {
        videoRef.current.playbackRate = next;
        videoRef.current.preservesPitch = playbackSettings.preservePitch;
      }
      saveFilePrefs({ rate: next });
      showOsd(`${next}×`);
    },
    [playbackSettings.preservePitch, saveFilePrefs, showOsd, videoRef.current],
  );
  const applyVolume = useCallback(
    (value: number) => {
      const next = Math.min(1, Math.max(0, value));
      setVolume(next);
      setMuted(next === 0);
      if (videoRef.current) {
        videoRef.current.volume = next;
        videoRef.current.muted = next === 0;
      }
      saveFilePrefs({ volume: next, muted: next === 0 });
      showOsd(`Volume ${Math.round(next * 100)}%`);
    },
    [saveFilePrefs, showOsd, videoRef.current],
  );
  const frameStep = useCallback(
    (direction: 1 | -1) => {
      const video = videoRef.current;
      if (!video) return;
      video.pause();
      seekTo(frameStepTarget(video.currentTime, openedFps, direction, video.duration || duration));
    },
    [duration, openedFps, seekTo, videoRef.current],
  );
  const chapterStep = useCallback(
    (direction: 1 | -1) => {
      const video = videoRef.current;
      if (!video) return;
      const target = chapterStepTarget(video.currentTime, chapters, direction);
      if (target !== null) seekTo(target);
      else if (direction > 0) playNextRef.current();
      else playPreviousRef.current();
    },
    [chapters, playNextRef, playPreviousRef, seekTo, videoRef.current],
  );
  const goTo = useCallback(
    (text: string) => {
      const target = parseGoToTime(text, duration, chapters);
      if (target === null) return false;
      seekTo(target);
      return true;
    },
    [chapters, duration, seekTo],
  );
  const handleEnded = useCallback(() => {
    const action = decideEndAction({
      behaviour: playbackSettings.endBehaviour,
      loop,
      hasNext: queueIndex >= 0 && queueIndex < queueLength - 1,
    });
    if (action === 'restart') {
      seekTo(0);
      void videoRef.current?.play().catch((error) => {
        ignoreCaughtError(
          'restart video playback',
          error,
          'playback can be interrupted by a pause or source change',
        );
      });
    } else if (action === 'next') playNextRef.current();
    else if (action === 'library') {
      setOpened(null);
      fireAndForget('destroy video playback engines', destroyEngines());
    } else if (action === 'stop') videoRef.current?.pause();
  }, [
    destroyEngines,
    loop,
    playbackSettings.endBehaviour,
    queueIndex,
    seekTo,
    setOpened,
    videoRef.current?.play,
    queueLength,
    videoRef.current?.pause,
    playNextRef.current,
  ]);

  const toggle = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch((error) => {
        ignoreCaughtError(
          'play video',
          error,
          'playback can be interrupted by a pause or source change',
        );
      });
      showOsd('Play');
    } else {
      video.pause();
      showOsd('Pause');
    }
  }, [showOsd, videoRef.current]);

  // OS media keys + lock-screen metadata.
  useEffect(() => {
    if (!openedTitle || !('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata(
      mediaSessionMetadata({ title: openedTitle }),
    );
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', () => void videoRef.current?.play()],
      ['pause', () => videoRef.current?.pause()],
      ['stop', () => videoRef.current?.pause()],
      ['seekbackward', (details) => jump(-(details.seekOffset ?? playbackSettings.jumps.shortSec))],
      ['seekforward', (details) => jump(details.seekOffset ?? playbackSettings.jumps.shortSec)],
      [
        'seekto',
        (details) => {
          if (details.seekTime !== undefined) seekTo(details.seekTime);
        },
      ],
      ['nexttrack', () => playNextRef.current()],
      ['previoustrack', () => playPreviousRef.current()],
    ];
    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        /* unsupported action */
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          navigator.mediaSession.setActionHandler(action, null);
        } catch {
          /* unsupported */
        }
      }
    };
  }, [
    jump,
    openedTitle,
    playNextRef,
    playPreviousRef,
    playbackSettings.jumps.shortSec,
    seekTo,
    videoRef.current?.play,
    videoRef.current?.pause,
  ]);

  // Lock-screen / OS transport state (§25 Media Session completion).
  const positionSecond = Math.floor(position);
  useEffect(() => {
    if (!openedTitle || !('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    const state = mediaSessionPosition({ duration, position: positionSecond, rate });
    if (state && 'setPositionState' in navigator.mediaSession) {
      try {
        navigator.mediaSession.setPositionState(state);
      } catch {
        /* position state unsupported */
      }
    }
  }, [duration, openedTitle, playing, positionSecond, rate]);

  return {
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
  };
}
