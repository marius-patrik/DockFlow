/**
 * Video chapters depth (parity §14 + §13 chapters list): pure engine for
 * chapter normalisation, navigation/menu/hotkeys, manual skip markers,
 * the combined scene index, MKV editions + ordered-chapter virtual
 * timelines, and ffmetadata/WebVTT export/import. No DOM: unit-tested,
 * shared by the Chapters sidebar section and `video.chapters*` auto-MCP.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface RawChapter {
  startSec: number;
  endSec?: number | null | undefined;
  title?: string | null | undefined;
  language?: string | null | undefined;
  uid?: string | null | undefined;
}
export interface Chapter {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  title: string;
  titled: boolean;
  language: string | null;
  uid: string | null;
  percent: number;
  startLabel: string;
  endLabel: string;
}
export interface NormalizedChapters {
  chapters: Chapter[];
  durationSec: number;
  issues: string[];
}
export interface ChapterNavigation {
  current: Chapter | null;
  previousTargetSec: number | null;
  nextTargetSec: number | null;
  progressInChapter: number;
  remainingInChapterSec: number;
  menu: Array<Chapter & { active: boolean }>;
}
export interface ChapterHotkey {
  action: 'next-chapter' | 'previous-chapter' | 'first-chapter' | 'last-chapter' | 'chapter-menu';
  label: string;
  defaultBinding: string;
  rebindable: true;
}
/* ---------------------------------------------------- skip markers -- */

export type SkipKind = 'intro' | 'recap' | 'credits' | 'custom';
export interface SkipMarker {
  id: string;
  kind: SkipKind;
  startSec: number;
  endSec: number;
  label: string;
  source: 'manual' | 'chapter' | 'heuristic';
}
/* ------------------------------------------------------ scene index -- */

export interface SceneIndexEntry {
  startSec: number;
  endSec: number;
  title: string;
  source: 'authored' | 'scene';
  thumbnailAtSec: number;
}
/* ------------------------------------------- editions / ordered -- */

export interface OrderedChapter {
  startSec: number;
  endSec?: number | null | undefined;
  segmentUid?: string | null | undefined;
  title?: string | null | undefined;
  hidden?: boolean | undefined;
  enabled?: boolean | undefined;
}
export interface Edition {
  id: string;
  label: string;
  ordered: boolean;
  isDefault?: boolean | undefined;
  hidden?: boolean | undefined;
  chapters: OrderedChapter[];
}
export interface SegmentInfo {
  uid: string;
  durationSec: number;
  label?: string | null | undefined;
}
export interface OrderedEntry {
  index: number;
  title: string;
  segmentUid: string | null;
  virtualStartSec: number;
  virtualEndSec: number;
  sourceStartSec: number;
  sourceEndSec: number;
  missingSegment: boolean;
}
export interface EditionSummary {
  id: string;
  label: string;
  ordered: boolean;
  isDefault: boolean;
  chapterCount: number;
  virtualDurationSec: number;
  missingSegmentUids: string[];
  playable: boolean;
}
