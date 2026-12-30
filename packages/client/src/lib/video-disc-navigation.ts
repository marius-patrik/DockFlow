/**
 * Video slice 22 pure logic (.agents/notes/requirements/video-disc-navigation.md):
 * Blu-ray MPLS playlist parsing (PlayItems in authored order,
 * multi-angle clips, SubPaths, chapter marks) and DVD IFO parsing
 * (VMG region mask + TT_SRPT titles; VTS stream attributes,
 * VTS_PTT_SRPT chapters, VTS_PGCIT program chains with angle-block
 * cells). No I/O here — the server reads the files (folder or ISO
 * extent) and extracts; parsers are junk-tolerant and never throw.
 *
 * Navigation data only: CSS/AACS/BD+ are never circumvented and
 * BD-J/DVD menu programs are never executed.
 */

// ------------------------------------------------------------- helpers ----

const u16be = (b: Uint8Array, o: number) => ((b[o] ?? 0) << 8) | (b[o + 1] ?? 0);
const u32be = (b: Uint8Array, o: number) =>
  (((b[o] ?? 0) << 24) | ((b[o + 1] ?? 0) << 16) | ((b[o + 2] ?? 0) << 8) | (b[o + 3] ?? 0)) >>> 0;
const ascii = (b: Uint8Array, o: number, len: number) =>
  String.fromCharCode(...b.slice(o, o + len)).replace(/\0.*$/, '');

export function formatDiscTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- MPLS ----

export interface MplsPlayItem {
  index: number;
  clip: string;
  codec: string;
  connectionCondition: number;
  multiAngle: boolean;
  /** Alternate angle clip ids (angle 2..N); angle 1 is `clip`. */
  angleClips: string[];
  inSec: number;
  outSec: number;
  durationSec: number;
  stillMode: number;
}

export interface MplsSubPlayItem {
  clip: string;
  inSec: number;
  outSec: number;
  syncPlayItemIndex: number;
  syncStartSec: number;
}

export interface MplsSubPath {
  type: number;
  repeat: boolean;
  items: MplsSubPlayItem[];
}

export interface MplsMark {
  type: 'entry' | 'link-point' | 'unknown';
  playItemIndex: number;
  timeSec: number;
  durationSec: number;
}

export interface MplsPlaylist {
  version: string;
  playbackType: 'standard' | 'random' | 'shuffle' | 'unknown';
  playItems: MplsPlayItem[];
  subPaths: MplsSubPath[];
  marks: MplsMark[];
  totalDurationSec: number;
  angleCount: number;
}

const PTS_HZ = 45_000;

function parsePlayItem(b: Uint8Array, start: number, index: number): MplsPlayItem | null {
  const length = u16be(b, start);
  if (length < 32 || start + 2 + length > b.length) return null;
  const flags = u16be(b, start + 11);
  const multiAngle = (flags & 0x0010) !== 0;
  const angleClips: string[] = [];
  if (multiAngle && length >= 34) {
    const angleCount = b[start + 34] ?? 1;
    for (let i = 1; i < angleCount; i++) {
      const at = start + 36 + (i - 1) * 10;
      if (at + 5 > start + 2 + length) break;
      angleClips.push(ascii(b, at, 5));
    }
  }
  const inSec = u32be(b, start + 14) / PTS_HZ;
  const outSec = u32be(b, start + 18) / PTS_HZ;
  return {
    index,
    clip: ascii(b, start + 2, 5),
    codec: ascii(b, start + 7, 4),
    connectionCondition: flags & 0x000f,
    multiAngle,
    angleClips,
    inSec,
    outSec,
    durationSec: Math.max(0, outSec - inSec),
    stillMode: b[start + 31] ?? 0,
  };
}

