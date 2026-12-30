/**
 * Video playback & timeline depth engine (VLC parity §5/§6, slice 36):
 * pure decisions — stop behaviour, queue loop/shuffle, master volume,
 * OSD style/message plan, renderer status, live-DVR window + timeshift
 * buffer, timeline bookmarks, seek strategy. No DOM: unit-tested.
 */

import type { PartialUndefined } from '@dockflow/lib/omit-undefined';

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/* Stop ------------------------------------------------------------------ */

export type StopBehaviour = 'keep-position' | 'clear-position';

export function stopPlan(positionSec: number, behaviour: StopBehaviour) {
  const position = clamp(positionSec, 0, Number.MAX_SAFE_INTEGER, 0);
  return behaviour === 'clear-position'
    ? { action: 'stop' as const, seekToSec: 0, resumeSec: 0, keepsPosition: false }
    : { action: 'stop' as const, seekToSec: position, resumeSec: position, keepsPosition: true };
}

/* Queue modes ----------------------------------------------------------- */

export type LoopMode = 'off' | 'one' | 'all';

/** Deterministic seeded shuffle (mulberry32); current item stays first. */
export function shuffleOrder(length: number, currentIndex: number, seed: number): number[] {
  const count = Math.max(0, Math.floor(clamp(length, 0, 100_000, 0)));
  const order = Array.from({ length: count }, (_, i) => i);
  let state = (Math.floor(clamp(seed, 0, 2 ** 31, 1)) || 1) >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  const current = Math.floor(clamp(currentIndex, 0, Math.max(0, count - 1), 0));
  const at = order.indexOf(current);
  if (at > 0) {
    order.splice(at, 1);
    order.unshift(current);
  }
  return order;
}

export function nextQueueItem(input: {
  length: number;
  index: number;
  loop: LoopMode;
  shuffle: boolean;
  seed?: number | undefined;
  history?: number[] | undefined;
}): { index: number | null; reason: string } {
  const length = Math.max(0, Math.floor(clamp(input.length, 0, 100_000, 0)));
  if (length === 0) return { index: null, reason: 'queue empty' };
  const index = Math.floor(clamp(input.index, 0, length - 1, 0));
  if (input.loop === 'one') return { index, reason: 'loop one' };
  if (input.shuffle && length > 1) {
    const order = shuffleOrder(length, index, input.seed ?? 1);
    const played = new Set([...(input.history ?? []), index]);
    const candidate = order.find((i) => !played.has(i));
    if (candidate !== undefined) return { index: candidate, reason: 'shuffle' };
    if (input.loop === 'all') {
      const again = order.find((i) => i !== index) ?? index;
      return { index: again, reason: 'shuffle reshuffled (loop all)' };
    }
    return { index: null, reason: 'shuffle exhausted' };
  }
  if (index + 1 < length) return { index: index + 1, reason: 'next' };
  if (input.loop === 'all') return { index: 0, reason: 'loop all' };
  return { index: null, reason: 'end of queue' };
}

/* Master volume --------------------------------------------------------- */

export function effectiveVolume(input: {
  panelVolume: number;
  masterVolume: number;
  panelMuted?: boolean | undefined;
  masterMuted?: boolean | undefined;
}) {
  const panel = clamp(input.panelVolume, 0, 1.5, 1);
  const master = clamp(input.masterVolume, 0, 1.5, 1);
  const muted = Boolean(input.panelMuted || input.masterMuted);
  const gain = muted ? 0 : panel * master;
  return {
    panelVolume: panel,
    masterVolume: master,
    muted,
    gain: Math.round(gain * 1000) / 1000,
    percent: Math.round(gain * 100),
    decibels: gain > 0 ? Math.round(20 * Math.log10(gain) * 10) / 10 : null,
  };
}

/* OSD ------------------------------------------------------------------- */

export type OsdPosition = 'top-left' | 'top-center' | 'bottom-left' | 'bottom-center';

export interface OsdStyle {
  enabled: boolean;
  position: OsdPosition;
  durationMs: number;
  fontScale: number;
  opacity: number;
}

export function normalizeOsdStyle(input: PartialUndefined<OsdStyle> | null | undefined): OsdStyle {
  const positions: OsdPosition[] = ['top-left', 'top-center', 'bottom-left', 'bottom-center'];
  return {
    enabled: input?.enabled !== false,
    position: positions.includes(input?.position as OsdPosition)
      ? (input?.position as OsdPosition)
      : 'top-left',
    durationMs: Math.round(clamp(input?.durationMs ?? 2000, 500, 10_000, 2000)),
    fontScale: clamp(input?.fontScale ?? 1, 0.5, 3, 1),
    opacity: clamp(input?.opacity ?? 0.9, 0.1, 1, 0.9),
  };
}

export function osdMessage(kind: string, value: string, style: PartialUndefined<OsdStyle> | null) {
  const normalized = normalizeOsdStyle(style);
  return {
    show: normalized.enabled && value.trim().length > 0,
    kind: kind.slice(0, 40),
    text: value.slice(0, 200),
    ...normalized,
  };
}

