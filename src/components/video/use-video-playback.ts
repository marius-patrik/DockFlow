import { useCallback, useEffect, useRef, useState } from 'react';
import { mediaSessionMetadata, mediaSessionPosition } from '@/lib/video-extensions';
import {
  type AbLoop,
  type BufferedRange,
  chapterStepTarget,
  clampRate,
  clampSeek,
  cycleAbLoop,
  decideEndAction,
  EMPTY_AB_LOOP,
  type EndBehaviour,
  formatPlaybackTime,
  frameStepTarget,
  type JumpConfig,
  jumpTarget,
  normalizeJumps,
  type OsdState,
  parseGoToTime,
  parsePlaybackPrefs,
  presetRate,
  resyncCueTime,
  stepRate,
  stepVolume,
  type TimeDisplayMode,
  withFilePrefs,
} from '@/lib/video-playback';

/**
 * Playback-controls state + gestures for the Video panel (slice 9):
 * rate/volume/A-B loop/OSD/sync delays/per-file prefs, VLC hotkeys and
 * OS media-session handlers. Extracted from VideoPanel (god-file rule);
 * pure decisions live in src/lib/video-playback.ts.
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
      const raw = JSON.parse(localStorage.getItem('dockflow.video.playback') ?? '{}') as {
        jumps?: Partial<JumpConfig>;
        endBehaviour?: EndBehaviour;
        osdEnabled?: boolean;
        showMs?: boolean;
        preservePitch?: boolean;
      };
      return {
        jumps: normalizeJumps(raw.jumps),
        endBehaviour: raw.endBehaviour ?? ('next' as EndBehaviour),
        osdEnabled: raw.osdEnabled ?? true,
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
      localStorage.setItem('dockflow.video.playback', JSON.stringify(next));
      return next;
    });
  }, []);
  const saveFilePrefs = useCallback((patch: Parameters<typeof withFilePrefs>[2]) => {
    const key = prefsKeyRef.current;
    if (!key) return;
    const store = parsePlaybackPrefs(localStorage.getItem('dockflow.video.filePrefs'));
    localStorage.setItem(
      'dockflow.video.filePrefs',
      JSON.stringify(withFilePrefs(store, key, patch)),
    );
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
      void videoRef.current?.play();
    } else if (action === 'next') playNextRef.current();
    else if (action === 'library') {
      setOpened(null);
      void destroyEngines();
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
      void video.play();
      showOsd('Play');
    } else {
      video.pause();
      showOsd('Pause');
    }
  }, [showOsd, videoRef.current]);

  // VLC-style hotkeys while the panel exists; text fields keep typing.
  useEffect(() => {
    if (!openedTitle) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      )
        return;
      const key = event.key.toLowerCase();
      const handled = () => event.preventDefault();
      if (key === ' ' || key === 'k') {
        handled();
        toggle();
      } else if (key === 'j') {
        handled();
        jump(event.shiftKey ? -playbackSettings.jumps.longSec : -playbackSettings.jumps.shortSec);
      } else if (key === 'l' && event.shiftKey) {
        handled();
        setAbLoop((prior) => cycleAbLoop(prior, videoRef.current?.currentTime ?? 0));
      } else if (key === 'l') {
        handled();
        jump(playbackSettings.jumps.shortSec);
      } else if (key === 'arrowleft') {
        handled();
        jump(-playbackSettings.jumps.shortSec);
      } else if (key === 'arrowright') {
        handled();
        jump(playbackSettings.jumps.shortSec);
      } else if (key === 'arrowup') {
        handled();
        applyVolume(stepVolume(volume, 1));
      } else if (key === 'arrowdown') {
        handled();
        applyVolume(stepVolume(volume, -1));
      } else if (key === ',') {
        handled();
        frameStep(-1);
      } else if (key === '.') {
        handled();
        frameStep(1);
      } else if (key === '[') {
        handled();
        applyRate(stepRate(rate, -1));
      } else if (key === ']') {
        handled();
        applyRate(stepRate(rate, 1));
      } else if (key === '{') {
        handled();
        applyRate(presetRate(rate, -1));
      } else if (key === '}') {
        handled();
        applyRate(presetRate(rate, 1));
      } else if (key === 'm') {
        handled();
        applyVolume(muted ? volume || 0.5 : 0);
      } else if (key === 'f') {
        handled();
        void containerRef.current?.requestFullscreen();
      } else if (key === 'n') {
        handled();
        playNextRef.current();
      } else if (key === 'p') {
        handled();
        playPreviousRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    applyRate,
    applyVolume,
    frameStep,
    jump,
    muted,
    playbackSettings.jumps,
    rate,
    toggle,
    volume,
    containerRef.current?.requestFullscreen,
    openedTitle,
    videoRef.current?.currentTime,
    playPreviousRef.current,
    playNextRef.current,
  ]);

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
