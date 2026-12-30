import type { CaptionStatus } from './part-02';

/** Classify CC/teletext/font facts from probe streams, stated plainly. */
export function captionStatus(
  streams: Array<{ index: number; kind: string; codec: string; title?: string | null }>,
): CaptionStatus {
  const cea608 = streams.some((s) => /eia_608|cea_608|ccaption/i.test(s.codec));
  const cea708 = streams.some((s) => /eia_708|cea_708/i.test(s.codec));
  const teletext = streams.some((s) => /teletext|dvb_teletext/i.test(s.codec));
  const embeddedFonts = streams
    .filter((s) => s.kind === 'attachment')
    .map((s) => ({ index: s.index, codec: s.codec, title: s.title ?? null }));
  const notes: string[] = [];
  if (cea608 || cea708)
    notes.push(
      'Closed captions are embedded in the video stream; extraction runs server-side when requested.',
    );
  if (teletext)
    notes.push(
      'Teletext subtitles are present; Dockflow states them here and extracts text pages server-side where ffmpeg exposes them.',
    );
  if (embeddedFonts.length > 0)
    notes.push(`${embeddedFonts.length} embedded font attachment(s) honoured by the ASS renderer.`);
  return { cea608, cea708, teletext, embeddedFonts, notes };
}
