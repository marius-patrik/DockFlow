import { useMutation } from '@tanstack/react-query';
import JASSUB from 'jassub';
import {
  AudioLines,
  Camera,
  Captions,
  Clapperboard,
  FolderOpen,
  Gauge,
  Link2,
  ListVideo,
  Maximize,
  Pause,
  PictureInPicture2,
  Play,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import shaka from 'shaka-player';
import { PanelEmpty, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { VideoLibrarySidebar } from '@/components/video/VideoLibrarySidebar';
import { VideoOpenSection } from '@/components/video/VideoOpenSection';
import { useSession } from '@/lib/auth-client';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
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
}
interface VideoOptionsState {
  audioStream: number | null;
  burnSubtitle: number | null;
  deinterlace: 'off' | 'bwdif' | 'yadif' | 'w3fdif';
  adjustments: {
    brightness: number;
    contrast: number;
    saturation: number;
    gamma: number;
    hue: number;
  };
  maxHeight: number | null;
}
const DEFAULT_OPTIONS: VideoOptionsState = {
  audioStream: null,
  burnSubtitle: null,
  deinterlace: 'off',
  adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
  maxHeight: null,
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

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

export function VideoPanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<shaka.Player | null>(null);
  const jassubRef = useRef<JASSUB | null>(null);
  const [path, setPath] = useState('');
  const [currentPath, setCurrentPath] = useState('');
  const [url, setUrl] = useState('');
  const [opened, setOpened] = useState<OpenedVideo | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [ambient, setAmbient] = useState(false);
  const [theatre, setTheatre] = useState(false);
  const [ambientColour, setAmbientColour] = useState<string | null>(null);
  const [rate, setRate] = useState(1);
  const [subtitleIndex, setSubtitleIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<VideoOptionsState>(DEFAULT_OPTIONS);
  const [quality, setQuality] = useState<number | null>(null);
  const [storyboard, setStoryboard] = useState<{
    intervalSec: number;
    count: number;
    urlTemplate: string;
  } | null>(null);
  const [hoverSec, setHoverSec] = useState<number | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [loop, setLoop] = useState<'off' | 'one' | 'all'>('off');
  const [openWith, setOpenWith] = useState<OpenWithOptions>(normalizeOpenWithOptions({}));
  const [externalVttUrl, setExternalVttUrl] = useState<string | null>(null);
  const [recent, setRecent] = useState<RecentMedia[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('dockflow.video.recent') ?? '[]') as RecentMedia[];
    } catch {
      return [];
    }
  });

  const openMutation = useMutation(trpc.video.open.mutationOptions());
  const stateMutation = useMutation(trpc.video.state.mutationOptions());
  const closeMutation = useMutation(trpc.video.close.mutationOptions());
  const snapshotMutation = useMutation(trpc.video.snapshot.mutationOptions());
  const storyboardMutation = useMutation(trpc.video.storyboard.mutationOptions());
  const watchStateMutation = useMutation(trpc.video.watchState.mutationOptions());
  const networkProbeMutation = useMutation(trpc.video.networkProbe.mutationOptions());
  const networkOpenMutation = useMutation(trpc.video.networkOpen.mutationOptions());
  const resolveTargetsMutation = useMutation(trpc.video.resolveOpenTargets.mutationOptions());
  const externalSubtitleMutation = useMutation(trpc.video.externalSubtitle.mutationOptions());

  const recordRecent = useCallback((target: string, kind: 'file' | 'url', title: string) => {
    setRecent((prior) => {
      const next = addRecentMedia(prior, { target, kind, title, lastOpenedAt: Date.now() });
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
      await destroyEngines();
      setError(null);
      shaka.polyfill.installAll();
      if (isManifest && shaka.Player.isBrowserSupported()) {
        const player = new shaka.Player(video);
        playerRef.current = player;
        player.addEventListener('error', (event) => {
          const detail = (event as unknown as { detail?: { message?: string } }).detail;
          setError(detail?.message ?? 'Playback error');
        });
        await player.load(source);
      } else {
        video.src = source;
      }
      await video.play().catch(() => undefined);
    },
    [destroyEngines],
  );

  const openPath = useCallback(
    async (
      nextOptions: VideoOptionsState = options,
      resumeAt = 0,
      explicitPath?: string,
      withOverride?: OpenWithOptions,
    ) => {
      const effectiveOpenWith = withOverride ?? openWith;
      const target = (explicitPath ?? path).trim();
      if (!target) return;
      try {
        const result = await openMutation.mutateAsync({
          path: target,
          capabilities: clientCapabilities(),
          options: nextOptions,
        });
        setOpened({
          id: result.id,
          title: result.title,
          pipeline: result.pipeline,
          reason: result.reason,
          manifestUrl: result.manifestUrl,
          streamUrl: result.streamUrl,
          subtitles: result.subtitles,
          durationSec: result.probe.durationSec,
          renditions: result.renditions,
          audioTracks: result.audioTracks,
          chapters: result.chapters,
        });
        setOptions(nextOptions);
        setCurrentPath(target);
        setPath(target);
        watchStateMutation.mutate({
          path: target,
          positionSec: resumeAt,
          durationSec: result.probe.durationSec,
          started: true,
        });
        setQuality(null);
        void storyboardMutation
          .mutateAsync({ id: result.id })
          .then(setStoryboard)
          .catch(() => setStoryboard(null));
        setSubtitleIndex(null);
        const source = result.manifestUrl ?? result.streamUrl;
        if (source) await loadSource(source, Boolean(result.manifestUrl));
        recordRecent(target, 'file', result.title);
        const startAt = resumeAt > 0 ? resumeAt : (effectiveOpenWith.startSec ?? 0);
        if (startAt > 0 && videoRef.current) videoRef.current.currentTime = startAt;
        if (videoRef.current) {
          videoRef.current.playbackRate = effectiveOpenWith.rate;
          setRate(effectiveOpenWith.rate);
          if (effectiveOpenWith.playAndPause) videoRef.current.pause();
        }
        if (effectiveOpenWith.subtitlePath) {
          const sub = await externalSubtitleMutation
            .mutateAsync({ path: effectiveOpenWith.subtitlePath })
            .catch(() => null);
          if (sub) {
            setExternalVttUrl(URL.createObjectURL(new Blob([sub.vtt], { type: 'text/vtt' })));
          } else toast.add({ title: 'External subtitle could not be loaded.' });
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
          const relay = await networkOpenMutation.mutateAsync({ url: trimmed, headers: {} });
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
        });
        recordRecent(trimmed, 'url', trimmed);
        await loadSource(source, true);
        if (videoRef.current) videoRef.current.playbackRate = openWith.rate;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [networkProbeMutation, networkOpenMutation, loadSource, recordRecent, openWith.rate],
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
  const playNext = useCallback(() => {
    const next = nextQueueIndex(queue, queueIndex, loop);
    if (next !== null) playQueueItem(queue, next);
  }, [queue, queueIndex, loop, playQueueItem]);
  const playPrevious = useCallback(() => {
    const prev = previousQueueIndex(queue, queueIndex);
    if (prev !== null) playQueueItem(queue, prev);
  }, [queue, queueIndex, playQueueItem]);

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

  const toggle = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play();
    else video.pause();
  }, []);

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

  const selectSubtitle = useCallback(async (track: SubtitleTrack | null) => {
    const video = videoRef.current;
    if (!video) return;
    if (jassubRef.current) {
      await jassubRef.current.destroy().catch(() => undefined);
      jassubRef.current = null;
    }
    for (const textTrack of Array.from(video.textTracks)) textTrack.mode = 'disabled';
    setSubtitleIndex(track?.index ?? null);
    if (!track) return;
    if (track.ass && track.assUrl) {
      jassubRef.current = new JASSUB({
        video,
        subUrl: track.assUrl,
        workerUrl: new URL('jassub/dist/worker/worker.js', import.meta.url).toString(),
        wasmUrl: new URL('jassub/dist/wasm/jassub-worker.wasm', import.meta.url).toString(),
        modernWasmUrl: new URL(
          'jassub/dist/wasm/jassub-worker-modern.wasm',
          import.meta.url,
        ).toString(),
      });
    } else {
      const element = video.querySelector<HTMLTrackElement>(`track[data-index="${track.index}"]`);
      if (element?.track) element.track.mode = 'showing';
    }
  }, []);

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
      void openPath(next, videoRef.current?.currentTime ?? 0);
    },
    [openPath],
  );
  const takeSnapshot = useCallback(async () => {
    if (!opened?.id) return;
    const result = await snapshotMutation.mutateAsync({
      id: opened.id,
      positionSec: videoRef.current?.currentTime ?? 0,
    });
    const a = document.createElement('a');
    a.href = result.url;
    a.download = `${opened.title}-${Math.round(result.positionSec)}s.jpg`;
    a.click();
    toast.add({ title: 'Snapshot saved' });
  }, [opened, snapshotMutation]);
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

  useToolbarContributions('video', {
    actions: [
      {
        id: 'video.toggle',
        label: playing ? 'Pause' : 'Play',
        icon: playing ? Pause : Play,
        disabled: !opened,
        priority: 100,
        onSelect: toggle,
      },
      { id: 'video.stop', label: 'Stop', icon: Square, disabled: !opened, onSelect: stop },
      {
        id: 'video.previous',
        label: 'Previous in queue',
        disabled: queue.length === 0,
        onSelect: playPrevious,
      },
      {
        id: 'video.next',
        label: 'Next in queue',
        disabled: queue.length === 0,
        onSelect: playNext,
      },
      {
        id: 'video.fullscreen',
        label: 'Fullscreen',
        icon: Maximize,
        disabled: !opened,
        onSelect: () => void containerRef.current?.requestFullscreen(),
      },
      {
        id: 'video.pip',
        label: 'Picture in picture',
        icon: PictureInPicture2,
        disabled: !opened,
        onSelect: () => void videoRef.current?.requestPictureInPicture(),
      },
      {
        id: 'video.rate',
        label: `Speed ${rate}×`,
        disabled: !opened,
        submenu: [0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => ({
          id: `video.rate.${value}`,
          label: `${value}×`,
          checked: rate === value,
          onSelect: () => {
            setRate(value);
            if (videoRef.current) videoRef.current.playbackRate = value;
          },
        })),
      },
      {
        id: 'video.subtitles',
        label: 'Subtitles',
        icon: Captions,
        disabled: !opened || opened.subtitles.length === 0,
        submenu: [
          {
            id: 'video.subtitles.off',
            label: 'Off',
            checked: subtitleIndex === null,
            onSelect: () => void selectSubtitle(null),
          },
          ...(opened?.subtitles ?? []).map((track) => ({
            id: `video.subtitles.${track.index}`,
            label: `${track.language ?? 'und'} — ${track.title ?? track.codec}${track.ass ? ' (ASS)' : ''}`,
            checked: subtitleIndex === track.index,
            onSelect: () => void selectSubtitle(track),
          })),
        ],
      },
      {
        id: 'video.quality',
        label: quality ? `Quality ${quality}p` : 'Quality Auto',
        icon: Gauge,
        disabled: !opened || opened.renditions.length < 2,
        submenu: [
          {
            id: 'video.quality.auto',
            label: 'Auto (ABR)',
            checked: quality === null,
            onSelect: () => setQualityHeight(null),
          },
          ...(opened?.renditions ?? []).map((r) => ({
            id: `video.quality.${r.height}`,
            label: `${r.height}p`,
            checked: quality === r.height,
            onSelect: () => setQualityHeight(r.height),
          })),
        ],
      },
      {
        id: 'video.audio',
        label: 'Audio track',
        icon: AudioLines,
        disabled: !opened || opened.audioTracks.length < 2,
        submenu: (opened?.audioTracks ?? []).map((track) => ({
          id: `video.audio.${track.index}`,
          label: `${track.language ?? 'und'} — ${track.title ?? track.codec}${track.channels ? ` ${track.channels}ch` : ''}`,
          checked:
            options.audioStream === track.index ||
            (options.audioStream === null && track.isDefault),
          onSelect: () => reopen({ ...options, audioStream: track.index }),
        })),
      },
      {
        id: 'video.chapters',
        label: 'Chapters',
        icon: ListVideo,
        disabled: !opened || opened.chapters.length === 0,
        submenu: (opened?.chapters ?? []).map((chapter, i) => ({
          id: `video.chapter.${i}`,
          label: `${formatTime(chapter.startSec)} ${chapter.title ?? `Chapter ${i + 1}`}`,
          onSelect: () => {
            if (videoRef.current) videoRef.current.currentTime = chapter.startSec;
          },
        })),
      },
      {
        id: 'video.effects',
        label: 'Effects',
        icon: SlidersHorizontal,
        disabled: !opened,
        submenu: [
          {
            id: 'video.fx.deinterlace',
            label: `Deinterlace: ${options.deinterlace}`,
            submenu: (['off', 'bwdif', 'yadif', 'w3fdif'] as const).map((mode) => ({
              id: `video.fx.deint.${mode}`,
              label: mode,
              checked: options.deinterlace === mode,
              onSelect: () => reopen({ ...options, deinterlace: mode }),
            })),
          },
          {
            id: 'video.fx.bright',
            label: 'Brightness +',
            onSelect: () =>
              reopen({
                ...options,
                adjustments: {
                  ...options.adjustments,
                  brightness: Math.min(1, options.adjustments.brightness + 0.1),
                },
              }),
          },
          {
            id: 'video.fx.dark',
            label: 'Brightness −',
            onSelect: () =>
              reopen({
                ...options,
                adjustments: {
                  ...options.adjustments,
                  brightness: Math.max(-1, options.adjustments.brightness - 0.1),
                },
              }),
          },
          {
            id: 'video.fx.contrast',
            label: 'Contrast +',
            onSelect: () =>
              reopen({
                ...options,
                adjustments: {
                  ...options.adjustments,
                  contrast: Math.min(2, options.adjustments.contrast + 0.1),
                },
              }),
          },
          {
            id: 'video.fx.saturation',
            label: 'Saturation +',
            onSelect: () =>
              reopen({
                ...options,
                adjustments: {
                  ...options.adjustments,
                  saturation: Math.min(3, options.adjustments.saturation + 0.2),
                },
              }),
          },
          {
            id: 'video.fx.reset',
            label: 'Reset effects',
            onSelect: () =>
              reopen({ ...options, deinterlace: 'off', adjustments: DEFAULT_OPTIONS.adjustments }),
          },
          ...(opened?.subtitles ?? [])
            .filter((t) => t.bitmap)
            .map((track) => ({
              id: `video.fx.burn.${track.index}`,
              label: `Burn in subtitles (${track.language ?? track.codec})`,
              checked: options.burnSubtitle === track.index,
              onSelect: () =>
                reopen({
                  ...options,
                  burnSubtitle: options.burnSubtitle === track.index ? null : track.index,
                }),
            })),
        ],
      },
      {
        id: 'video.snapshot',
        label: 'Snapshot',
        icon: Camera,
        disabled: !opened?.id,
        onSelect: () => void takeSnapshot(),
      },
    ],
    status: opened
      ? [
          {
            id: 'video.pipeline',
            label: `${opened.pipeline} · ${formatTime(position)} / ${formatTime(duration)}`,
          },
        ]
      : [],
  });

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
      className="flex h-full bg-black transition-colors duration-700"
      style={ambient && ambientColour ? { backgroundColor: ambientColour } : undefined}
    >
      {theatre ? null : (
        <VideoLibrarySidebar
          currentPath={currentPath}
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
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1">
          {/* biome-ignore lint/a11y/useMediaCaption: caption <track> elements render from the opened file's subtitle streams below */}
          <video
            ref={videoRef}
            className="h-full w-full"
            onClick={toggle}
            onEnded={() => playNext()}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(event) => {
              const now = event.currentTarget.currentTime;
              setPosition(now);
              if (openWith.endSec !== null && now >= openWith.endSec) {
                event.currentTarget.pause();
                playNext();
              }
              if (
                currentPath &&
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
            onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
            onDurationChange={(event) => setDuration(event.currentTarget.duration)}
            playsInline
          >
            {externalVttUrl ? (
              <track kind="captions" src={externalVttUrl} srcLang="und" label="External" default />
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
                />
              ))}
          </video>
          {theatre ? (
            <Button
              size="sm"
              variant="outline"
              className="absolute right-3 top-3 z-10"
              onClick={() => setTheatre(false)}
            >
              Exit theatre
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
        {opened ? (
          <div className="flex items-center gap-2 bg-background px-3 py-2">
            <Button
              size="icon"
              variant="ghost"
              onClick={toggle}
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause /> : <Play />}
            </Button>
            <span className="text-xs tabular-nums text-muted-foreground">
              {formatTime(position)} / {formatTime(duration)}
            </span>
            <div className="relative min-w-0 flex-1">
              {hoverSec !== null && storyboard ? (
                <div
                  className="pointer-events-none absolute bottom-8 z-10 -translate-x-1/2 rounded border bg-background p-1 shadow"
                  style={{ left: `${duration ? (hoverSec / duration) * 100 : 0}%` }}
                >
                  <img
                    alt=""
                    className="w-40"
                    src={storyboard.urlTemplate.replace(
                      '{index}',
                      String(
                        Math.min(
                          storyboard.count,
                          Math.floor(hoverSec / storyboard.intervalSec) + 1,
                        ),
                      ).padStart(3, '0'),
                    )}
                  />
                  <div className="text-center text-xs tabular-nums">{formatTime(hoverSec)}</div>
                </div>
              ) : null}
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.1}
                value={position}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setPosition(value);
                  if (videoRef.current) videoRef.current.currentTime = value;
                }}
                onMouseMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  setHoverSec(
                    duration * Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
                  );
                }}
                onMouseLeave={() => setHoverSec(null)}
                className="w-full"
                aria-label="Seek"
              />
              {(opened.chapters ?? []).map((chapter, i) => (
                <span
                  key={`${chapter.startSec}-${chapter.title ?? i}`}
                  className="pointer-events-none absolute top-1/2 h-2 w-px bg-foreground/60"
                  style={{ left: `${duration ? (chapter.startSec / duration) * 100 : 0}%` }}
                />
              ))}
            </div>
            <Button
              size="icon"
              variant="ghost"
              aria-label={muted ? 'Unmute' : 'Mute'}
              onClick={() => {
                setMuted(!muted);
                if (videoRef.current) videoRef.current.muted = !muted;
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </Button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(event) => {
                const value = Number(event.target.value);
                setVolume(value);
                if (videoRef.current) videoRef.current.volume = value;
              }}
              className="w-24"
              aria-label="Volume"
            />
            <span className="max-w-48 truncate text-xs text-muted-foreground">
              {opened.title} · {opened.pipeline}
            </span>
          </div>
        ) : null}
        {error && opened ? (
          <p className="bg-background px-3 pb-2 text-sm text-destructive">{error}</p>
        ) : null}
      </div>
    </div>
  );
}
