import { audioFilterChain } from '@dockflow/client/lib/audio-filter-chain';
import { isDefaultEffects } from '@dockflow/client/lib/is-default-effects';
import { normalizeAudioEffects } from '@dockflow/client/lib/normalize-audio-effects';
import { normalizeEffects } from '@dockflow/client/lib/normalize-effects';
import { replayGainDbFor } from '@dockflow/client/lib/replay-gain-db-for';
import { AUDIO_CODEC_CAP, type Capabilities, VIDEO_CODEC_CAP } from './capabilities-input';
import {
  DEFAULT_VIDEO_OPTIONS,
  type PipelineKind,
  type VideoOptions,
  type VideoProbe,
} from './video-types';

export function decidePipeline(
  probe: VideoProbe,
  caps: Capabilities,
  options: VideoOptions = DEFAULT_VIDEO_OPTIONS,
): { kind: PipelineKind; reason: string } {
  if (options.burnSubtitle !== null) {
    const sub = probe.streams.find((s) => s.index === options.burnSubtitle);
    return {
      kind: 'burn-in',
      reason: `Subtitle stream ${options.burnSubtitle} (${sub?.codec ?? 'unknown'}) burned in server-side; ABR ladder applies.`,
    };
  }
  const a = options.adjustments;
  if (
    options.deinterlace !== 'off' ||
    a.brightness !== 0 ||
    a.contrast !== 1 ||
    a.saturation !== 1 ||
    a.gamma !== 1 ||
    a.hue !== 0 ||
    !isDefaultEffects(normalizeEffects(options.effects))
  ) {
    return {
      kind: 'transcode',
      reason: 'Deinterlace/adjustments/effects requested; server filter chain + ABR ladder.',
    };
  }
  const audioEffects = normalizeAudioEffects(options.audio);
  const replayGainDb = replayGainDbFor(
    probe.tags,
    audioEffects.replayGainMode,
    audioEffects.replayGainPreventClipping,
  );
  const audioChain = audioFilterChain(audioEffects, {
    channels: probe.streams.find((s) => s.kind === 'audio')?.channels ?? null,
    replayGainDb,
  });
  if (options.audioDelayMs !== 0 || audioChain !== null) {
    const videoStream = probe.streams.find((s) => s.kind === 'video');
    const videoCap = videoStream ? VIDEO_CODEC_CAP[videoStream.codec] : undefined;
    const videoOk = !videoStream || (videoCap !== undefined && caps[videoCap]);
    const what =
      audioChain !== null && options.audioDelayMs !== 0
        ? `Audio effects chain + ${options.audioDelayMs} ms delay`
        : audioChain !== null
          ? 'Audio effects chain'
          : `Audio delay ${options.audioDelayMs} ms`;
    return videoOk
      ? {
          kind: 'audio-transcode',
          reason: `${what} applied server-side; copy video, encode AAC.`,
        }
      : {
          kind: 'transcode',
          reason: `${what} + undecodable video; encode H.264/AAC ladder.`,
        };
  }
  const video = probe.streams.find((s) => s.kind === 'video');
  if (options.audioStream === -1) {
    const videoCapDisabled = video ? VIDEO_CODEC_CAP[video.codec] : undefined;
    const videoOkDisabled = !video || (videoCapDisabled !== undefined && caps[videoCapDisabled]);
    return videoOkDisabled
      ? { kind: 'remux', reason: 'Audio disabled; copy video, map no audio stream.' }
      : {
          kind: 'transcode',
          reason: 'Audio disabled + undecodable video; encode H.264 ladder, no audio.',
        };
  }
  const audio =
    probe.streams.find((s) => s.kind === 'audio' && s.isDefault) ??
    probe.streams.find((s) => s.kind === 'audio');
  const videoCap = video ? VIDEO_CODEC_CAP[video.codec] : undefined;
  const videoOk = !video || (videoCap !== undefined && caps[videoCap]);
  const audioCap = audio ? AUDIO_CODEC_CAP[audio.codec] : undefined;
  const audioOk = !audio || (audioCap !== undefined && caps[audioCap]);
  // ffprobe reports both MKV and WebM as "matroska,webm"; the file
  // extension disambiguates which container the client would receive.
  const containerOk =
    (['.mp4', '.m4v', '.mov'].includes(probe.extension) && caps.mp4Container) ||
    (probe.extension === '.webm' && caps.webmContainer);
  if (videoOk && audioOk && containerOk) {
    return {
      kind: 'direct',
      reason: 'Container and codecs are client-decodable; Range-served as-is.',
    };
  }
  if (videoOk && audioOk) {
    return {
      kind: 'remux',
      reason: `Codecs decodable, container (${probe.container}) is not; stream-copy to HLS fMP4.`,
    };
  }
  if (videoOk) {
    return {
      kind: 'audio-transcode',
      reason: `Audio codec ${audio?.codec} is not client-decodable; copy video, encode AAC.`,
    };
  }
  return {
    kind: 'transcode',
    reason: `Video codec ${video?.codec} is not client-decodable; encode H.264/AAC HLS ladder rung.`,
  };
}
