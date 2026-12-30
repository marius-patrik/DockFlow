import { AUDIO_CODECS, type AudioCodecsCatalogue } from './video-audio-codecs';

export function audioCodecsCatalogue(): AudioCodecsCatalogue {
  return {
    total: AUDIO_CODECS.length,
    playable: AUDIO_CODECS.filter((c) => c.status === 'playable').length,
    partial: AUDIO_CODECS.filter((c) => c.status === 'partial').length,
    statusOnly: AUDIO_CODECS.filter((c) => c.status === 'status-only').length,
    clientCommon: AUDIO_CODECS.filter((c) => c.clientDirect === 'common').length,
    lossless: AUDIO_CODECS.filter((c) => c.lossless).length,
    codecs: AUDIO_CODECS,
  };
}
