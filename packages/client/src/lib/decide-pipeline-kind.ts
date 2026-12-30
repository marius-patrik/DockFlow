import type { PipelineCompatibility, PipelineDecisionKind } from './video-pipeline';

export function decidePipelineKind(compat: PipelineCompatibility): {
  kind: PipelineDecisionKind;
  reason: string;
} {
  if (compat.burnSubtitle)
    return {
      kind: 'burn-in',
      reason: 'Bitmap subtitle burned in server-side; ABR ladder applies.',
    };
  if (compat.filters)
    return { kind: 'transcode', reason: 'Filters requested; server filter chain + ABR ladder.' };
  if (compat.container && compat.video && compat.audio)
    return { kind: 'direct', reason: 'Container and codecs client-decodable; Range-served file.' };
  if (compat.video && compat.audio)
    return {
      kind: 'remux',
      reason: 'Codecs decodable, container is not; stream-copy to HLS fMP4.',
    };
  if (compat.video)
    return {
      kind: 'audio-transcode',
      reason: 'Video decodable, audio is not; copy video, encode AAC.',
    };
  return {
    kind: 'transcode',
    reason: 'Video codec not client-decodable; encode H.264/AAC ladder.',
  };
}
