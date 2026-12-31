import { detectSubtitleCharset } from './detect-subtitle-charset';
import { SUBTITLE_CHARSETS } from './part-01';

export function decodeSubtitleBytes(
  bytes: Uint8Array,
  charset?: string | null,
): { text: string; charset: string; detected: boolean } {
  const chosen =
    charset && (SUBTITLE_CHARSETS as readonly string[]).includes(charset)
      ? charset
      : detectSubtitleCharset(bytes);
  const text = new TextDecoder(chosen).decode(bytes).replace(/^\uFEFF/, '');
  return { text, charset: chosen, detected: !charset };
}
