import { endpointMediaUrl } from '@dockflow/plugin-remote/functions/remote-servers/endpoint-media-url';
import {
  Disc3,
  Heart,
  ListMusic,
  Maximize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getSettingsValues, useSetting } from '@/lib/settings';
import { withContentKeys } from '@/lib/with-content-keys';
import { activeLyricIndex } from '../../functions/active-lyric-index';
import { artworkPalette } from '../../functions/artwork-palette';
import { bassEnergy } from '../../functions/bass-energy';
import { beatPulse } from '../../functions/beat-pulse';
import { bestTextOn } from '../../functions/best-text-on';
import { frameLevels } from '../../functions/frame-levels';
import { isColourblindPalette } from '../../functions/is-colourblind-palette';
import { lyricsOffsetKey } from '../../functions/lyrics-offset-key';
import {
  type ArtworkPalette,
  VISUALIZER_MODES,
  VISUALIZER_PRESETS,
  type VisualizerPrefs,
} from '../../functions/music-visualizer';
import { paletteColourAt } from '../../functions/palette-colour-at';
import { parseAccessibilityPrefs } from '../../functions/parse-accessibility-prefs';
import { parseLyricsOffsets } from '../../functions/parse-lyrics-offsets';
import { parseSyncedLyrics } from '../../functions/parse-synced-lyrics';
import { parseVisualizerPrefs } from '../../functions/parse-visualizer-prefs';
import { reducedMotionDecision } from '../../functions/reduced-motion-decision';
import { resolveMusicSettings } from '../../functions/resolve-music-settings';
import { scrimOpacityForContrast } from '../../functions/scrim-opacity-for-contrast';
import { seekBarModel } from '../../functions/seek-bar-model';
import { spectrumBars } from '../../functions/spectrum-bars';
import { visualizerModeForDefault } from '../../functions/visualizer-mode-for-default';
import { withLyricsOffset } from '../../functions/with-lyrics-offset';

import { useReducedMotion } from '@/lib/use-reduced-motion';
import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
export interface NowPlayingTrack {
  trackId?: number | null | undefined;
  title: string;
  artist: string;
  album?: string | undefined;
  artworkUrl?: string | null | undefined;
  live?: boolean | undefined;
}

interface Props {
  track: NowPlayingTrack;
  playing: boolean;
  positionMs: number;
  durationMs: number;
  bufferedRanges?: Array<[number, number]>;
  favourite: boolean;
  playlists: Array<{ id: number; name: string }>;
  waveformPeaks: number[];
  lyrics:
    | { synced?: string | null | undefined; plain?: string | null | undefined }
    | null
    | undefined;
  lyricsLoading: boolean;
  getAnalyser: () => AnalyserNode | null;
  onToggle: () => void;
  onStep: (direction: 1 | -1) => void;
  onSeek: (sec: number) => void;
  onFavourite: () => void;
  onAddToPlaylist: (playlistId: number) => void;
  onGoArtist: () => void;
  onGoAlbum: () => void;
  onOpenQueue: () => void;
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Extract an artwork palette in-browser (downscaled canvas readback). */
function useArtworkPalette(url: string | null | undefined): ArtworkPalette | null {
  const [palette, setPalette] = useState<ArtworkPalette | null>(null);
  useEffect(() => {
    setPalette(null);
    if (!url) return;
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 48;
        const context = canvas.getContext('2d');
        if (!context) return;
        context.drawImage(image, 0, 0, 48, 48);
        setPalette(artworkPalette(context.getImageData(0, 0, 48, 48).data));
      } catch {
        /* CORS-tainted artwork: theme accent fallback */
      }
    };
    image.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);
  return palette;
}

