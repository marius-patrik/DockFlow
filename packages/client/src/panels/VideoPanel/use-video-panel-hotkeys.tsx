/** Video panel hotkeys, omnibar, window and ambient effects (split from ../VideoPanel.tsx). */

import { Clapperboard } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { useVideoWindow } from '@/components/video/use-video-window';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { clampDelayMs } from '@/lib/clamp-delay-ms';
import { cycleAbLoop } from '@/lib/cycle-ab-loop';
import { cycleAspect } from '@/lib/cycle-aspect';
import { cycleCrop } from '@/lib/cycle-crop';
import { cycleTrackIndex } from '@/lib/cycle-track-index';
import { getSettingsValues } from '@/lib/get-settings-values';
import { closePanelById } from '@/lib/layout/close-panel-by-id';
import { errorReason } from '@/lib/microcopy/error-reason';
import { nextTimeDisplayMode } from '@/lib/next-time-display-mode';
import { nextZoom } from '@/lib/next-zoom';
import { parseVideoOmnibarCommand } from '@/lib/parse-video-omnibar-command';
import { percentSeekTarget } from '@/lib/percent-seek-target';
import { presetRate } from '@/lib/preset-rate';
import { registerCommand } from '@/lib/register-command';
import { runCommandById } from '@/lib/run-command-by-id';
import { stepRate } from '@/lib/step-rate';
import { stepVolume } from '@/lib/step-volume';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useSetting } from '@/lib/use-setting';
import { DEINTERLACE_MODES, FIT_MODES } from '@/lib/video-display';
import { VIDEO_CONTROL_ACTIONS } from '@/lib/video-extensions';
import { VIDEO_HOTKEY_WHEN, VIDEO_HOTKEYS } from '@/lib/video-hotkeys';
import {
  VIDEO_MENU_ITEMS,
  VIDEO_MENU_REVEAL_EVENT,
  type VideoMenuItem,
  videoMenuCommandPlan,
} from '@/lib/video-menus';
import type { VideoPanelControls } from './use-video-panel-controls';
import type { VideoPanelCore } from './use-video-panel-core';
import type { VideoPanelOpen } from './use-video-panel-open';

