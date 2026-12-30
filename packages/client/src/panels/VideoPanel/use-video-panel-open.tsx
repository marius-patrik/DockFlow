/** Video panel open/queue/subtitle-selection actions (split from ../VideoPanel.tsx). */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import JASSUB from 'jassub';
import { useCallback } from 'react';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { clampRate } from '@/lib/clamp-rate';
import { classifyPastedSource } from '@/lib/classify-pasted-source';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { enqueueItems } from '@/lib/enqueue-items';
import { getSettingsValues } from '@/lib/get-settings-values';
import { insertPlayNext } from '@/lib/insert-play-next';
import { nextPlayIndex } from '@/lib/next-play-index';
import { parsePlaybackPrefs } from '@/lib/parse-playback-prefs';
import { previousQueueIndex } from '@/lib/previous-queue-index';
import { resolveAudioPrefs } from '@/lib/resolve-audio-prefs';
import { resolveDisplayPrefs } from '@/lib/resolve-display-prefs';
import { shufflePlaylistOrder } from '@/lib/shuffle-playlist-order';
import type { OpenWithOptions, QueueItem } from '@/lib/video-open';
import { EMPTY_AB_LOOP } from '@/lib/video-playback';
import {
  deriveVideoPreferenceEffects,
  videoPreferencesFromSettings,
} from '@/lib/video-preferences';
import { chooseSubtitleTrack } from '@/lib/video-subtitles';
import { clientCapabilities, type SubtitleTrack, type VideoOptionsState } from './shared';
import type { VideoPanelCore } from './use-video-panel-core';