export function MusicNowPlayingView(props: Props) {
  const { t } = useTranslation();
  const systemReducedMotion = useReducedMotion();
  const [a11y] = useState(() =>
    parseAccessibilityPrefs(readScopedMirror('dockflow.music.accessibility')),
  );
  const motionDecision = reducedMotionDecision(a11y.motion, systemReducedMotion);
  const reducedMotion = motionDecision.reduced;
  // music.visualizerDefault seeds the mode until the user picks one
  // here; 'off' hides the visualizer until a preset/mode is chosen.
  const [visualizerOff, setVisualizerOff] = useState(
    () =>
      readScopedMirror('dockflow.music.visualizer') === null &&
      visualizerModeForDefault(resolveMusicSettings(getSettingsValues()).visualizerDefault) ===
        null,
  );
  const [prefs, setPrefs] = useState<VisualizerPrefs>(() => {
    const stored = readScopedMirror('dockflow.music.visualizer');
    const parsed = parseVisualizerPrefs(stored);
    if (stored !== null) return parsed;
    const mode = visualizerModeForDefault(
      resolveMusicSettings(getSettingsValues()).visualizerDefault,
    );
    return mode === null ? parsed : { ...parsed, mode };
  });
  const [offsets, setOffsets] = useState(() =>
    parseLyricsOffsets(readScopedMirror('dockflow.music.lyricsOffsets')),
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const palette = useArtworkPalette(endpointMediaUrl(props.track.artworkUrl));
  // music.artworkAccent: off keeps the profile theme colours untouched.
  const artworkAccent = useSetting<boolean>('music.artworkAccent') !== false;
  const accent = isColourblindPalette(a11y.palette)
    ? paletteColourAt(a11y.palette, 0.6)
    : artworkAccent && prefs.palette === 'artwork' && palette
      ? palette.vibrant
      : 'var(--primary)';
  const offsetKey = lyricsOffsetKey(props.track.artist, props.track.title);
  const offsetMs = offsets[offsetKey] ?? 0;

  const visualizerPersisted = useRef(false);
  useEffect(() => {
    // Skip the mount write so music.visualizerDefault stays the seed
    // until the user actually picks a mode/preset here.
    if (!visualizerPersisted.current) {
      visualizerPersisted.current = true;
      return;
    }
    writeScopedMirror('dockflow.music.visualizer', JSON.stringify(prefs));
  }, [prefs]);
  useEffect(() => {
    writeScopedMirror('dockflow.music.lyricsOffsets', JSON.stringify(offsets));
  }, [offsets]);

  // Canvas visualizer: analyser tap from the panel's WebAudio graph.
  // Reduced motion / ambient cap the frame rate hard; hidden tab pauses.
  const { getAnalyser, playing } = props;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    let raf = 0;
    let lastFrame = 0;
    let bassAverage = 0;
    const fpsCap = reducedMotion
      ? Math.min(prefs.fpsCap || motionDecision.fpsCap, motionDecision.fpsCap)
      : prefs.fpsCap;
    const frameMs = fpsCap > 0 ? 1000 / fpsCap : 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden || now - lastFrame < frameMs) return;
      lastFrame = now;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(width * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      const analyser = getAnalyser();
      if (analyser && analyser.fftSize !== prefs.fftSize) analyser.fftSize = prefs.fftSize;
      const colour = isColourblindPalette(a11y.palette)
        ? paletteColourAt(a11y.palette, 0.6)
        : artworkAccent && prefs.palette === 'artwork' && palette
          ? palette.vibrant
          : getComputedStyle(canvas).getPropertyValue('--primary') || '#888';
      const muted = isColourblindPalette(a11y.palette)
        ? paletteColourAt(a11y.palette, 0.25)
        : artworkAccent && prefs.palette === 'artwork' && palette
          ? palette.muted
          : colour;
      const freq = new Uint8Array(analyser?.frequencyBinCount ?? 0);
      const time = new Uint8Array(analyser?.fftSize ?? 0);
      if (analyser && playing) {
        analyser.getByteFrequencyData(freq);
        analyser.getByteTimeDomainData(time);
      }
      const bars = spectrumBars(freq, 64, analyser?.context.sampleRate ?? 48000, prefs.fftSize);
      const bass = bassEnergy(bars);
      bassAverage = bassAverage * 0.95 + bass * 0.05;
      const pulse = reducedMotion ? 0 : beatPulse(bass, bassAverage);
      const levels = frameLevels(time);

      if (prefs.mode === 'spectrum' || prefs.mode === 'aurora') {
        const barWidth = width / bars.length;
        bars.forEach((value, index) => {
          const barHeight = Math.max(2, value * (height - 8) * (1 + pulse * 0.15));
          context.fillStyle = isColourblindPalette(a11y.palette)
            ? paletteColourAt(a11y.palette, index / Math.max(1, bars.length - 1))
            : index % 3 === 0
              ? muted
              : colour;
          context.globalAlpha = prefs.mode === 'aurora' ? 0.55 + value * 0.45 : 0.9;
          if (prefs.mode === 'aurora') {
            context.beginPath();
            context.ellipse(
              index * barWidth + barWidth / 2,
              height / 2,
              barWidth * (0.8 + pulse),
              barHeight / 2,
              0,
              0,
              Math.PI * 2,
            );
            context.fill();
          } else {
            context.fillRect(index * barWidth + 1, height - barHeight, barWidth - 2, barHeight);
          }
        });
        context.globalAlpha = 1;
      } else if (prefs.mode === 'oscilloscope' || prefs.mode === 'waveform') {
        context.strokeStyle = colour;
        context.lineWidth = 2;
        context.beginPath();
        const points = Math.max(2, Math.floor(width / 2));
        for (let point = 0; point < points; point++) {
          const sample = time.length
            ? ((time[Math.floor((point / points) * time.length)] ?? 128) - 128) / 128
            : 0;
          const y = height / 2 + sample * (height / 2 - 6) * (prefs.mode === 'waveform' ? 1.6 : 1);
          if (point === 0) context.moveTo(0, y);
          else context.lineTo((point / (points - 1)) * width, y);
        }
        context.stroke();
      } else {
        // Ambient: slow colour wash breathing with level, low power.
        const radius = Math.max(width, height) * (0.35 + levels.rms * 0.5);
        const gradient = context.createRadialGradient(
          width / 2,
          height / 2,
          0,
          width / 2,
          height / 2,
          radius,
        );
        gradient.addColorStop(0, colour);
        gradient.addColorStop(1, 'transparent');
        context.globalAlpha = 0.25 + levels.rms * 0.55;
        context.fillStyle = gradient;
        context.fillRect(0, 0, width, height);
        context.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [
    getAnalyser,
    playing,
    prefs,
    palette,
    reducedMotion,
    a11y,
    motionDecision.fpsCap,
    artworkAccent,
  ]);

  const syncedLines = props.lyrics?.synced ? parseSyncedLyrics(props.lyrics.synced) : [];
  const activeLine = syncedLines.length
    ? activeLyricIndex(syncedLines, props.positionMs + offsetMs)
    : -1;
  const progress = props.durationMs > 0 ? props.positionMs / props.durationMs : 0;

  return (
    <div ref={rootRef} className="relative overflow-hidden rounded-xl border">
      {props.track.artworkUrl && !a11y.highContrastText && (
        <img
          src={endpointMediaUrl(props.track.artworkUrl)}
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-30 blur-2xl"
        />
      )}
      {a11y.highContrastText &&
        (() => {
          const base = palette?.dominant ?? '#808080';
          const text = bestTextOn(base).colour;
          const opacity = Math.max(0.55, scrimOpacityForContrast(base, text));
          return (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background: text === '#FFFFFF' ? '#000000' : '#FFFFFF',
                opacity,
              }}
            />
          );
        })()}
      <div
        className="relative flex flex-col gap-4 p-5"
        style={
          artworkAccent && palette && prefs.palette === 'artwork'
            ? { background: `linear-gradient(160deg, ${palette.dominant}33, transparent 65%)` }
            : undefined
        }
      >
        <div className="flex flex-wrap items-start gap-5">
          {props.track.artworkUrl ? (
            <img
              src={endpointMediaUrl(props.track.artworkUrl)}
              alt=""
              className="size-44 shrink-0 rounded-lg object-cover shadow-lg"
            />
          ) : (
            <div className="flex size-44 shrink-0 items-center justify-center rounded-lg bg-muted">
              <Disc3 className="size-16 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-56 flex-1">
            <p className="text-2xl font-semibold">{props.track.title}</p>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="text-base underline-offset-2 hover:underline"
              onClick={props.onGoArtist}
            >
              {props.track.artist}
            </Button>
            {props.track.album && (
              <>
                {' · '}
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="text-sm text-muted-foreground underline-offset-2 hover:underline"
                  onClick={props.onGoAlbum}
                >
                  {props.track.album}
                </Button>
              </>
            )}
            <div className="mt-4 flex items-center gap-3">
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={t('music.previous')}
                onClick={() => props.onStep(-1)}
              >
                <SkipBack className="size-6" />
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={props.playing ? t('music.pause') : t('music.play')}
                onClick={props.onToggle}
                className="rounded-full border p-3"
                style={{ borderColor: accent, color: accent }}
              >
                {props.playing ? <Pause className="size-6" /> : <Play className="size-6" />}
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={t('music.next')}
                onClick={() => props.onStep(1)}
              >
                <SkipForward className="size-6" />
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={t('music.favourite')}
                aria-pressed={props.favourite}
                onClick={props.onFavourite}
                className={props.favourite ? 'text-primary' : 'text-muted-foreground'}
              >
                <Heart className="size-5" fill={props.favourite ? 'currentColor' : 'none'} />
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={t('music.queue')}
                onClick={props.onOpenQueue}
              >
                <ListMusic className="size-5" />
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={t('music.fullscreen')}
                onClick={() =>
                  void rootRef.current?.requestFullscreen().catch((error) => {
                    ignoreCaughtError(
                      'enter music fullscreen',
                      error,
                      'fullscreen can be denied; playback continues inline',
                    );
                  })
                }
              >
                <Maximize className="size-5" />
              </Button>
              {props.playlists.length > 0 && props.track.trackId != null && (
                <select
                  aria-label={t('music.addToPlaylist')}
                  className="rounded-md border bg-background px-2 py-1 text-sm"
                  value=""
                  onChange={(event) => {
                    if (event.target.value) props.onAddToPlaylist(Number(event.target.value));
                  }}
                >
                  <option value="">{t('music.addToPlaylist')}</option>
                  {props.playlists.map((playlist) => (
                    <option key={playlist.id} value={playlist.id}>
                      {playlist.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {!props.track.live && props.durationMs > 0 && (
              <div className="mt-4">
                {props.waveformPeaks.length > 0 ? (
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    aria-label={t('music.seek')}
                    className="flex h-12 w-full items-end gap-px"
                    onClick={(event) => {
                      const rect = event.currentTarget.getBoundingClientRect();
                      const ratio = (event.clientX - rect.left) / rect.width;
                      props.onSeek((ratio * props.durationMs) / 1000);
                    }}
                  >
                    {withContentKeys(props.waveformPeaks, (peak) => String(peak)).map(
                      ({ key, item: peak }, index) => (
                        <span
                          key={key}
                          className="min-w-0 flex-1 rounded-sm"
                          style={{
                            height: `${Math.max(6, peak * 100)}%`,
                            background:
                              index / props.waveformPeaks.length <= progress
                                ? accent
                                : 'var(--muted-foreground)',
                            opacity: index / props.waveformPeaks.length <= progress ? 1 : 0.35,
                          }}
                        />
                      ),
                    )}
                  </Button>
                ) : (
                  <input
                    type="range"
                    aria-label={t('music.seek')}
                    min={0}
                    max={props.durationMs}
                    value={Math.min(props.positionMs, props.durationMs)}
                    onChange={(event) => props.onSeek(Number(event.target.value) / 1000)}
                    className="w-full"
                  />
                )}
                {(() => {
                  const model = seekBarModel({
                    positionSec: props.positionMs / 1000,
                    durationSec: props.durationMs / 1000,
                    buffered: props.bufferedRanges ?? [],
                  });
                  return (
                    <>
                      <div
                        aria-hidden
                        className="relative mt-1 h-1 w-full overflow-hidden rounded-full bg-muted"
                      >
                        {withContentKeys(
                          model.buffered,
                          (range) => `${range.startFraction}:${range.endFraction}`,
                        ).map(({ key, item: range }) => (
                          <span
                            key={key}
                            className="absolute inset-y-0 bg-muted-foreground/50"
                            style={{
                              left: `${range.startFraction * 100}%`,
                              width: `${(range.endFraction - range.startFraction) * 100}%`,
                            }}
                          />
                        ))}
                        <span
                          className="absolute inset-y-0 left-0"
                          style={{ width: `${model.playedFraction * 100}%`, background: accent }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatMs(props.positionMs)} / {formatMs(props.durationMs)}
                        {model.remainingSec != null
                          ? ` · -${formatMs(model.remainingSec * 1000)} ${t('music.remaining')}`
                          : ''}
                      </p>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>

        {!visualizerOff && (
          <canvas
            ref={canvasRef}
            className="h-36 w-full rounded-lg bg-background/40"
            aria-label={t('music.visualizer')}
          />
        )}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{t('music.visualizer')}</span>
          {VISUALIZER_PRESETS.map((preset) => (
            <Button
              variant="outline"
              size="sm"
              key={preset.id}
              type="button"
              aria-pressed={prefs.mode === preset.mode && prefs.palette === preset.palette}
              data-highlight-active={prefs.mode === preset.mode || undefined}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => {
                setVisualizerOff(false);
                setPrefs((current) => ({
                  ...current,
                  mode: preset.mode,
                  fpsCap: preset.fpsCap,
                  fftSize: preset.fftSize,
                  palette: preset.palette,
                }));
              }}
            >
              {t(`music.visualizer_${preset.id}`)}
            </Button>
          ))}
          <select
            aria-label={t('music.visualizerMode')}
            className="rounded-md border bg-background px-2 py-1"
            value={prefs.mode}
            onChange={(event) => {
              setVisualizerOff(false);
              setPrefs((current) => ({
                ...current,
                mode: event.target.value as VisualizerPrefs['mode'],
              }));
            }}
          >
            {VISUALIZER_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {t(`music.visualizer_${mode}`)}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1">
            {t('music.visualizerFps')}
            <select
              className="rounded-md border bg-background px-1 py-1"
              value={prefs.fpsCap}
              onChange={(event) =>
                setPrefs((current) => ({ ...current, fpsCap: Number(event.target.value) }))
              }
            >
              {[12, 30, 60, 0].map((fps) => (
                <option key={fps} value={fps}>
                  {fps === 0 ? t('music.visualizerFpsMax') : fps}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1">
            {t('music.visualizerQuality')}
            <select
              className="rounded-md border bg-background px-1 py-1"
              value={prefs.fftSize}
              onChange={(event) =>
                setPrefs((current) => ({ ...current, fftSize: Number(event.target.value) }))
              }
            >
              {[512, 1024, 2048, 4096, 8192].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={prefs.notifyOnTrackChange}
              onChange={(event) => {
                const enabled = event.target.checked;
                setPrefs((current) => ({ ...current, notifyOnTrackChange: enabled }));
                if (enabled && 'Notification' in window && Notification.permission === 'default')
                  void Notification.requestPermission();
              }}
            />
            {t('music.notifyTrackChange')}
          </label>
        </div>

        {(syncedLines.length > 0 || props.lyrics?.plain || props.lyricsLoading) && (
          <section aria-label={t('music.lyrics')}>
            <div className="mb-2 flex items-center gap-2 text-sm">
              <span className="font-medium">{t('music.lyrics')}</span>
              {syncedLines.length > 0 && (
                <>
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    className="rounded-md border px-2 py-0.5"
                    onClick={() =>
                      setOffsets((current) => withLyricsOffset(current, offsetKey, offsetMs - 250))
                    }
                  >
                    −250 ms
                  </Button>
                  <span className="text-muted-foreground">
                    {t('music.lyricsOffset')} {offsetMs > 0 ? '+' : ''}
                    {offsetMs} ms
                  </span>
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    className="rounded-md border px-2 py-0.5"
                    onClick={() =>
                      setOffsets((current) => withLyricsOffset(current, offsetKey, offsetMs + 250))
                    }
                  >
                    +250 ms
                  </Button>
                </>
              )}
            </div>
            {props.lyricsLoading ? (
              <p className="text-sm text-muted-foreground">{t('music.lyricsFetching')}</p>
            ) : syncedLines.length > 0 ? (
              <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
                {syncedLines.map((line, index) => (
                  <Button
                    variant="plain"
                    size="none"
                    key={`${line.atMs}-${line.text}`}
                    type="button"
                    className={`text-start ${index === activeLine ? 'text-lg font-semibold' : 'text-sm text-muted-foreground'}`}
                    style={index === activeLine ? { color: accent } : undefined}
                    onClick={() => props.onSeek((line.atMs - offsetMs) / 1000)}
                  >
                    {line.text || '♪'}
                  </Button>
                ))}
              </div>
            ) : (
              <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap font-sans text-sm">
                {props.lyrics?.plain}
              </pre>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