function parseSubPath(b: Uint8Array, start: number): MplsSubPath | null {
  const length = u16be(b, start);
  if (length < 6 || start + 2 + length > b.length) return null;
  const type = b[start + 3] ?? 0;
  const repeat = (u16be(b, start + 4) & 0x0001) !== 0;
  const count = b[start + 6] ?? 0;
  const items: MplsSubPlayItem[] = [];
  let at = start + 7;
  for (let i = 0; i < count; i++) {
    const itemLength = u16be(b, at);
    if (itemLength < 26 || at + 2 + itemLength > start + 2 + length) break;
    items.push({
      clip: ascii(b, at + 2, 5),
      inSec: u32be(b, at + 14) / PTS_HZ,
      outSec: u32be(b, at + 18) / PTS_HZ,
      syncPlayItemIndex: u16be(b, at + 22),
      syncStartSec: u32be(b, at + 24) / PTS_HZ,
    });
    at += 2 + itemLength;
  }
  return { type, repeat, items };
}

/** Parse a Blu-ray .mpls playlist; null when the header/structure is
 * not a playlist. Truncated trailing entries are dropped, not fatal. */
export function parseMpls(bytes: Uint8Array): MplsPlaylist | null {
  if (bytes.length < 0x3a || ascii(bytes, 0, 4) !== 'MPLS') return null;
  const playlistStart = u32be(bytes, 8);
  const markStart = u32be(bytes, 12);
  if (playlistStart + 10 > bytes.length) return null;
  const playbackByte = bytes[0x2d] ?? 1;
  const playItemCount = u16be(bytes, playlistStart + 6);
  const subPathCount = u16be(bytes, playlistStart + 8);
  const playItems: MplsPlayItem[] = [];
  let at = playlistStart + 10;
  for (let i = 0; i < playItemCount; i++) {
    const item = parsePlayItem(bytes, at, i);
    if (!item) break;
    playItems.push(item);
    at += 2 + u16be(bytes, at);
  }
  const subPaths: MplsSubPath[] = [];
  for (let i = 0; i < subPathCount; i++) {
    const sub = parseSubPath(bytes, at);
    if (!sub) break;
    subPaths.push(sub);
    at += 2 + u16be(bytes, at);
  }
  const marks: MplsMark[] = [];
  if (markStart > 0 && markStart + 6 <= bytes.length) {
    const markCount = u16be(bytes, markStart + 4);
    for (let i = 0; i < markCount; i++) {
      const entry = markStart + 6 + i * 14;
      if (entry + 14 > bytes.length) break;
      const typeByte = bytes[entry + 1] ?? 0;
      marks.push({
        type: typeByte === 1 ? 'entry' : typeByte === 2 ? 'link-point' : 'unknown',
        playItemIndex: u16be(bytes, entry + 2),
        timeSec: u32be(bytes, entry + 4) / PTS_HZ,
        durationSec: u32be(bytes, entry + 10) / PTS_HZ,
      });
    }
  }
  return {
    version: ascii(bytes, 4, 4),
    playbackType:
      playbackByte === 1
        ? 'standard'
        : playbackByte === 2
          ? 'random'
          : playbackByte === 3
            ? 'shuffle'
            : 'unknown',
    playItems,
    subPaths,
    marks,
    totalDurationSec: playItems.reduce((sum, item) => sum + item.durationSec, 0),
    angleCount: playItems.reduce((max, item) => Math.max(max, 1 + item.angleClips.length), 1),
  };
}

export interface MplsSegment {
  clip: string;
  clipFile: string;
  inSec: number;
  outSec: number;
  /** Cumulative start on the playlist timeline. */
  startSec: number;
  durationSec: number;
  angle: number;
}

/** Ordered playback segments for a 1-based angle. Multi-angle
 * PlayItems resolve to that angle's clip (clamped to what exists). */
export function mplsPlaybackPlan(playlist: MplsPlaylist, angle = 1): MplsSegment[] {
  const wanted = Math.max(1, Math.floor(angle) || 1);
  let startSec = 0;
  return playlist.playItems.map((item) => {
    const clips = [item.clip, ...item.angleClips];
    const used = Math.min(wanted, clips.length);
    const clip = clips[used - 1] ?? item.clip;
    const segment: MplsSegment = {
      clip,
      clipFile: `BDMV/STREAM/${clip}.m2ts`,
      inSec: item.inSec,
      outSec: item.outSec,
      startSec,
      durationSec: item.durationSec,
      angle: used,
    };
    startSec += item.durationSec;
    return segment;
  });
}

