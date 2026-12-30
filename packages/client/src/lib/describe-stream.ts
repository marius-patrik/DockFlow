import { formatBitrate } from './format-bitrate';
import { isHdrStream } from './is-hdr-stream';
import type { MediaStreamDetail } from './video-metadata';

/** One-line detail per stream for the media-information dialog. */
export function describeStream(stream: MediaStreamDetail): string {
  const parts: string[] = [`#${stream.index}`, stream.kind, stream.codec];
  if (stream.profile)
    parts.push(stream.level ? `${stream.profile}@L${stream.level}` : stream.profile);
  if (stream.kind === 'video' && !stream.attachedPic) {
    if (stream.width && stream.height) parts.push(`${stream.width}×${stream.height}`);
    if (stream.fps) parts.push(`${stream.fps} fps`);
    if (stream.pixFmt) parts.push(stream.pixFmt);
    if (stream.bitDepth) parts.push(`${stream.bitDepth}-bit`);
    if (isHdrStream(stream)) parts.push('HDR');
    else if (stream.colorSpace) parts.push(stream.colorSpace);
  }
  if (stream.kind === 'audio') {
    if (stream.channelLayout) parts.push(stream.channelLayout);
    else if (stream.channels) parts.push(`${stream.channels}ch`);
    if (stream.sampleRate) parts.push(`${(stream.sampleRate / 1000).toFixed(1)} kHz`);
  }
  if (stream.bitrate) parts.push(formatBitrate(stream.bitrate));
  if (stream.language) parts.push(stream.language);
  if (stream.title) parts.push(`“${stream.title}”`);
  if (stream.attachedPic) parts.push('cover art');
  if (stream.filename) parts.push(stream.filename);
  if (stream.isDefault) parts.push('default');
  if (stream.isForced) parts.push('forced');
  return parts.join(' · ');
}
