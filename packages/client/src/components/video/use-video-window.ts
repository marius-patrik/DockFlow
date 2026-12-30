import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { cycleAspect } from '@/lib/cycle-aspect';
import { cycleCrop } from '@/lib/cycle-crop';
import { doubleTapSeekSeconds } from '@/lib/double-tap-seek-seconds';
import { stepZoom } from '@/lib/step-zoom';
import { swipeAction } from '@/lib/swipe-action';
import type { DisplayState, WindowPrefs } from '@/lib/video-display';

/**
 * Video slice 11 window behaviour (parity §9): fullscreen state +
 * toggle, controls/cursor auto-hide, screen wake lock while playing,
 * pause-when-hidden vs background playback, tab title, VLC display
 * hotkeys (A aspect / C crop / Z zoom / O minimal) and touch controls
 * (double-tap seek, swipe volume/brightness/scrub, pinch zoom).
 */
export function useVideoWindow({
  openedTitle,
  playing,
  windowPrefs,
  setWindowPrefs,
  display,
  updateDisplay,
  containerRef,
  videoRef,
  jump,
  applyVolume,
  volume,
}: {
  openedTitle: string | null;
  playing: boolean;
  windowPrefs: WindowPrefs;
  setWindowPrefs: (prefs: WindowPrefs) => void;
  display: DisplayState;
  updateDisplay: (display: DisplayState) => void;
  containerRef: RefObject<HTMLDivElement | null>;
  videoRef: RefObject<HTMLVideoElement | null>;
  jump: (deltaSec: number) => void;
  applyVolume: (volume: number) => void;
  volume: number;
}) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [touchBrightness, setTouchBrightness] = useState(1);
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchRef = useRef<{ x: number; y: number; lastTap: number } | null>(null);
  const pinchRef = useRef<number | null>(null);
  const wasPlayingBeforeHiddenRef = useRef(false);

  const updateWindowPrefs = useCallback(
    (prefs: WindowPrefs) => {
      setWindowPrefs(prefs);
      writeScopedMirror('dockflow.video.windowPrefs', JSON.stringify(prefs));
    },
    [setWindowPrefs],
  );
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void containerRef.current?.requestFullscreen();
  }, [containerRef]);
  const onMouseMoveControls = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = setTimeout(() => setControlsVisible(false), 3000);
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  useEffect(() => {
    if (!windowPrefs.wakeLock || !playing || !('wakeLock' in navigator)) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    void navigator.wakeLock
      .request('screen')
      .then((lock) => {
        if (cancelled)
          void lock.release().catch((error) => {
            ignoreCaughtError(
              'release video wake lock',
              error,
              'the lock may already have been released',
            );
          });
        else sentinel = lock;
      })
      .catch((error) => {
        ignoreCaughtError(
          'acquire video wake lock',
          error,
          'wake lock can be denied or unsupported; playback continues without it',
        );
      });
    return () => {
      cancelled = true;
      void sentinel?.release().catch((error) => {
        ignoreCaughtError(
          'release video wake lock',
          error,
          'the lock may already have been released',
        );
      });
    };
  }, [playing, windowPrefs.wakeLock]);
  useEffect(() => {
    const onVisibility = () => {
      const video = videoRef.current;
      if (!video) return;
      if (document.hidden && windowPrefs.pauseWhenHidden && !windowPrefs.backgroundPlayback) {
        wasPlayingBeforeHiddenRef.current = !video.paused;
        video.pause();
      } else if (!document.hidden && wasPlayingBeforeHiddenRef.current) {
        wasPlayingBeforeHiddenRef.current = false;
        void video.play().catch((error) => {
          ignoreCaughtError(
            'resume video playback',
            error,
            'playback can be interrupted by a pause or source change',
          );
        });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [videoRef, windowPrefs.backgroundPlayback, windowPrefs.pauseWhenHidden]);
  useEffect(() => {
    if (!openedTitle) return;
    const previous = document.title;
    document.title = `${playing ? '▶' : '❚❚'} ${openedTitle} — Dockflow Video`;
    return () => {
      document.title = previous;
    };
  }, [openedTitle, playing]);
  useEffect(() => {
    if (!openedTitle) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      )
        return;
      const key = event.key.toLowerCase();
      if (key === 'a') updateDisplay(cycleAspect(display));
      else if (key === 'c') updateDisplay(cycleCrop(display));
      else if (key === 'z') updateDisplay(stepZoom(display, event.shiftKey ? -1 : 1));
      else if (key === 'o') updateWindowPrefs({ ...windowPrefs, minimal: !windowPrefs.minimal });
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [display, openedTitle, updateDisplay, updateWindowPrefs, windowPrefs]);

  const touchHandlers = {
    onTouchStart: (event: React.TouchEvent<HTMLVideoElement>) => {
      const touch = event.touches[0];
      if (event.touches.length === 2 && event.touches[0] && event.touches[1]) {
        const [a, b] = [event.touches[0], event.touches[1]];
        pinchRef.current = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      } else if (touch) {
        touchRef.current = {
          x: touch.clientX,
          y: touch.clientY,
          lastTap: touchRef.current?.lastTap ?? 0,
        };
      }
    },
    onTouchMove: (event: React.TouchEvent<HTMLVideoElement>) => {
      if (event.touches.length === 2 && pinchRef.current && event.touches[0] && event.touches[1]) {
        const [a, b] = [event.touches[0], event.touches[1]];
        const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        const ratio = distance / pinchRef.current;
        if (Math.abs(ratio - 1) > 0.15) {
          updateDisplay({
            ...display,
            zoom: Math.min(8, Math.max(0.25, display.zoom * ratio)),
          });
          pinchRef.current = distance;
        }
      }
    },
    onTouchEnd: (event: React.TouchEvent<HTMLVideoElement>) => {
      const start = touchRef.current;
      const touch = event.changedTouches[0];
      pinchRef.current = null;
      if (!start || !touch) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const xFraction = (touch.clientX - rect.left) / Math.max(1, rect.width);
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const now = Date.now();
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
        if (now - start.lastTap < 350) {
          const seek = doubleTapSeekSeconds(xFraction);
          if (seek !== 0) jump(seek);
          touchRef.current = null;
        } else {
          touchRef.current = { ...start, lastTap: now };
        }
        return;
      }
      const action = swipeAction(dx, dy, xFraction);
      if (action.kind === 'volume') applyVolume(Math.min(1, Math.max(0, volume + action.delta)));
      else if (action.kind === 'brightness')
        setTouchBrightness((prior) => Math.min(2, Math.max(0.2, prior + action.delta)));
      else if (action.kind === 'scrub') jump(action.delta);
      touchRef.current = null;
    },
  };

  return {
    isFullscreen,
    controlsVisible,
    touchBrightness,
    onMouseMoveControls,
    toggleFullscreen,
    updateWindowPrefs,
    touchHandlers,
  };
}
