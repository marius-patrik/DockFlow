import { classifyContainer } from './classify-container';
import type { ContainerPlan } from './video-containers';

export function containerPlan(input: {
  name: string;
  probeFormat?: string | null | undefined;
  hasVideo?: boolean | undefined;
  hasAudio?: boolean | undefined;
  /** Client can decode this container + codecs as-is (capability probe). */
  clientDirect?: boolean | undefined;
  moovAtEnd?: boolean | undefined;
  fragmented?: boolean | undefined;
  indexBroken?: boolean | undefined;
  encrypted?: boolean | undefined;
}): ContainerPlan {
  const { entry } = classifyContainer(input);
  const repairs: string[] = [];
  const warnings: string[] = [];
  if (input.encrypted)
    warnings.push('Encrypted/password-protected container: playback needs the password (§1).');
  if (!entry)
    return {
      entryId: null,
      label: 'Unknown container',
      kind: 'unknown',
      status: 'unknown',
      action: 'probe',
      reason: 'ffprobe sniffing wins over extension; probe before refusing.',
      repairs,
      warnings,
    };
  const base = { entryId: entry.id, label: entry.label, kind: entry.kind, status: entry.status };
  if (entry.status === 'status-only')
    return { ...base, action: 'status', reason: entry.note, repairs, warnings };
  if (entry.kind === 'playlist')
    return {
      ...base,
      action: 'playlist',
      reason: 'Playlist container resolves into the play queue.',
      repairs,
      warnings,
    };
  if (entry.kind === 'adaptive')
    return {
      ...base,
      action: 'adaptive',
      reason: 'Adaptive manifest plays through Shaka with variant selection.',
      repairs,
      warnings,
    };
  if (entry.kind === 'archive')
    return {
      ...base,
      action: 'extract',
      reason: 'List media entries in the archive and open one; streaming is pending.',
      repairs,
      warnings,
    };
  if (entry.kind === 'disc')
    return {
      ...base,
      action: 'disc',
      reason: 'Disc image opens through the disc pipeline (§22).',
      repairs,
      warnings,
    };
  if (entry.kind === 'audio-only' || (input.hasVideo === false && input.hasAudio === true))
    return {
      ...base,
      action: 'audio-only',
      reason: 'Audio-only playback with visualisation/cover art (§12).',
      repairs,
      warnings,
    };
  if (entry.id === 'avi' && input.indexBroken)
    repairs.push('Rebuild the AVI index during remux (genpts + full scan).');
  if (entry.id === 'iso-bmff' && input.moovAtEnd)
    repairs.push('moov atom at end: remux to faststart/fragmented HLS before play.');
  if (entry.id === 'iso-bmff' && input.fragmented)
    warnings.push('Fragmented MP4: segments stream progressively, no faststart pass needed.');
  if (entry.id === 'raw')
    warnings.push('Raw elementary stream: frame rate is assumed and timestamps synthesised.');
  if (entry.kind === 'animated-image' || entry.kind === 'image-sequence')
    return {
      ...base,
      action: 'transcode',
      reason:
        entry.kind === 'animated-image'
          ? 'Animated image transcodes to looping video; frame step via transport.'
          : 'Image sequence encodes at the chosen fps (session wiring pending).',
      repairs,
      warnings,
    };
  if (input.clientDirect && (entry.id === 'iso-bmff' || entry.id === 'webm') && !input.moovAtEnd)
    return {
      ...base,
      action: 'direct',
      reason: 'Container and codecs are client-decodable; Range-served as-is.',
      repairs,
      warnings,
    };
  return {
    ...base,
    action: 'remux',
    reason:
      'Server pipeline: stream-copy to HLS fMP4 when codecs are client-decodable, ' +
      'otherwise transcode to the H.264/AAC ladder.',
    repairs,
    warnings,
  };
}
