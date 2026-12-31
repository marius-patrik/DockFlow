import {
  AUDIO_CODING,
  AUDIO_EXT,
  type DvdAudioStream,
  type DvdChapterRef,
  type DvdPgc,
  type DvdSubpictureStream,
  type DvdVts,
  SUBPIC_EXT,
} from './video-disc-navigation';
import { ascii } from './video-disc-navigation-ascii';
import { parsePgc } from './video-disc-navigation-parse-pgc';
import { u16be } from './video-disc-navigation-u16be';
import { u32be } from './video-disc-navigation-u32be';

export function parseDvdVtsIfo(bytes: Uint8Array): DvdVts | null {
  if (bytes.length < 2048 || ascii(bytes, 0, 12) !== 'DVDVIDEO-VTS') return null;
  const videoByte = bytes[0x200] ?? 0;
  const standardBits = (videoByte >> 4) & 0x3;
  const aspectBits = (videoByte >> 2) & 0x3;
  const audioStreams: DvdAudioStream[] = [];
  const audioCount = Math.min(u16be(bytes, 0x202), 8);
  for (let i = 0; i < audioCount; i++) {
    const entry = 0x204 + i * 8;
    if (entry + 8 > bytes.length) break;
    const codingMode = AUDIO_CODING[(bytes[entry] ?? 0) >> 5] ?? 'unknown';
    const languageType = ((bytes[entry] ?? 0) >> 2) & 0x3;
    const language = languageType === 1 ? ascii(bytes, entry + 2, 2).toLowerCase() : null;
    const channels = ((bytes[entry + 1] ?? 0) & 0x7) + 1;
    const sampleRateHz = (((bytes[entry + 1] ?? 0) >> 4) & 0x3) === 1 ? 96_000 : 48_000;
    const codeExtension = bytes[entry + 5] ?? 0;
    const ext = AUDIO_EXT[codeExtension] ?? '';
    audioStreams.push({
      index: i + 1,
      codingMode,
      language,
      channels,
      sampleRateHz,
      codeExtension,
      label: [language?.toUpperCase(), codingMode, `${channels}ch`, ext]
        .filter(Boolean)
        .join(' · '),
    });
  }
  const subpictureStreams: DvdSubpictureStream[] = [];
  const subCount = Math.min(u16be(bytes, 0x254), 32);
  for (let i = 0; i < subCount; i++) {
    const entry = 0x256 + i * 6;
    if (entry + 6 > bytes.length) break;
    const languageType = (bytes[entry] ?? 0) & 0x3;
    const language = languageType === 1 ? ascii(bytes, entry + 2, 2).toLowerCase() : null;
    const codeExtension = bytes[entry + 5] ?? 0;
    const ext = SUBPIC_EXT[codeExtension] ?? '';
    subpictureStreams.push({
      index: i + 1,
      language,
      codeExtension,
      label: [language?.toUpperCase() ?? 'Subpicture', ext].filter(Boolean).join(' · '),
    });
  }

  const titleChapters: DvdChapterRef[][] = [];
  const pttSector = u32be(bytes, 0xc8);
  const pttStart = pttSector * 2048;
  if (pttSector > 0 && pttStart + 8 <= bytes.length) {
    const titleCount = Math.min(u16be(bytes, pttStart), 99);
    const lastByte = u32be(bytes, pttStart + 4);
    const offsets: number[] = [];
    for (let i = 0; i < titleCount; i++) offsets.push(u32be(bytes, pttStart + 8 + i * 4));
    for (let i = 0; i < titleCount; i++) {
      const from = offsets[i] ?? 0;
      const to = i + 1 < titleCount ? (offsets[i + 1] ?? from) : lastByte + 1;
      const chapters: DvdChapterRef[] = [];
      for (let at = from; at + 4 <= to && pttStart + at + 4 <= bytes.length; at += 4) {
        chapters.push({
          pgcNumber: u16be(bytes, pttStart + at),
          programNumber: u16be(bytes, pttStart + at + 2),
        });
      }
      titleChapters.push(chapters);
    }
  }

  const pgcs: DvdPgc[] = [];
  const pgcitSector = u32be(bytes, 0xcc);
  const pgcitStart = pgcitSector * 2048;
  if (pgcitSector > 0 && pgcitStart + 8 <= bytes.length) {
    const pgcCount = Math.min(u16be(bytes, pgcitStart), 999);
    for (let i = 0; i < pgcCount; i++) {
      const entry = pgcitStart + 8 + i * 8;
      if (entry + 8 > bytes.length) break;
      const pgc = parsePgc(bytes, pgcitStart + u32be(bytes, entry + 4), i + 1);
      if (pgc) pgcs.push(pgc);
    }
  }

  return {
    video: {
      mpegVersion: (videoByte >> 6) & 0x3,
      standard: standardBits === 0 ? 'NTSC' : standardBits === 1 ? 'PAL' : 'unknown',
      aspect: aspectBits === 3 ? '16:9' : aspectBits === 0 ? '4:3' : 'reserved',
    },
    audioStreams,
    subpictureStreams,
    titleChapters,
    pgcs,
  };
}
