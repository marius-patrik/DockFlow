import { pixFmtBitDepth } from './pix-fmt-bit-depth';
import { pixFmtChroma } from './pix-fmt-chroma';
import { pixFmtHasAlpha } from './pix-fmt-has-alpha';
import { type CodecClassification, VIDEO_CODECS } from './video-codecs';

export function classifyVideoCodec(input: {
  codecName?: string | null | undefined;
  profile?: string | null | undefined;
  pixFmt?: string | null | undefined;
}): CodecClassification {
  const name = (input.codecName ?? '').trim().toLowerCase();
  const codec = VIDEO_CODECS.find((c) => c.probeNames.includes(name)) ?? null;
  const bitDepth = pixFmtBitDepth(input.pixFmt);
  const hi10p =
    codec?.id === 'h264' && (bitDepth === 10 || /high 10|hi10p/i.test(input.profile ?? ''));
  return {
    codec,
    matchedBy: codec ? 'probe' : 'none',
    bitDepth,
    chroma: pixFmtChroma(input.pixFmt),
    hasAlpha: pixFmtHasAlpha(input.pixFmt),
    hi10p,
    note: codec
      ? codec.note
      : name
        ? `Unknown video codec "${name}": the server probes and attempts a transcode; failure states the codec, never a blank panel.`
        : 'No codec name yet: ffprobe identifies the stream before any playback decision.',
  };
}