export function useVideoPanelHotkeys(ctx: VideoPanelCore & VideoPanelOpen & VideoPanelControls) {
  const { t } = useTranslation();
  const {
    videoRef,
    containerRef,
    currentPath,
    opened,
    playing,
    position,
    duration,
    ambient,
    setAmbientColour,
    subtitleIndex,
    options,
    windowPrefs,
    setWindowPrefs,
    volume,
    rate,
    setAbLoop,
    setTimeMode,
    subtitleDelayMs,
    setSubtitleDelayMs,
    subtitleFps,
    playbackSettings,
    showOsd,
    saveFilePrefs,
    applySubtitleSync,
    seekTo,
    jump,
    applyRate,
    applyVolume,
    frameStep,
    bookmarkMutation,
    handlePastedText,
    selectSubtitle,
    reopen,
    updateDisplay,
    runControlAction,
  } = ctx;

  // §27 VLC hotkeys: one dispatcher behind the rebindable catalogue
  // (packages/client/src/lib/video-hotkeys.ts), gated to the active Video panel.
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
          fireAndForget('select video subtitle', selectSubtitle(track));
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
                onError: (bookmarkError) =>
                  toast.errorCopy({
                    what: t('errorCopy.bookmarkWhat'),
                    why: errorReason(bookmarkError),
                    action: t('errorCopy.bookmarkAction'),
                    preserved: t('errorCopy.bookmarkPreserved'),
                  }),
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
      t,
      updateDisplay,
      volume,
      videoRef.current?.currentTime,
    ],
  );
  // Register the whole fixed catalogue in one effect (the CAD panel
  // pattern): hooks cannot run in a loop, and the handler ref keeps
  // the dispatcher closure fresh without re-registering.
  const runHotkeyActionRef = useRef(runHotkeyAction);
  runHotkeyActionRef.current = runHotkeyAction;
  // Menu commands (#1819, video.md §33): every VLC menu item is a real
  // command — palette, omnibar and rebindable keybinding. Items whose
  // command already exists as a hotkey keep that registration; the
  // other fifty register here with no default binding. Running one
  // runs its dispatcher action, reveals its sidebar section, or
  // closes the panel (Media → Close video panel).
  const runMenuItem = useCallback(
    (menuItem: VideoMenuItem) => {
      const plan = videoMenuCommandPlan(menuItem);
      if (plan.kind === 'action') runHotkeyAction(plan.action);
      else if (plan.kind === 'close') closePanelById('video');
      else {
        window.dispatchEvent(
          new CustomEvent(VIDEO_MENU_REVEAL_EVENT, { detail: { section: plan.section } }),
        );
      }
    },
    [runHotkeyAction],
  );
  const runMenuItemRef = useRef(runMenuItem);
  runMenuItemRef.current = runMenuItem;
  useEffect(() => {
    const hotkeyIds = new Set(VIDEO_HOTKEYS.map((hotkey) => hotkey.commandId));
    const disposers = [
      ...VIDEO_HOTKEYS.map((hotkey) =>
        registerCommand({
          id: hotkey.commandId,
          label: `Video: ${hotkey.label}`,
          category: 'Video',
          defaultBinding: hotkey.defaultBinding,
          whenClause: VIDEO_HOTKEY_WHEN,
          handler: () => runHotkeyActionRef.current(hotkey.action),
        }),
      ),
      ...VIDEO_MENU_ITEMS.filter((menuItem) => !hotkeyIds.has(menuItem.commandId)).map((menuItem) =>
        registerCommand({
          id: menuItem.commandId,
          label: `Video: ${menuItem.label}`,
          category: 'Video',
          defaultBinding: '',
          whenClause: VIDEO_HOTKEY_WHEN,
          handler: () => runMenuItemRef.current(menuItem),
        }),
      ),
    ];
    return () => {
      for (const dispose of disposers) dispose();
    };
  }, []);
  useOmnibarContribution('video', {
    placeholder: 'Video command (play, seek +30, volume 50, rate 1.5) or stream URL',
    modeLabel: 'Video',
    icon: Clapperboard,
    suggestions: (query) => [
      ...VIDEO_CONTROL_ACTIONS.filter((action) =>
        action.label.toLowerCase().includes(query.trim().toLowerCase()),
      ).map((action) => ({
        id: action.id,
        label: action.label,
        description: action.commandId,
        icon: Clapperboard,
        onSelect: () => runControlAction(action.id),
      })),
      // Every menu item is an omnibar command too (§33): selecting it
      // runs the same registered command the menu row runs.
      ...VIDEO_MENU_ITEMS.filter((menuItem) =>
        `${menuItem.menu} ${menuItem.label} ${menuItem.commandId}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ).map((menuItem) => ({
        id: menuItem.commandId,
        label: menuItem.label,
        description: menuItem.commandId,
        icon: Clapperboard,
        onSelect: () => runCommandById(menuItem.commandId),
      })),
    ],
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
        writeScopedMirror('dockflow.video.windowPrefs', JSON.stringify(next));
        return next;
      });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [setWindowPrefs]);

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
  }, [ambient, videoRef.current, setAmbientColour]);

  return {
    runHotkeyAction,
    viewModeSetting,
    statusReadoutSetting,
    reducedMotionSetting,
    highContrastSetting,
    colourBlindSafeSetting,
    doubleClickSetting,
    playlistInSidebar,
    canVisualise,
    isFullscreen,
    controlsVisible,
    touchBrightness,
    onMouseMoveControls,
    toggleFullscreen,
    updateWindowPrefs,
    touchHandlers,
  };
}