export function useVideoPanelOpen(ctx: VideoPanelCore) {
  const {
    videoRef,
    containerRef,
    jassubRef,
    path,
    setPath,
    setCurrentPath,
    url,
    opened,
    setOpened,
    setSubtitleIndex,
    setSecondarySubtitleIndex,
    setExternalLabel,
    subtitlePrefsRef,
    selectSubtitleRef,
    subtitleFontsRef,
    setError,
    options,
    setOptions,
    setQuality,
    setStoryboard,
    queue,
    setQueue,
    queueIndex,
    setQueueIndex,
    loop,
    setShuffle,
    skipWatched,
    openWith,
    setOpenWith,
    setExternalVttUrl,
    displayPrefsRef,
    audioPrefsRef,
    audioClientPrefsRef,
    fadeInStartRef,
    playNextRef,
    playPreviousRef,
    setVolume,
    setMuted,
    setRate,
    setAbLoop,
    setSubtitleDelayMs,
    setSubtitleFps,
    playbackSettings,
    retryAttemptRef,
    prefsKeyRef,
    showOsd,
    openMutation,
    closeMutation,
    storyboardMutation,
    watchStateMutation,
    networkProbeMutation,
    networkOpenMutation,
    resolveTargetsMutation,
    externalSubtitleMutation,
    subtitleAutoLoadMutation,
    recordRecent,
    destroyEngines,
    loadSource,
  } = ctx;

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
      } else if (usePrefs && resumeAt > 0 && resumeEffects.continuePlayback === 'ask') {
        const position = `${Math.floor(resumeAt / 60)}:${String(Math.floor(resumeAt % 60)).padStart(2, '0')}`;
        if (
          !(await requestConfirm({
            title: i18n.t('confirmDialog.resumeTitle', { position }),
            actionLabel: i18n.t('confirmDialog.resume'),
            cancelLabel: i18n.t('confirmDialog.startOver'),
          }))
        )
          resumeAt = 0;
      }
      const prefs = usePrefs
        ? (parsePlaybackPrefs(readScopedMirror('dockflow.video.filePrefs'))[target] ?? {})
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
          void containerRef.current?.requestFullscreen().catch((error) => {
            ignoreCaughtError(
              'enter video fullscreen',
              error,
              'a denied fullscreen request leaves the panel windowed',
            );
            return undefined;
          });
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
          fireAndForget(
            'open video path',
            openPath(
              { ...effectiveOptions, audioStream: preferredAudio.index },
              resumeAt,
              target,
              withOverride,
              false,
            ),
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
            void sink.setSinkId(audioClientPrefsRef.current.outputDeviceId).catch((error) => {
              ignoreCaughtError(
                'set video audio output device',
                error,
                'an unavailable output device keeps the default sink',
              );
              return undefined;
            });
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
            .catch((error) => {
              ignoreCaughtError(
                'load external subtitle',
                error,
                'the failure is surfaced by the subtitle toast',
              );
              return null;
            });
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
              .catch((error) => {
                ignoreCaughtError(
                  'auto-load subtitle',
                  error,
                  'no auto-loaded subtitle is the handled outcome',
                );
                return null;
              });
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
      audioClientPrefsRef.current.outputDeviceId,
      setError,
      subtitleFontsRef,
      audioPrefsRef.current,
      videoRef.current?.pause,
      setOptions,
      subtitlePrefsRef.current.languages,
      setSubtitleIndex,
      setStoryboard,
      setSecondarySubtitleIndex,
      setQuality,
      setPath,
      setOpened,
      setCurrentPath,
      subtitlePrefsRef.current,
      fadeInStartRef.current,
      displayPrefsRef.current,
      containerRef.current?.requestFullscreen,
      setExternalLabel,
      setExternalVttUrl,
      videoRef.current,
      selectSubtitleRef.current,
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
      videoRef.current,
      setOpened,
      setError,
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
    [openNetworkUrl, openPath, options, setQueueIndex, setQueue],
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
    [resolveTargetsMutation, playQueueItem, setOpenWith, setError],
  );
  const enqueueTargets = useCallback(
    async (targets: string[]) => {
      const result = await resolveTargetsMutation.mutateAsync({ targets }).catch((error) => {
        reportCaughtError('resolve video targets to enqueue', error);
        return null;
      });
      if (!result) return;
      for (const failure of result.errors) toast.add({ title: failure.message });
      setQueue((prior) => enqueueItems(prior, result.queue));
      toast.add({ title: `Enqueued ${result.queue.length} item(s)` });
    },
    [resolveTargetsMutation, setQueue],
  );
  const playNextTargets = useCallback(
    async (targets: string[]) => {
      const result = await resolveTargetsMutation.mutateAsync({ targets }).catch((error) => {
        reportCaughtError('resolve video targets to play next', error);
        return null;
      });
      if (!result) return;
      for (const failure of result.errors) toast.add({ title: failure.message });
      if (queue.length === 0) {
        playQueueItem(result.queue, 0);
        return;
      }
      setQueue((prior) => insertPlayNext(prior, queueIndex, result.queue));
      toast.add({ title: `Playing next: ${result.queue.length} item(s)` });
    },
    [resolveTargetsMutation, queue.length, queueIndex, playQueueItem, setQueue],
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
    [
      queue,
      queueIndex,
      setShuffle,
      setQueueIndex, // Materialise the shuffle order, playing entry stays first.
      setQueue,
    ],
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
  }, [
    queue,
    queueIndex,
    loop,
    skipWatched,
    playQueueItem,
    fadeInStartRef,
    audioClientPrefsRef.current.crossfadeSec,
  ]);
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
    [openNetworkUrl, playTargets, openWith, setError],
  );

  const stop = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    if (opened?.id) closeMutation.mutate({ id: opened.id });
    setOpened(null);
    fireAndForget('destroy video engines', destroyEngines());
  }, [opened, closeMutation, destroyEngines, videoRef.current, setOpened]);

  const applySubtitleSelection = useCallback(
    async (primary: SubtitleTrack | null, secondary: SubtitleTrack | null) => {
      const video = videoRef.current;
      if (!video) return;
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
    [
      videoRef.current,
      setSecondarySubtitleIndex,
      setSubtitleIndex,
      subtitleFontsRef.current,
      jassubRef,
    ],
  );

  return {
    openPath,
    openNetworkUrl,
    openUrl,
    playQueueItem,
    playTargets,
    enqueueTargets,
    playNextTargets,
    toggleShuffle,
    playNext,
    playPrevious,
    handlePastedText,
    stop,
    applySubtitleSelection,
  };
}

export type VideoPanelOpen = ReturnType<typeof useVideoPanelOpen>;
