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

/** `m:ss` under an hour, `h:mm:ss` above; fractional seconds truncated. */
export function formatChapterTime(sec: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;

/**
 * Normalise raw probe chapters: drop invalid starts, clamp to duration,
 * sort, dedupe identical starts (a titled entry wins), fill missing ends
 * from the next chapter/duration, trim overlaps. Every repair is named
 * in `issues`; nothing is silently invented beyond `Chapter N` labels.
 */
export function normalizeChapters(raw: RawChapter[], durationSec = 0): NormalizedChapters {
  const issues: string[] = [];
  const duration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const usable: RawChapter[] = [];
  for (const entry of raw ?? []) {
    if (!entry || !Number.isFinite(entry.startSec) || entry.startSec < 0) {
      issues.push('dropped chapter with invalid start');
      continue;
    }
    if (duration > 0 && entry.startSec >= duration) {
      issues.push(`dropped chapter at ${formatChapterTime(entry.startSec)} beyond duration`);
      continue;
    }
    usable.push(entry);
  }
  usable.sort((a, b) => a.startSec - b.startSec);
  const deduped: RawChapter[] = [];
  for (const entry of usable) {
    const prior = deduped[deduped.length - 1];
    if (prior && Math.abs(prior.startSec - entry.startSec) < 0.001) {
      issues.push(`duplicate chapter start ${formatChapterTime(entry.startSec)} merged`);
      if (!prior.title && entry.title) deduped[deduped.length - 1] = entry;
      continue;
    }
    deduped.push(entry);
  }
  const chapters: Chapter[] = deduped.map((entry, index) => {
    const nextStart = deduped[index + 1]?.startSec;
    let end = entry.endSec != null && Number.isFinite(entry.endSec) ? entry.endSec : null;
    if (end != null && nextStart != null && end > nextStart) {
      issues.push(`chapter ${index + 1} overlap trimmed to next chapter`);
      end = nextStart;
    }
    if (end == null || end <= entry.startSec) end = nextStart ?? (duration || entry.startSec);
    if (duration > 0) end = Math.min(end, duration);
    const title = entry.title?.trim() ?? '';
    if (!title) issues.push(`chapter ${index + 1} untitled, labelled Chapter ${index + 1}`);
    if (index > 0) {
      const gap = entry.startSec - (deduped[index - 1]?.endSec ?? entry.startSec);
      if (deduped[index - 1]?.endSec != null && gap > 1)
        issues.push(`gap of ${round3(gap)}s before chapter ${index + 1}`);
    }
    return {
      index,
      startSec: round3(entry.startSec),
      endSec: round3(end),
      durationSec: round3(Math.max(0, end - entry.startSec)),
      title: title || `Chapter ${index + 1}`,
      titled: title.length > 0,
      language: entry.language ?? null,
      uid: entry.uid ?? null,
      percent: duration > 0 ? round3((entry.startSec / duration) * 100) : 0,
      startLabel: formatChapterTime(entry.startSec),
      endLabel: formatChapterTime(end),
    };
  });
  return { chapters, durationSec: duration, issues };
}

export interface ChapterNavigation {
  current: Chapter | null;
  previousTargetSec: number | null;
  nextTargetSec: number | null;
  progressInChapter: number;
  remainingInChapterSec: number;
  menu: Array<Chapter & { active: boolean }>;
}

/**
 * Navigation readout at a position: current chapter, previous target
 * (restart current when >3 s in, else prior chapter — transport
 * behaviour), next target, in-chapter progress, and the named menu.
 */
export function chapterNavigation(
  chapters: Chapter[],
  positionSec: number,
  restartThresholdSec = 3,
): ChapterNavigation {
  const position = Math.max(0, Number.isFinite(positionSec) ? positionSec : 0);
  let current: Chapter | null = null;
  for (const chapter of chapters) if (chapter.startSec <= position) current = chapter;
  const index = current?.index ?? -1;
  const next = chapters[index + 1] ?? null;
  const previousTargetSec = !current
    ? null
    : position - current.startSec > restartThresholdSec
      ? current.startSec
      : (chapters[index - 1]?.startSec ?? current.startSec);
  const span = current ? current.endSec - current.startSec : 0;
  return {
    current,
    previousTargetSec,
    nextTargetSec: next?.startSec ?? null,
    progressInChapter:
      current && span > 0
        ? round3(Math.min(1, Math.max(0, (position - current.startSec) / span)))
        : 0,
    remainingInChapterSec: current ? round3(Math.max(0, current.endSec - position)) : 0,
    menu: chapters.map((chapter) => ({ ...chapter, active: chapter.index === index })),
  };
}

export interface ChapterHotkey {
  action: 'next-chapter' | 'previous-chapter' | 'first-chapter' | 'last-chapter' | 'chapter-menu';
  label: string;
  defaultBinding: string;
  rebindable: true;
}

/** Dedicated chapter bindings (rebindable in the keybinding registry). */
export function chapterHotkeys(): ChapterHotkey[] {
  return [
    {
      action: 'next-chapter',
      label: 'Next chapter',
      defaultBinding: 'Alt+Right',
      rebindable: true,
    },
    {
      action: 'previous-chapter',
      label: 'Previous chapter',
      defaultBinding: 'Alt+Left',
      rebindable: true,
    },
    {
      action: 'first-chapter',
      label: 'First chapter',
      defaultBinding: 'Alt+Home',
      rebindable: true,
    },
    { action: 'last-chapter', label: 'Last chapter', defaultBinding: 'Alt+End', rebindable: true },
    { action: 'chapter-menu', label: 'Chapter menu', defaultBinding: 'Alt+C', rebindable: true },
  ];
}

/** Conflicts between chapter defaults and existing bindings (action→keys). */
export function chapterHotkeyConflicts(existing: Record<string, string>): string[] {
  const taken = new Map(
    Object.entries(existing).map(([action, keys]) => [keys.toLowerCase(), action]),
  );
  return chapterHotkeys()
    .filter((hotkey) => {
      const owner = taken.get(hotkey.defaultBinding.toLowerCase());
      return owner !== undefined && owner !== hotkey.action;
    })
    .map(
      (hotkey) =>
        `${hotkey.defaultBinding} already bound to ${taken.get(hotkey.defaultBinding.toLowerCase())}`,
    );
}

/** Case-insensitive chapter search over titles and `chapter N` labels. */
export function searchChapters(chapters: Chapter[], query: string): Chapter[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return chapters;
  return chapters.filter(
    (chapter) =>
      chapter.title.toLowerCase().includes(needle) ||
      `chapter ${chapter.index + 1}`.includes(needle) ||
      chapter.startLabel === needle,
  );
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

export function validateSkipMarker(marker: SkipMarker, durationSec = 0): string[] {
  const errors: string[] = [];
  if (!marker.id?.trim()) errors.push('marker id required');
  if (!Number.isFinite(marker.startSec) || marker.startSec < 0) errors.push('start must be >= 0');
  if (!Number.isFinite(marker.endSec) || marker.endSec <= marker.startSec)
    errors.push('end must be after start');
  if (durationSec > 0 && marker.endSec > durationSec) errors.push('end beyond duration');
  return errors;
}

/** Insert or replace a manual marker by id; invalid markers are refused. */
export function upsertSkipMarker(
  markers: SkipMarker[],
  marker: SkipMarker,
  durationSec = 0,
): { markers: SkipMarker[]; errors: string[] } {
  const errors = validateSkipMarker(marker, durationSec);
  if (errors.length > 0) return { markers, errors };
  const next = markers.filter((entry) => entry.id !== marker.id);
  next.push({ ...marker, source: 'manual', label: marker.label?.trim() || marker.kind });
  next.sort((a, b) => a.startSec - b.startSec);
  return { markers: next, errors: [] };
}

export function removeSkipMarker(markers: SkipMarker[], id: string): SkipMarker[] {
  return markers.filter((entry) => entry.id !== id);
}

/**
 * Merge detected (chapter/heuristic) markers with manual edits: a manual
 * marker wins over any detected marker it overlaps, so user corrections
 * are never shadowed by heuristics.
 */
export function mergeSkipMarkers(detected: SkipMarker[], manual: SkipMarker[]): SkipMarker[] {
  const kept = detected.filter(
    (entry) => !manual.some((edit) => edit.startSec < entry.endSec && entry.startSec < edit.endSec),
  );
  return [...kept, ...manual].sort((a, b) => a.startSec - b.startSec);
}

export function exportSkipMarkers(markers: SkipMarker[]): string {
  return JSON.stringify({ version: 1, markers }, null, 2);
}

export function importSkipMarkers(
  json: string,
  durationSec = 0,
): { markers: SkipMarker[]; errors: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    ignoreCaughtError(
      'import skip markers',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return { markers: [], errors: ['not valid JSON'] };
  }
  const list = (parsed as { markers?: unknown })?.markers;
  if (!Array.isArray(list)) return { markers: [], errors: ['expected {version, markers[]}'] };
  const markers: SkipMarker[] = [];
  const errors: string[] = [];
  for (const entry of list as SkipMarker[]) {
    const problems = validateSkipMarker(entry, durationSec);
    if (problems.length > 0) errors.push(`${entry?.id ?? '?'}: ${problems.join(', ')}`);
    else markers.push({ ...entry, source: 'manual' });
  }
  markers.sort((a, b) => a.startSec - b.startSec);
  return { markers, errors };
}

/* ------------------------------------------------------ scene index -- */

export interface SceneIndexEntry {
  startSec: number;
  endSec: number;
  title: string;
  source: 'authored' | 'scene';
  thumbnailAtSec: number;
}

/**
 * Combined scene index: authored chapters plus scene cuts that fall at
 * least `minGapSec` from any existing entry, each with a thumbnail time
 * (entry midpoint, or every `thumbEverySec` inside long entries — the
 * first thumbnail time is the entry's, the schedule is returned too).
 */
export function sceneIndex(input: {
  chapters: Chapter[];
  sceneCuts: number[];
  durationSec: number;
  minGapSec?: number | undefined;
  thumbEverySec?: number | undefined;
}): { entries: SceneIndexEntry[]; thumbnailScheduleSec: number[] } {
  const minGap = input.minGapSec ?? 20;
  const duration = Math.max(0, input.durationSec || 0);
  const starts: Array<{ startSec: number; title: string; source: 'authored' | 'scene' }> =
    input.chapters.map((chapter) => ({
      startSec: chapter.startSec,
      title: chapter.title,
      source: 'authored' as const,
    }));
  if (starts.length === 0 || starts[0]!.startSec > 0)
    starts.unshift({ startSec: 0, title: 'Scene 1', source: 'scene' });
  let sceneCount = 0;
  for (const cut of [...input.sceneCuts].sort((a, b) => a - b)) {
    if (!Number.isFinite(cut) || cut <= 0 || (duration > 0 && cut >= duration)) continue;
    if (starts.some((entry) => Math.abs(entry.startSec - cut) < minGap)) continue;
    sceneCount += 1;
    starts.push({ startSec: cut, title: `Scene ${sceneCount + 1}`, source: 'scene' });
  }
  starts.sort((a, b) => a.startSec - b.startSec);
  const entries = starts.map((entry, index) => {
    const endSec = starts[index + 1]?.startSec ?? (duration || entry.startSec);
    return {
      startSec: round3(entry.startSec),
      endSec: round3(endSec),
      title: entry.title,
      source: entry.source,
      thumbnailAtSec: round3(
        entry.startSec + Math.min(5, Math.max(0, (endSec - entry.startSec) / 2)),
      ),
    };
  });
  const every = input.thumbEverySec ?? 30;
  const thumbnailScheduleSec: number[] = [];
  if (every > 0 && duration > 0)
    for (let at = every / 2; at < duration; at += every) thumbnailScheduleSec.push(round3(at));
  return { entries, thumbnailScheduleSec };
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

/**
 * Virtual timeline for an ordered edition: enabled, non-hidden chapters
 * play back-to-back, each resolving its segment UID (null = this file).
 * Missing segments stay as flagged gaps of their authored length so the
 * timeline never silently shifts.
 */
export function orderedTimeline(
  edition: Edition,
  segments: SegmentInfo[],
  ownDurationSec = 0,
): { entries: OrderedEntry[]; virtualDurationSec: number; missingSegmentUids: string[] } {
  const byUid = new Map(segments.map((segment) => [segment.uid, segment]));
  const entries: OrderedEntry[] = [];
  const missing = new Set<string>();
  let cursor = 0;
  for (const chapter of edition.chapters) {
    if (chapter.hidden || chapter.enabled === false) continue;
    const segment = chapter.segmentUid ? byUid.get(chapter.segmentUid) : undefined;
    const segmentDuration = chapter.segmentUid ? (segment?.durationSec ?? 0) : ownDurationSec;
    const missingSegment = Boolean(chapter.segmentUid) && !segment;
    if (missingSegment && chapter.segmentUid) missing.add(chapter.segmentUid);
    const sourceStart = Math.max(0, chapter.startSec || 0);
    let sourceEnd =
      chapter.endSec != null && chapter.endSec > sourceStart
        ? chapter.endSec
        : segmentDuration > sourceStart
          ? segmentDuration
          : sourceStart;
    if (segmentDuration > 0) sourceEnd = Math.min(sourceEnd, segmentDuration);
    const length = Math.max(0, sourceEnd - sourceStart);
    entries.push({
      index: entries.length,
      title: chapter.title?.trim() || `Chapter ${entries.length + 1}`,
      segmentUid: chapter.segmentUid ?? null,
      virtualStartSec: round3(cursor),
      virtualEndSec: round3(cursor + length),
      sourceStartSec: round3(sourceStart),
      sourceEndSec: round3(sourceEnd),
      missingSegment,
    });
    cursor += length;
  }
  return {
    entries,
    virtualDurationSec: round3(cursor),
    missingSegmentUids: [...missing],
  };
}

/** Map a virtual (edition) position back to its source segment + offset. */
export function mapVirtualPosition(
  entries: OrderedEntry[],
  virtualSec: number,
): { entry: OrderedEntry; sourceSec: number } | null {
  const at = Math.max(0, virtualSec || 0);
  for (const entry of entries) {
    if (at >= entry.virtualStartSec && at < entry.virtualEndSec)
      return { entry, sourceSec: round3(entry.sourceStartSec + (at - entry.virtualStartSec)) };
  }
  const last = entries[entries.length - 1];
  if (last && at >= last.virtualEndSec) return { entry: last, sourceSec: last.sourceEndSec };
  return null;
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

export function editionCatalogue(
  editions: Edition[],
  segments: SegmentInfo[],
  ownDurationSec = 0,
): { editions: EditionSummary[]; selectedId: string | null } {
  const summaries = editions
    .filter((edition) => !edition.hidden)
    .map((edition) => {
      const timeline = orderedTimeline(edition, segments, ownDurationSec);
      return {
        id: edition.id,
        label: edition.label,
        ordered: edition.ordered,
        isDefault: Boolean(edition.isDefault),
        chapterCount: timeline.entries.length,
        virtualDurationSec: timeline.virtualDurationSec,
        missingSegmentUids: timeline.missingSegmentUids,
        playable: timeline.missingSegmentUids.length === 0 && timeline.entries.length > 0,
      };
    });
  const selected =
    summaries.find((edition) => edition.isDefault && edition.playable) ??
    summaries.find((edition) => edition.playable) ??
    summaries[0] ??
    null;
  return { editions: summaries, selectedId: selected?.id ?? null };
}

/** Preferred edition wins when playable; otherwise catalogue selection. */
export function selectEdition(
  editions: Edition[],
  segments: SegmentInfo[],
  preferredId?: string | null,
  ownDurationSec = 0,
): EditionSummary | null {
  const catalogue = editionCatalogue(editions, segments, ownDurationSec);
  const preferred = preferredId
    ? catalogue.editions.find((edition) => edition.id === preferredId && edition.playable)
    : undefined;
  return (
    preferred ?? catalogue.editions.find((edition) => edition.id === catalogue.selectedId) ?? null
  );
}

/* ------------------------------------------------- export / import -- */

const escapeFfmetadata = (value: string) => value.replace(/([=;#\\\n])/g, '\\$1');

/** ffmetadata chapter block (ffmpeg `-i chapters.txt -map_metadata`). */
export function chaptersToFfmetadata(chapters: Chapter[]): string {
  const blocks = chapters.map(
    (chapter) =>
      `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${Math.round(chapter.startSec * 1000)}\nEND=${Math.round(chapter.endSec * 1000)}\ntitle=${escapeFfmetadata(chapter.title)}`,
  );
  return `;FFMETADATA1\n${blocks.join('\n')}\n`;
}

/** Parse ffmetadata `[CHAPTER]` blocks back into raw chapters. */
export function parseFfmetadataChapters(text: string): RawChapter[] {
  const chapters: RawChapter[] = [];
  let current: { start?: number; end?: number; title?: string; timebase: number } | null = null;
  const flush = () => {
    if (current && current.start != null)
      chapters.push({
        startSec: round3(current.start * current.timebase),
        endSec: current.end != null ? round3(current.end * current.timebase) : null,
        title: current.title ?? null,
      });
    current = null;
  };
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '[CHAPTER]') {
      flush();
      current = { timebase: 1 / 1000 };
      continue;
    }
    if (!current) continue;
    const match = /^([^=]+)=(.*)$/.exec(trimmed);
    if (!match) continue;
    const [, key, value] = match as unknown as [string, string, string];
    if (key === 'TIMEBASE') {
      const [num, den] = value.split('/').map(Number);
      if (num && den) current.timebase = num / den;
    } else if (key === 'START') current.start = Number(value);
    else if (key === 'END') current.end = Number(value);
    else if (key === 'title') current.title = value.replace(/\\([=;#\\])/g, '$1');
  }
  flush();
  return chapters;
}

const vttTime = (sec: number) => {
  const total = Math.max(0, sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  const s = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
};

/** WebVTT chapters track (`kind="chapters"`). */
export function chaptersToWebVtt(chapters: Chapter[]): string {
  const cues = chapters.map(
    (chapter) =>
      `${vttTime(chapter.startSec)} --> ${vttTime(Math.max(chapter.endSec, chapter.startSec + 0.001))}\n${chapter.title}`,
  );
  return `WEBVTT\n\n${cues.join('\n\n')}\n`;
}