/** Chapter marks resolved onto the playlist timeline. A mark's
 * timestamp is on its PlayItem's clip timeline, so the chapter start
 * is the item's cumulative start plus (mark − item in-time). */
export function mplsChapters(
  playlist: MplsPlaylist,
): Array<{ index: number; startSec: number; label: string }> {
  const plan = mplsPlaybackPlan(playlist, 1);
  return playlist.marks
    .filter((mark) => mark.type === 'entry')
    .map((mark, i) => {
      const item = playlist.playItems[mark.playItemIndex];
      const segment = plan[mark.playItemIndex];
      const startSec =
        item && segment
          ? Math.max(0, segment.startSec + (mark.timeSec - item.inSec))
          : mark.timeSec;
      return { index: i + 1, startSec, label: `Chapter ${i + 1}` };
    })
    .sort((a, b) => a.startSec - b.startSec)
    .map((chapter, i) => ({ ...chapter, index: i + 1, label: `Chapter ${i + 1}` }));
}

// ----------------------------------------------------------------- DVD ----

export interface DvdTitleEntry {
  titleNumber: number;
  titleType: number;
  angleCount: number;
  chapterCount: number;
  parentalMask: number;
  vtsNumber: number;
  vtsTitleNumber: number;
}

export interface DvdVmg {
  regionMask: number;
  /** Regions the disc plays in (1-8); all eight = region-free. */
  allowedRegions: number[];
  titleSetCount: number;
  titles: DvdTitleEntry[];
}

export function parseDvdVmgIfo(bytes: Uint8Array): DvdVmg | null {
  if (bytes.length < 2048 || ascii(bytes, 0, 12) !== 'DVDVIDEO-VMG') return null;
  const regionMask = bytes[0x23] ?? 0;
  const allowedRegions = [1, 2, 3, 4, 5, 6, 7, 8].filter(
    (region) => (regionMask & (1 << (region - 1))) === 0,
  );
  const titles: DvdTitleEntry[] = [];
  const ttSector = u32be(bytes, 0xc4);
  const ttStart = ttSector * 2048;
  if (ttSector > 0 && ttStart + 8 <= bytes.length) {
    const count = Math.min(u16be(bytes, ttStart), 99);
    for (let i = 0; i < count; i++) {
      const entry = ttStart + 8 + i * 12;
      if (entry + 12 > bytes.length) break;
      titles.push({
        titleNumber: i + 1,
        titleType: bytes[entry] ?? 0,
        angleCount: Math.max(1, bytes[entry + 1] ?? 1),
        chapterCount: u16be(bytes, entry + 2),
        parentalMask: u16be(bytes, entry + 4),
        vtsNumber: bytes[entry + 6] ?? 0,
        vtsTitleNumber: bytes[entry + 7] ?? 0,
      });
    }
  }
  return {
    regionMask,
    allowedRegions,
    titleSetCount: u16be(bytes, 0x3e),
    titles,
  };
}

export interface DvdAudioStream {
  index: number;
  codingMode: string;
  language: string | null;
  channels: number;
  sampleRateHz: number;
  codeExtension: number;
  label: string;
}

export interface DvdSubpictureStream {
  index: number;
  language: string | null;
  codeExtension: number;
  label: string;
}

export interface DvdCell {
  index: number;
  blockMode: number;
  blockType: number;
  interleaved: boolean;
  seamlessAngleChange: boolean;
  stillTimeSec: number;
  durationSec: number;
  firstSector: number;
  lastSector: number;
}

export interface DvdPgc {
  pgcNumber: number;
  programCount: number;
  /** First cell (1-based) of each program. */
  programMap: number[];
  playbackTimeSec: number;
  cells: DvdCell[];
}

export interface DvdChapterRef {
  pgcNumber: number;
  programNumber: number;
}

