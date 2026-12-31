import {
  ChevronFirst,
  ChevronLast,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { chapterIndexAt } from '@/lib/chapter-index-at';
import { chapterMarkers } from '@/lib/chapter-markers';
import { formatPlaybackTime } from '@/lib/format-playback-time';
import { timeDisplayLabel } from '@/lib/time-display-label';
import {
  type AbLoop,
  type BufferedRange,
  type EndBehaviour,
  type JumpConfig,
  RATE_PRESETS,
  SUBTITLE_FPS_PRESETS,
  type TimeDisplayMode,
} from '@/lib/video-playback';

/**
 * Transport bar + playback/sync controls (VLC parity §5/§6 slice 9).
 * Extracted from VideoPanel so the panel does not grow; all decisions
 * (clamps, loop, parsing) live in packages/client/src/lib/video-playback.ts, this
 * component only renders state and forwards gestures.
 */
export interface VideoTransportProps {
  playing: boolean;
  position: number;
  duration: number;
  volume: number;
  muted: boolean;
  buffering: boolean;
  buffered: BufferedRange[];
  chapters: Array<{ startSec: number; endSec: number; title: string | null }>;
  storyboard: { intervalSec: number; count: number; urlTemplate: string } | null;
  title: string;
  pipeline: string;
  rate: number;
  preservePitch: boolean;
  abLoop: AbLoop;
  timeMode: TimeDisplayMode;
  showMs: boolean;
  jumps: JumpConfig;
  endBehaviour: EndBehaviour;
  osdEnabled: boolean;
  audioDelayMs: number;
  subtitleDelayMs: number;
  subtitleFpsFrom: number | null;
  subtitleFpsTo: number | null;
  videoHidden: boolean;
  onToggle: () => void;
  onSeek: (sec: number) => void;
  onVolume: (value: number) => void;
  onMute: () => void;
  onJump: (deltaSec: number) => void;
  onFrameStep: (direction: 1 | -1) => void;
  onChapterStep: (direction: 1 | -1) => void;
  onRate: (rate: number) => void;
  onPreservePitch: (value: boolean) => void;
  onAbCycle: () => void;
  onAbRepeats: (repeats: number | null) => void;
  onGoTo: (text: string) => boolean;
  onTimeModeCycle: () => void;
  onShowMs: (value: boolean) => void;
  onJumps: (jumps: JumpConfig) => void;
  onEndBehaviour: (value: EndBehaviour) => void;
  onOsdEnabled: (value: boolean) => void;
  onAudioDelay: (ms: number) => void;
  onSubtitleDelay: (ms: number) => void;
  onSubtitleFps: (from: number | null, to: number | null) => void;
  onVideoHidden: (value: boolean) => void;
}

function HoldJumpButton({
  label,
  deltaSec,
  onJump,
  children,
}: {
  label: string;
  deltaSec: number;
  onJump: (deltaSec: number) => void;
  children: React.ReactNode;
}) {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const held = useRef(false);
  const clear = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => clear, [clear]);
  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={label}
      onPointerDown={() => {
        held.current = false;
        timer.current = setInterval(() => {
          held.current = true;
          onJump(deltaSec / 2);
        }, 250);
      }}
      onPointerUp={() => {
        clear();
        if (!held.current) onJump(deltaSec);
      }}
      onPointerLeave={clear}
    >
      {children}
    </Button>
  );
}

