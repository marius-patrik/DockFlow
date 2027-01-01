/** Video panel snapshot, display/audio and control actions (split from ../VideoPanel.tsx). */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useCallback, useEffect } from 'react';
import { toast } from '@/components/ui/toast';
import { buildVideoToolbarContributions } from '@/components/video/build-video-toolbar-contributions';
import type {
  SnapshotPreview,
  SnapshotRequestInput,
} from '@/components/video/VideoSnapshotSection';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { blobToDataUrl, recordClipboard } from '@/lib/clipboard';
import { cycleAbLoop } from '@/lib/cycle-ab-loop';
import { describeSnapshot } from '@/lib/describe-snapshot';
import { getSettingsValues } from '@/lib/get-settings-values';
import { openPanel } from '@/lib/layout';
import { storeAudioPrefs } from '@/lib/store-audio-prefs';
import { storeDisplayPrefs } from '@/lib/store-display-prefs';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import type { AudioClientPrefs, AudioEffectsState } from '@/lib/video-audio';
import type { DeinterlaceMode, DisplayState, EffectsState } from '@/lib/video-display';
import type { RemoteCommand } from '@/lib/video-extensions';
import {
  deriveVideoPreferenceEffects,
  videoPreferencesFromSettings,
} from '@/lib/video-preferences';
import type { FrameExtractionMode } from '@/lib/video-snapshot';
import {
  type SubtitlePreferences,
  type SubtitleStyle,
  subtitleCueCss,
} from '@/lib/video-subtitles';
import type { SubtitleTrack, VideoOptionsState } from './shared';
import type { VideoPanelCore } from './use-video-panel-core';
import type { VideoPanelOpen } from './use-video-panel-open';

export function useVideoPanelControls(ctx: VideoPanelCore & VideoPanelOpen) {
  const {
    videoRef,
    containerRef,
    playerRef,
    currentPath,
    opened,
    playing,
    position,
    duration,
    subtitleIndex,
    secondarySubtitleIndex,
    subtitleStyle,
    setSubtitleStyle,
    setSubtitlePrefs,
    options,
    setOptions,
    quality,
    setQuality,
    queue,
    setLoop,
    setShuffle,
    externalVttUrl,
    setDisplayPrefs,
    setAudioPrefs,
    setAudioClientPrefs,
    volume,
    muted,
    rate,
    abLoop,
    setAbLoop,
    playbackSettings,
    updatePlaybackSettings,
    showOsd,
    seekTo,
    jump,
    applyRate,
    applyVolume,
    frameStep,
    toggle,
    stateMutation,
    snapshotMutation,
    frameExtractionMutation,
    setLastSnapshot,
    setSnapshotFrames,
    destroyEngines,
    openPath,
    playNext,
    playPrevious,
    stop,
    applySubtitleSelection,
    selectSubtitleRef,
  } = ctx;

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
  }, [opened?.id, stateMutation, videoRef.current]);

  useEffect(() => () => void destroyEngines(), [destroyEngines]);

  const reopen = useCallback(
    (next: VideoOptionsState) => {
      fireAndForget(
        'open video path',
        openPath(next, videoRef.current?.currentTime ?? 0, undefined, undefined, false),
      );
    },
    [openPath, videoRef.current?.currentTime],
  );
  const snapshotRequest = useCallback(
    (input?: SnapshotRequestInput) => {
      const effects = deriveVideoPreferenceEffects(
        videoPreferencesFromSettings(getSettingsValues()),
      );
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
    },
    [videoRef.current],
  );
  const showSnapshotPreview = useCallback(
    (preview: SnapshotPreview) => {
      setLastSnapshot(preview);
      toast.successCopy(
        {
          done: 'Snapshot saved',
          detail: preview.savedPath
            ? `${preview.description} · ${preview.savedPath}`
            : preview.description,
        },
        preview.savedPath
          ? { label: 'Reveal snapshot', onClick: () => openPanel('files') }
          : {
              label: 'Open snapshot',
              onClick: () => window.open(preview.url, '_blank', 'noopener'),
            },
      );
    },
    [setLastSnapshot],
  );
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
      videoRef.current?.currentTime,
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
      } catch (error) {
        ignoreCaughtError(
          'copy video snapshot',
          error,
          'a denied clipboard write leaves the preview as the record',
        );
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
      videoRef.current?.currentTime,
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
      videoRef.current?.currentTime,
      setSnapshotFrames,
    ],
  );
  const setQualityHeight = useCallback(
    (height: number | null) => {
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
    },
    [playerRef.current, setQuality],
  );

  const updateSubtitleStyle = useCallback(
    (next: SubtitleStyle) => {
      setSubtitleStyle(next);
      writeScopedMirror('dockflow.video.subtitleStyle', JSON.stringify(next));
    },
    [setSubtitleStyle],
  );
  const updateSubtitlePrefs = useCallback(
    (next: SubtitlePreferences) => {
      setSubtitlePrefs(next);
      writeScopedMirror('dockflow.video.subtitlePrefs', JSON.stringify(next));
    },
    [setSubtitlePrefs],
  );
  // Text-subtitle styling + bottom safe-area offset via ::cue + cue line.
  useEffect(() => {
    void [opened, externalVttUrl]; // trigger only: re-apply when tracks change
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
  }, [subtitleStyle, opened, externalVttUrl, videoRef.current]);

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
      onPip: () =>
        fireAndForget(
          'request picture-in-picture',
          videoRef.current && videoRef.current.readyState >= 1
            ? videoRef.current.requestPictureInPicture()
            : undefined,
        ),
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
        writeScopedMirror('dockflow.video.displayPrefs', JSON.stringify(next));
        return next;
      });
    },
    [currentPath, setDisplayPrefs],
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
    [persistDisplayValue, showOsd, setOptions],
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
        writeScopedMirror('dockflow.video.audioPrefs', JSON.stringify(next));
        return next;
      });
      showOsd(audio.bypassAll ? 'Audio effects bypassed' : 'Audio chain applied');
      reopen({ ...options, audio });
    },
    [currentPath, options, reopen, showOsd, setAudioPrefs],
  );
  const updateAudioClientPrefs = useCallback(
    (prefs: AudioClientPrefs) => {
      setAudioClientPrefs(prefs);
      writeScopedMirror('dockflow.video.audioClientPrefs', JSON.stringify(prefs));
    },
    [setAudioClientPrefs],
  );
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
          fireAndForget('take video snapshot', takeSnapshot());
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
      setShuffle,
      setLoop,
      containerRef.current?.requestFullscreen,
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
    [
      applyRate,
      applyVolume,
      runControlAction,
      seekTo,
      videoRef.current?.play,
      videoRef.current?.pause,
    ],
  );

  return {
    selectSubtitle,
    selectSecondarySubtitle,
    selectSubtitleRef,
    reopen,
    snapshotRequest,
    showSnapshotPreview,
    takeSnapshot,
    copyFrame,
    extractFrames,
    setQualityHeight,
    updateSubtitleStyle,
    updateSubtitlePrefs,
    persistDisplayValue,
    updateDisplay,
    applyEffects,
    applyAudio,
    updateAudioClientPrefs,
    runControlAction,
    runRemoteCommand,
  };
}

export type VideoPanelControls = ReturnType<typeof useVideoPanelControls>;
