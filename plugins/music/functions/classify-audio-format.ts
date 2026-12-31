import { AUDIO_FORMATS, type AudioFormat, byId } from './music-formats';

/** Resolve a stored track to a catalogue entry. ffprobe codec wins
 *  (it disambiguates ALAC vs AAC in .m4a), then file extension,
 *  then the stored format string. Junk resolves to null. */
export function classifyAudioFormat(input: {
  format?: string | null | undefined;
  fileName?: string | null | undefined;
  codec?: string | null | undefined;
}): AudioFormat | null {
  const codec = input.codec?.trim().toLowerCase();
  if (codec) {
    // Exact codec match; ALAC/DSD etc. must win over container mates.
    const hit = AUDIO_FORMATS.find((format) => format.codecs.includes(codec));
    if (hit) return hit;
  }
  const name = input.fileName?.trim().toLowerCase() ?? '';
  const ext = name.includes('.') ? name.split('.').pop() : undefined;
  if (ext) {
    const hit = AUDIO_FORMATS.find((format) => format.extensions.includes(ext));
    if (hit) return hit;
  }
  const stored = input.format?.trim().toLowerCase();
  if (stored) {
    if (byId.has(stored)) return byId.get(stored) ?? null;
    const hit = AUDIO_FORMATS.find(
      (format) =>
        format.extensions.includes(stored) ||
        format.codecs.includes(stored) ||
        format.label.toLowerCase() === stored,
    );
    if (hit) return hit;
  }
  return null;
}
