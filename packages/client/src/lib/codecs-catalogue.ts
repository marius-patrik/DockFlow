import { type CodecsCatalogue, VIDEO_CODECS } from './video-codecs';

export function codecsCatalogue(): CodecsCatalogue {
  return {
    total: VIDEO_CODECS.length,
    playable: VIDEO_CODECS.filter((c) => c.status === 'playable').length,
    partial: VIDEO_CODECS.filter((c) => c.status === 'partial').length,
    statusOnly: VIDEO_CODECS.filter((c) => c.status === 'status-only').length,
    clientCommon: VIDEO_CODECS.filter((c) => c.clientDirect === 'common').length,
    codecs: VIDEO_CODECS,
  };
}
