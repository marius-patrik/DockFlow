import { sampleFmtFacts } from './sample-fmt-facts';
import { AUDIO_CODECS, type AudioCodecClassification } from './video-audio-codecs';

export function classifyAudioCodec(input: {
  codecName?: string | null | undefined;
  profile?: string | null | undefined;
  sampleFmt?: string | null | undefined;
}): AudioCodecClassification {
  const name = (input.codecName ?? '').trim().toLowerCase();
  const codec = AUDIO_CODECS.find((c) => c.probeNames.includes(name)) ?? null;
  const facts = sampleFmtFacts(input.sampleFmt);
  const profile = (input.profile ?? '').toLowerCase();
  const heAac =
    codec?.id === 'aac' && /he-aac v2|sbr\+ps|parametric/.test(profile)
      ? 'v2'
      : codec?.id === 'aac' && /he-aac|sbr/.test(profile)
        ? 'v1'
        : null;
  return {
    codec,
    matchedBy: codec ? 'probe' : 'none',
    bitDepth: facts.bitDepth,
    float: facts.float,
    heAac,
    note: codec
      ? codec.note
      : name
        ? `Unknown audio codec "${name}": the server probes and attempts a transcode; failure states the codec, never a blank panel.`
        : 'No codec name yet: ffprobe identifies the stream before any playback decision.',
  };
}