export interface DvdVts {
  video: { mpegVersion: number; standard: 'NTSC' | 'PAL' | 'unknown'; aspect: string };
  audioStreams: DvdAudioStream[];
  subpictureStreams: DvdSubpictureStream[];
  /** Chapters per VTS title (index 0 = VTS title 1). */
  titleChapters: DvdChapterRef[][];
  pgcs: DvdPgc[];
}

const AUDIO_CODING = ['AC-3', 'reserved', 'MPEG audio', 'MPEG-2 ext', 'LPCM', 'reserved', 'DTS'];
const AUDIO_EXT = ['', 'normal', 'visually impaired', "director's comments", "alt director's"];
const SUBPIC_EXT = [
  '',
  'normal',
  'large',
  'children',
  '',
  'normal captions',
  'large captions',
  "children's captions",
  '',
  'forced',
  '',
  '',
  '',
  "director's comments",
  "large director's",
  "children's director's",
];

function bcd(byte: number): number | null {
  const hi = byte >> 4;
  const lo = byte & 0x0f;
  return hi > 9 || lo > 9 ? null : hi * 10 + lo;
}

/** DVD BCD playback time (4 bytes) → seconds; null on invalid BCD. */
export function parseDvdBcdTime(bytes: Uint8Array, offset: number): number | null {
  const h = bcd(bytes[offset] ?? 0);
  const m = bcd(bytes[offset + 1] ?? 0);
  const s = bcd(bytes[offset + 2] ?? 0);
  const frameByte = bytes[offset + 3] ?? 0;
  const frames = bcd(frameByte & 0x3f);
  if (h === null || m === null || s === null || frames === null) return null;
  const rateBits = frameByte >> 6;
  const fps = rateBits === 1 ? 25 : rateBits === 3 ? 30000 / 1001 : 25;
  return h * 3600 + m * 60 + s + frames / fps;
}

function parsePgc(bytes: Uint8Array, start: number, pgcNumber: number): DvdPgc | null {
  if (start + 0xec > bytes.length) return null;
  const programCount = bytes[start + 2] ?? 0;
  const cellCount = bytes[start + 3] ?? 0;
  const programMapOffset = u16be(bytes, start + 0xe6);
  const cellOffset = u16be(bytes, start + 0xe8);
  const programMap: number[] = [];
  if (programMapOffset > 0) {
    for (let i = 0; i < programCount; i++) {
      const cell = bytes[start + programMapOffset + i];
      if (cell === undefined) break;
      programMap.push(cell);
    }
  }
  const cells: DvdCell[] = [];
  if (cellOffset > 0) {
    for (let i = 0; i < cellCount; i++) {
      const entry = start + cellOffset + i * 24;
      if (entry + 24 > bytes.length) break;
      const category = bytes[entry] ?? 0;
      cells.push({
        index: i + 1,
        blockMode: category >> 6,
        blockType: (category >> 4) & 0x3,
        interleaved: (category & 0x04) !== 0,
        seamlessAngleChange: (category & 0x01) !== 0,
        stillTimeSec: bytes[entry + 2] ?? 0,
        durationSec: parseDvdBcdTime(bytes, entry + 4) ?? 0,
        firstSector: u32be(bytes, entry + 8),
        lastSector: u32be(bytes, entry + 20),
      });
    }
  }
  return {
    pgcNumber,
    programCount,
    programMap,
    playbackTimeSec: parseDvdBcdTime(bytes, start + 4) ?? 0,
    cells,
  };
}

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

/** Cells on the selected-angle playback path of a PGC: non-block
 * cells all play; an angle block contributes exactly one cell (the
 * selected angle's, clamped to the block size). */
export function dvdSelectedCells(pgc: DvdPgc, angle = 1): DvdCell[] {
  const wanted = Math.max(1, Math.floor(angle) || 1);
  const selected: DvdCell[] = [];
  let i = 0;
  while (i < pgc.cells.length) {
    const cell = pgc.cells[i]!;
    if (cell.blockType === 1 && cell.blockMode === 1) {
      const block = [cell];
      i++;
      while (
        i < pgc.cells.length &&
        pgc.cells[i]!.blockType === 1 &&
        pgc.cells[i]!.blockMode !== 1
      ) {
        block.push(pgc.cells[i]!);
        const last = pgc.cells[i]!.blockMode === 3;
        i++;
        if (last) break;
      }
      selected.push(block[Math.min(wanted, block.length) - 1]!);
    } else {
      selected.push(cell);
      i++;
    }
  }
  return selected;
}