/* Renderer status ------------------------------------------------------- */

export function rendererStatus(input: {
  surface: 'browser' | 'pip' | 'tauri';
  hardwareDecode?: boolean | null | undefined;
}) {
  const labels = {
    browser: 'Browser video surface',
    pip: 'Picture-in-picture surface',
    tauri: 'Tauri native renderer',
  } as const;
  return {
    surface: input.surface,
    label: labels[input.surface],
    hardwareDecode:
      input.hardwareDecode === true
        ? 'hardware'
        : input.hardwareDecode === false
          ? 'software'
          : 'unknown',
    note:
      input.surface === 'tauri'
        ? 'Native renderer; codec set depends on platform media stack.'
        : 'Browser renderer; codec set depends on browser media stack.',
  };
}

/* Live DVR + timeshift -------------------------------------------------- */

export function liveDvr(input: {
  windowStartSec: number;
  liveEdgeSec: number;
  positionSec: number;
  liveThresholdSec?: number | undefined;
}) {
  const start = clamp(input.windowStartSec, 0, Number.MAX_SAFE_INTEGER, 0);
  const edge = Math.max(start, clamp(input.liveEdgeSec, 0, Number.MAX_SAFE_INTEGER, start));
  const position = clamp(input.positionSec, start, edge, edge);
  const behindLiveSec = Math.round((edge - position) * 10) / 10;
  const threshold = clamp(input.liveThresholdSec ?? 10, 0, 600, 10);
  return {
    windowStartSec: start,
    liveEdgeSec: edge,
    windowSec: Math.round((edge - start) * 10) / 10,
    positionSec: position,
    behindLiveSec,
    atLiveEdge: behindLiveSec <= threshold,
    canSeekBack: position > start,
    jumpToLiveSec: edge,
  };
}

export function timeshiftPlan(input: {
  pausedForSec: number;
  bitrateKbps: number;
  capMinutes?: number | undefined;
}) {
  const paused = clamp(input.pausedForSec, 0, 86_400, 0);
  const bitrate = clamp(input.bitrateKbps, 0, 200_000, 0);
  const capSec = clamp(input.capMinutes ?? 120, 1, 1440, 120) * 60;
  const bufferedSec = Math.min(paused, capSec);
  return {
    bufferedSec,
    capSec,
    capped: paused > capSec,
    droppedSec: Math.max(0, paused - capSec),
    estimatedBytes: Math.round((bufferedSec * bitrate * 1000) / 8),
    resumeBehindLiveSec: bufferedSec,
  };
}

/* Timeline bookmarks ---------------------------------------------------- */

export interface TimelineBookmark {
  atSec: number;
  label: string;
}

export function timelineBookmarks(
  bookmarks: TimelineBookmark[],
  durationSec: number,
): (TimelineBookmark & { percent: number })[] {
  const duration = clamp(durationSec, 0, Number.MAX_SAFE_INTEGER, 0);
  const seen = new Set<number>();
  return bookmarks
    .filter(
      (b) => Number.isFinite(b.atSec) && b.atSec >= 0 && (duration === 0 || b.atSec <= duration),
    )
    .map((b) => ({
      atSec: Math.round(b.atSec * 10) / 10,
      label: String(b.label ?? '').slice(0, 120),
    }))
    .sort((a, b) => a.atSec - b.atSec)
    .filter((b) => (seen.has(b.atSec) ? false : (seen.add(b.atSec), true)))
    .slice(0, 500)
    .map((b) => ({
      ...b,
      percent: duration > 0 ? Math.round((b.atSec / duration) * 1000) / 10 : 0,
    }));
}

export function nearestBookmark(
  bookmarks: TimelineBookmark[],
  positionSec: number,
  direction: 1 | -1,
): TimelineBookmark | null {
  const sorted = timelineBookmarks(bookmarks, Number.MAX_SAFE_INTEGER);
  if (direction > 0) return sorted.find((b) => b.atSec > positionSec + 0.05) ?? null;
  return [...sorted].reverse().find((b) => b.atSec < positionSec - 0.05) ?? null;
}

/* Seek strategy --------------------------------------------------------- */

export function seekStrategy(input: {
  targetSec: number;
  buffered: { startSec: number; endSec: number }[];
  transcoded: boolean;
  gopSec?: number | undefined;
}) {
  const target = clamp(input.targetSec, 0, Number.MAX_SAFE_INTEGER, 0);
  const inBuffer = input.buffered.some((r) => target >= r.startSec && target <= r.endSec);
  if (inBuffer)
    return { strategy: 'in-buffer' as const, startSec: target, reason: 'target buffered' };
  if (!input.transcoded)
    return {
      strategy: 'range-request' as const,
      startSec: target,
      reason: 'direct stream range seek',
    };
  const gop = clamp(input.gopSec ?? 2, 0.1, 30, 2);
  const keyframeSec = Math.floor(target / gop) * gop;
  return {
    strategy: 'restart-pipeline' as const,
    startSec: Math.round(keyframeSec * 10) / 10,
    reason: 'transcoded seek restarts at preceding keyframe',
  };
}