export function VideoTransport(props: VideoTransportProps) {
  const [hoverSec, setHoverSec] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [goTo, setGoTo] = useState('');
  const [goToError, setGoToError] = useState(false);
  const goToRef = useRef<HTMLInputElement>(null);
  // Ctrl+T (video.goToTime) focuses the go-to field and expands controls.
  useEffect(() => {
    const onGoTo = () => {
      setExpanded(true);
      requestAnimationFrame(() => goToRef.current?.focus());
    };
    window.addEventListener('dockflow:video-go-to-time', onGoTo);
    return () => window.removeEventListener('dockflow:video-go-to-time', onGoTo);
  }, []);
  const { duration, position } = props;
  const percent = (sec: number) => (duration ? `${(sec / duration) * 100}%` : '0%');

  return (
    <div className="bg-background px-3 py-2" data-video-section="transport" tabIndex={-1}>
      <div className="flex items-center gap-1">
        <Button
          size="icon"
          variant="ghost"
          onClick={props.onToggle}
          aria-label={props.playing ? 'Pause' : 'Play'}
        >
          {props.playing ? <Pause /> : <Play />}
        </Button>
        <HoldJumpButton
          label={`Back ${props.jumps.shortSec} seconds (hold to scrub)`}
          deltaSec={-props.jumps.shortSec}
          onJump={props.onJump}
        >
          <SkipBack />
        </HoldJumpButton>
        <HoldJumpButton
          label={`Forward ${props.jumps.shortSec} seconds (hold to scrub)`}
          deltaSec={props.jumps.shortSec}
          onJump={props.onJump}
        >
          <SkipForward />
        </HoldJumpButton>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Previous chapter"
          onClick={() => props.onChapterStep(-1)}
        >
          <ChevronFirst />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Next chapter"
          onClick={() => props.onChapterStep(1)}
        >
          <ChevronLast />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="tabular-nums"
          aria-label="Toggle time display"
          onClick={props.onTimeModeCycle}
        >
          {timeDisplayLabel(position, duration, props.timeMode, props.showMs)}
          {props.buffering ? ' · buffering…' : ''}
        </Button>
        <div className="relative min-w-0 flex-1">
          {hoverSec !== null ? (
            <div
              className="pointer-events-none absolute bottom-8 z-10 -translate-x-1/2 rounded border bg-background p-1 shadow"
              style={{ left: percent(hoverSec) }}
            >
              {props.storyboard ? (
                <img
                  alt=""
                  className="w-40"
                  src={props.storyboard.urlTemplate.replace(
                    '{index}',
                    String(
                      Math.min(
                        props.storyboard.count,
                        Math.floor(hoverSec / props.storyboard.intervalSec) + 1,
                      ),
                    ).padStart(3, '0'),
                  )}
                />
              ) : null}
              <div className="text-center text-xs tabular-nums">
                {formatPlaybackTime(hoverSec)}
                {props.chapters[chapterIndexAt(props.chapters, hoverSec)]?.title
                  ? ` · ${props.chapters[chapterIndexAt(props.chapters, hoverSec)]?.title}`
                  : ''}
              </div>
            </div>
          ) : null}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded bg-muted">
            {props.buffered.map((range) => (
              <span
                key={`${range.startSec}-${range.endSec}`}
                className="absolute h-full rounded bg-muted-foreground/40"
                style={{
                  left: percent(range.startSec),
                  width: percent(range.endSec - range.startSec),
                }}
              />
            ))}
            {props.abLoop.aSec !== null && props.abLoop.bSec !== null ? (
              <span
                className="absolute h-full rounded bg-primary/50"
                style={{
                  left: percent(props.abLoop.aSec),
                  width: percent(props.abLoop.bSec - props.abLoop.aSec),
                }}
              />
            ) : null}
          </div>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={position}
            onChange={(event) => props.onSeek(Number(event.target.value))}
            onMouseMove={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              setHoverSec(
                duration * Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
              );
            }}
            onMouseLeave={() => setHoverSec(null)}
            className="relative w-full"
            aria-label="Seek"
          />
          {chapterMarkers(props.chapters, duration).map((marker) => (
            <span
              key={`${marker.startSec}-${marker.label}`}
              className="pointer-events-none absolute top-1/2 h-2 w-px bg-foreground/60"
              style={{ left: `${marker.percent}%` }}
            />
          ))}
        </div>
        <Button
          size="icon"
          variant="ghost"
          aria-label={props.muted ? 'Unmute' : 'Mute'}
          onClick={props.onMute}
        >
          {props.muted ? <VolumeX /> : <Volume2 />}
        </Button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={props.volume}
          onChange={(event) => props.onVolume(Number(event.target.value))}
          className="w-24"
          aria-label="Volume"
        />
        <span className="max-w-48 truncate text-xs text-muted-foreground">
          {props.title} · {props.pipeline}
        </span>
        <Button size="sm" variant="ghost" onClick={() => setExpanded((value) => !value)}>
          Playback
        </Button>
      </div>
      {expanded ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <span className="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              aria-label="Frame back"
              onClick={() => props.onFrameStep(-1)}
            >
              <StepBack />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Frame forward"
              onClick={() => props.onFrameStep(1)}
            >
              <StepForward />
            </Button>
          </span>
          <label className="flex items-center gap-1">
            Speed
            <select
              aria-label="Playback speed"
              value={String(props.rate)}
              onChange={(event) => props.onRate(Number(event.target.value))}
            >
              {RATE_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}×
                </option>
              ))}
              {RATE_PRESETS.includes(props.rate as (typeof RATE_PRESETS)[number]) ? null : (
                <option value={props.rate}>{props.rate}×</option>
              )}
            </select>
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={props.preservePitch}
              onChange={(event) => props.onPreservePitch(event.target.checked)}
            />
            Keep pitch
          </label>
          <span className="flex items-center gap-1">
            <Button
              size="sm"
              variant={props.abLoop.aSec !== null ? 'secondary' : 'ghost'}
              onClick={props.onAbCycle}
            >
              <Repeat /> A–B
              {props.abLoop.aSec !== null
                ? ` ${formatPlaybackTime(props.abLoop.aSec)}${props.abLoop.bSec !== null ? `–${formatPlaybackTime(props.abLoop.bSec)}` : '–…'}`
                : ''}
            </Button>
            <select
              aria-label="A-B loop repeats"
              value={
                props.abLoop.repeatsLeft === null ? 'forever' : String(props.abLoop.repeatsLeft)
              }
              onChange={(event) =>
                props.onAbRepeats(
                  event.target.value === 'forever' ? null : Number(event.target.value),
                )
              }
            >
              <option value="forever">repeat ∞</option>
              {[0, 1, 2, 4, 9].map((count) => (
                <option key={count} value={count}>
                  {count + 1}× total
                </option>
              ))}
            </select>
          </span>
          <form
            className="flex items-center gap-1"
            onSubmit={(event) => {
              event.preventDefault();
              setGoToError(!props.onGoTo(goTo));
            }}
          >
            <Input
              ref={goToRef}
              value={goTo}
              onChange={(event) => setGoTo(event.target.value)}
              placeholder="Go to 1:30 / 50% / chapter 2"
              aria-label="Go to time"
              className="h-7 w-44"
            />
            <Button size="sm" variant="ghost" type="submit">
              Go
            </Button>
            {goToError ? <span className="text-destructive">not understood</span> : null}
          </form>
          <label className="flex items-center gap-1" htmlFor="video-jump-short">
            Jump s
            <NumericInput
              id="video-jump-short"
              min={1}
              max={3600}
              value={props.jumps.shortSec}
              aria-label="Short jump seconds"
              className="w-14"
              onChange={(shortSec) => props.onJumps({ ...props.jumps, shortSec })}
            />
            /
            <NumericInput
              id="video-jump-medium"
              min={1}
              max={3600}
              value={props.jumps.mediumSec}
              aria-label="Medium jump seconds"
              className="w-14"
              onChange={(mediumSec) => props.onJumps({ ...props.jumps, mediumSec })}
            />
            /
            <NumericInput
              id="video-jump-long"
              min={1}
              max={3600}
              value={props.jumps.longSec}
              aria-label="Long jump seconds"
              className="w-14"
              onChange={(longSec) => props.onJumps({ ...props.jumps, longSec })}
            />
          </label>
          <label className="flex items-center gap-1" htmlFor="video-audio-delay">
            Audio delay ms
            <NumericInput
              id="video-audio-delay"
              step={50}
              min={-60000}
              max={60000}
              unit="ms"
              value={props.audioDelayMs}
              aria-label="Audio delay milliseconds (applies on commit, server reopens stream)"
              className="w-20"
              onChange={props.onAudioDelay}
            />
          </label>
          <label className="flex items-center gap-1" htmlFor="video-subtitle-delay">
            Subtitle delay ms
            <NumericInput
              id="video-subtitle-delay"
              step={50}
              min={-60000}
              max={60000}
              unit="ms"
              value={props.subtitleDelayMs}
              aria-label="Subtitle delay milliseconds"
              className="w-20"
              onChange={props.onSubtitleDelay}
            />
          </label>
          <label className="flex items-center gap-1">
            Sub fps
            <select
              aria-label="Subtitle authored fps"
              value={props.subtitleFpsFrom === null ? '' : String(props.subtitleFpsFrom)}
              onChange={(event) =>
                props.onSubtitleFps(
                  event.target.value ? Number(event.target.value) : null,
                  props.subtitleFpsTo,
                )
              }
            >
              <option value="">—</option>
              {SUBTITLE_FPS_PRESETS.map((fps) => (
                <option key={fps} value={fps}>
                  {fps}
                </option>
              ))}
            </select>
            →
            <select
              aria-label="Media fps"
              value={props.subtitleFpsTo === null ? '' : String(props.subtitleFpsTo)}
              onChange={(event) =>
                props.onSubtitleFps(
                  props.subtitleFpsFrom,
                  event.target.value ? Number(event.target.value) : null,
                )
              }
            >
              <option value="">—</option>
              {SUBTITLE_FPS_PRESETS.map((fps) => (
                <option key={fps} value={fps}>
                  {fps}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1">
            At end
            <select
              aria-label="End of media behaviour"
              value={props.endBehaviour}
              onChange={(event) => props.onEndBehaviour(event.target.value as EndBehaviour)}
            >
              <option value="next">next</option>
              <option value="loop">loop</option>
              <option value="stop">stop</option>
              <option value="library">show library</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={props.showMs}
              onChange={(event) => props.onShowMs(event.target.checked)}
            />
            ms
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={props.osdEnabled}
              onChange={(event) => props.onOsdEnabled(event.target.checked)}
            />
            OSD
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={props.videoHidden}
              onChange={(event) => props.onVideoHidden(event.target.checked)}
            />
            Audio only
          </label>
        </div>
      ) : null}
    </div>
  );
}