export interface DvdTitlePlan {
  titleNumber: number;
  vtsNumber: number;
  angleCount: number;
  durationSec: number;
  chapters: Array<{ index: number; startSec: number; label: string }>;
  /** Selected-angle cells in playback order (sector ranges in the
   * VTS title VOB set). */
  cells: DvdCell[];
  pgcNumbers: number[];
}

/** Resolve a disc title (TT_SRPT order) to chapters/duration/cells
 * for a 1-based angle. Null when the title or its VTS is unknown. */
export function dvdTitlePlan(
  vmg: DvdVmg,
  vtsByNumber: Map<number, DvdVts>,
  titleNumber: number,
  angle = 1,
): DvdTitlePlan | null {
  const entry = vmg.titles.find((t) => t.titleNumber === titleNumber);
  if (!entry) return null;
  const vts = vtsByNumber.get(entry.vtsNumber);
  if (!vts) return null;
  const chapterRefs = vts.titleChapters[entry.vtsTitleNumber - 1] ?? [];
  const pgcByNumber = new Map(vts.pgcs.map((pgc) => [pgc.pgcNumber, pgc]));

  // Distinct PGCs in chapter order; a title may span several.
  const pgcNumbers: number[] = [];
  for (const ref of chapterRefs)
    if (!pgcNumbers.includes(ref.pgcNumber)) pgcNumbers.push(ref.pgcNumber);
  if (pgcNumbers.length === 0 && vts.pgcs.length > 0) pgcNumbers.push(vts.pgcs[0]!.pgcNumber);

  const cells: DvdCell[] = [];
  const pgcBase = new Map<number, number>();
  let durationSec = 0;
  for (const pgcNumber of pgcNumbers) {
    const pgc = pgcByNumber.get(pgcNumber);
    if (!pgc) continue;
    pgcBase.set(pgcNumber, durationSec);
    const selected = dvdSelectedCells(pgc, angle);
    cells.push(...selected);
    const cellSum = selected.reduce((sum, cell) => sum + cell.durationSec, 0);
    durationSec += cellSum > 0 ? cellSum : pgc.playbackTimeSec;
  }

  const chapters = chapterRefs.map((ref, i) => {
    const pgc = pgcByNumber.get(ref.pgcNumber);
    let startSec = pgcBase.get(ref.pgcNumber) ?? 0;
    if (pgc) {
      const firstCell = pgc.programMap[ref.programNumber - 1] ?? 1;
      // Sum selected-path cells before the chapter's first cell; an
      // angle block before it counts once (its selected cell).
      const selected = dvdSelectedCells(pgc, angle);
      const selectedIndexes = new Set(selected.map((cell) => cell.index));
      for (const cell of pgc.cells) {
        if (cell.index >= firstCell) break;
        if (selectedIndexes.has(cell.index)) startSec += cell.durationSec;
      }
    }
    return { index: i + 1, startSec, label: `Chapter ${i + 1}` };
  });

  const blockAngleCount = Math.max(
    entry.angleCount,
    ...pgcNumbers.map((n) => {
      const pgc = pgcByNumber.get(n);
      if (!pgc) return 1;
      let max = 1;
      let run = 0;
      for (const cell of pgc.cells) {
        if (cell.blockType === 1) {
          run = cell.blockMode === 1 ? 1 : run + 1;
          max = Math.max(max, run);
        } else run = 0;
      }
      return max;
    }),
  );

  return {
    titleNumber,
    vtsNumber: entry.vtsNumber,
    angleCount: blockAngleCount,
    durationSec,
    chapters,
    cells,
    pgcNumbers,
  };
}
