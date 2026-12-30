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
export const PTS_HZ = 45_000;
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
export const AUDIO_CODING = [
  'AC-3',
  'reserved',
  'MPEG audio',
  'MPEG-2 ext',
  'LPCM',
  'reserved',
  'DTS',
];
export const AUDIO_EXT = [
  '',
  'normal',
  'visually impaired',
  "director's comments",
  "alt director's",
];
export const SUBPIC_EXT = [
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
