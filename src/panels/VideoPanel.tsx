import { useMutation } from '@tanstack/react-query';
import JASSUB from 'jassub';
import {
  Captions,
  Clapperboard,
  FolderOpen,
  Link2,
  Maximize,
  Pause,
  PictureInPicture2,
  Play,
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
import { useSession } from '@/lib/auth-client';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';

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
}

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
  const [url, setUrl] = useState('');
  const [opened, setOpened] = useState<OpenedVideo | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [subtitleIndex, setSubtitleIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openMutation = useMutation(trpc.video.open.mutationOptions());
  const stateMutation = useMutation(trpc.video.state.mutationOptions());
  const closeMutation = useMutation(trpc.video.close.mutationOptions());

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

  const openPath = useCallback(async () => {
    if (!path.trim()) return;
    try {
      const result = await openMutation.mutateAsync({
        path: path.trim(),
        capabilities: clientCapabilities(),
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
      });
      setSubtitleIndex(null);
      const source = result.manifestUrl ?? result.streamUrl;
      if (source) await loadSource(source, Boolean(result.manifestUrl));
      toast.add({ title: `${result.title} — ${result.pipeline}` });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [openMutation, path, loadSource]);

  const openUrl = useCallback(async () => {
    if (!url.trim()) return;
    setOpened({
      id: '',
      title: url.trim(),
      pipeline: 'direct',
      reason: 'Remote manifest/file played through Shaka.',
      manifestUrl: url.trim(),
      streamUrl: null,
      subtitles: [],
      durationSec: null,
    });
    await loadSource(url.trim(), true).catch((cause: unknown) =>
      setError(cause instanceof Error ? cause.message : String(cause)),
    );
  }, [url, loadSource]);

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

  if (!session) return <SignInRequired description="Sign in to play video." />;

  return (
    <div ref={containerRef} className="flex h-full flex-col bg-black">
      <div className="relative min-h-0 flex-1">
        {/* biome-ignore lint/a11y/useMediaCaption: caption <track> elements render from the opened file's subtitle streams below */}
        <video
          ref={videoRef}
          className="h-full w-full"
          onClick={toggle}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
          onDurationChange={(event) => setDuration(event.currentTarget.duration)}
          playsInline
        >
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
                    placeholder="HLS/DASH manifest or media URL"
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
            className="min-w-0 flex-1"
            aria-label="Seek"
          />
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
  );
}
