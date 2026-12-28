import {
  AudioLines,
  Camera,
  Captions,
  Cast,
  Gauge,
  ListVideo,
  Maximize,
  Pause,
  PictureInPicture2,
  Play,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import type { ToolbarContributions } from '@/lib/toolbar';
import type { AudioEffectsState } from '@/lib/video-audio';
import {
  DEFAULT_EFFECTS,
  DEINTERLACE_MODES,
  type DeinterlaceMode,
  type DisplayState,
  type EffectsState,
} from '@/lib/video-display';
import {
  type AbLoop,
  formatPlaybackTime,
  type JumpConfig,
  RATE_PRESETS,
} from '@/lib/video-playback';

/**
 * Global-toolbar contributions for the Video panel (ADR-0026), extracted
 * from VideoPanel (god-file rule). Pure builder: panel owns state.
 */
export interface VideoToolbarParams {
  opened: {
    id: string;
    pipeline: string;
    subtitles: Array<{
      index: number;
      codec: string;
      language: string | null;
      title: string | null;
      ass: boolean;
      bitmap?: boolean;
      vttUrl: string;
      assUrl: string | null;
    }>;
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
  } | null;
  playing: boolean;
  queueLength: number;
  rate: number;
  preservePitch: boolean;
  subtitleIndex: number | null;
  quality: number | null;
  options: {
    audioStream: number | null;
    burnSubtitle: number | null;
    deinterlace: DeinterlaceMode;
    effects: EffectsState;
    display: DisplayState;
    adjustments: {
      brightness: number;
      contrast: number;
      saturation: number;
      gamma: number;
      hue: number;
    };
    maxHeight: number | null;
    audioDelayMs: number;
    audio: AudioEffectsState;
  };
  abLoop: AbLoop;
  jumps: JumpConfig;
  position: number;
  duration: number;
  toggle: () => void;
  stop: () => void;
  playPrevious: () => void;
  playNext: () => void;
  onFullscreen: () => void;
  onPip: () => void;
  applyRate: (rate: number) => void;
  onPreservePitch: (value: boolean) => void;
  selectSubtitle: (
    track: VideoToolbarParams['opened'] extends infer O
      ? (O extends { subtitles: Array<infer T> } ? T : never) | null
      : never,
  ) => void;
  setQualityHeight: (height: number | null) => void;
  reopen: (options: VideoToolbarParams['options']) => void;
  onSeek: (sec: number) => void;
  jump: (deltaSec: number) => void;
  frameStep: (direction: 1 | -1) => void;
  onAbCycle: () => void;
  takeSnapshot: () => Promise<void>;
}

export function buildVideoToolbarContributions(params: VideoToolbarParams): ToolbarContributions {
  const {
    opened,
    playing,
    queueLength,
    rate,
    preservePitch,
    subtitleIndex,
    quality,
    options,
    abLoop,
    jumps,
    position,
    duration,
    toggle,
    stop,
    playPrevious,
    playNext,
    onFullscreen,
    onPip,
    applyRate,
    onPreservePitch,
    selectSubtitle,
    setQualityHeight,
    reopen,
    onSeek,
    jump,
    frameStep,
    onAbCycle,
    takeSnapshot,
  } = params;
  return {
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
        disabled: queueLength === 0,
        onSelect: playPrevious,
      },
      {
        id: 'video.next',
        label: 'Next in queue',
        disabled: queueLength === 0,
        onSelect: playNext,
      },
      {
        id: 'video.fullscreen',
        label: 'Fullscreen',
        icon: Maximize,
        disabled: !opened,
        onSelect: onFullscreen,
      },
      {
        id: 'video.pip',
        label: 'Picture in picture',
        icon: PictureInPicture2,
        disabled: !opened,
        onSelect: onPip,
      },
      {
        id: 'video.cast',
        label: 'Cast',
        icon: Cast,
        disabled: !opened,
        submenu: (() => {
          try {
            const parsed = JSON.parse(
              localStorage.getItem('dockflow.video.renderers') ?? '[]',
            ) as Array<{
              descriptionUrl?: string;
              friendlyName?: string | null;
              canRender?: boolean;
            }>;
            const renderers = parsed.filter((entry) => entry.canRender && entry.descriptionUrl);
            if (renderers.length === 0)
              return [
                {
                  id: 'video.cast.none',
                  label: 'Discover devices in Cast & DLNA first',
                  disabled: true,
                  onSelect: () => undefined,
                },
              ];
            return renderers.map((entry) => ({
              id: `video.cast.${entry.descriptionUrl}`,
              label: entry.friendlyName ?? (entry.descriptionUrl as string),
              onSelect: () =>
                window.dispatchEvent(
                  new CustomEvent('dockflow-video-cast', {
                    detail: { descriptionUrl: entry.descriptionUrl },
                  }),
                ),
            }));
          } catch {
            return [
              {
                id: 'video.cast.none',
                label: 'Discover devices in Cast & DLNA first',
                disabled: true,
                onSelect: () => undefined,
              },
            ];
          }
        })(),
      },
      {
        id: 'video.rate',
        label: `Speed ${rate}×`,
        disabled: !opened,
        submenu: [
          ...RATE_PRESETS.map((value) => ({
            id: `video.rate.${value}`,
            label: `${value}×`,
            checked: rate === value,
            onSelect: () => applyRate(value),
          })),
          {
            id: 'video.rate.pitch',
            label: 'Keep pitch',
            checked: preservePitch,
            onSelect: () => onPreservePitch(!preservePitch),
          },
        ],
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
          label: `${formatPlaybackTime(chapter.startSec)} ${chapter.title ?? `Chapter ${i + 1}`}`,
          onSelect: () => onSeek(chapter.startSec),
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
            submenu: DEINTERLACE_MODES.map((mode) => ({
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
              reopen({
                ...options,
                deinterlace: 'off',
                effects: DEFAULT_EFFECTS,
                adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
              }),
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
        id: 'video.jump-back',
        label: `Back ${jumps.shortSec}s`,
        disabled: !opened,
        onSelect: () => jump(-jumps.shortSec),
      },
      {
        id: 'video.jump-forward',
        label: `Forward ${jumps.shortSec}s`,
        disabled: !opened,
        onSelect: () => jump(jumps.shortSec),
      },
      {
        id: 'video.frame-back',
        label: 'Frame back',
        disabled: !opened,
        onSelect: () => frameStep(-1),
      },
      {
        id: 'video.frame-forward',
        label: 'Frame forward',
        disabled: !opened,
        onSelect: () => frameStep(1),
      },
      {
        id: 'video.ab-loop',
        label:
          abLoop.aSec === null
            ? 'Set A–B loop point A'
            : abLoop.bSec === null
              ? 'Set A–B loop point B'
              : 'Clear A–B loop',
        disabled: !opened,
        onSelect: onAbCycle,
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
            label: `${opened.pipeline} · ${formatPlaybackTime(position)} / ${formatPlaybackTime(duration)}`,
          },
        ]
      : [],
  };
}
import { formatAudioTrackLabel } from '@/lib/video-audio-codecs';
        disabled: !opened || opened.audioTracks.length < 1,
            id: 'video.audio.none',
            label: 'None (video only)',
            checked: options.audioStream === -1,
            onSelect: () => reopen({ ...options, audioStream: -1 }),
          ...(opened?.audioTracks ?? []).map((track) => ({
            id: `video.audio.${track.index}`,
            label: formatAudioTrackLabel(track),
            checked:
              options.audioStream === track.index ||
              (options.audioStream === null && track.isDefault),
            onSelect: () => reopen({ ...options, audioStream: track.index }),
