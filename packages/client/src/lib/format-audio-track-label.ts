import { channelLayoutPlan } from './channel-layout-plan';
import { classifyAudioCodec } from './classify-audio-codec';
import type { AudioTrackFacts } from './video-audio-codecs';

/** Track label from container metadata: language — title · codec · layout. */
export function formatAudioTrackLabel(track: AudioTrackFacts): string {
  const language = (track.language ?? '').trim() || 'und';
  const title = (track.title ?? '').trim();
  const codec =
    classifyAudioCodec({ codecName: track.codec }).codec?.label ?? track.codec ?? 'unknown codec';
  const layout = track.channels ? channelLayoutPlan({ channels: track.channels }).label : null;
  const parts = [title, codec, layout].filter(Boolean);
  return `${language} — ${parts.join(' · ')}`;
}
