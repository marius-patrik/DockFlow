/**
 * Shared mutable state for the layout subsystem (split from layout.ts):
 * the Dockview api handle, persistence wiring, windows meta, focus
 * history and open-target tracking. Sibling layout-* modules read these
 * live bindings and write through the setters; layout.ts re-exports the
 * public API so importers are unchanged.
 */
import type { DockviewApi } from 'dockview-react';
import { useSyncExternalStore } from 'react';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { defaultWindowsMeta } from '@/lib/window-manager/default-windows-meta';
import { emptyFocusHistory } from '@/lib/window-manager/empty-focus-history';
import type { WindowsMeta } from '@/lib/window-manager/workspace-model';
import type { LayoutBlob } from '@/store/app-store';

export type DockGroup = DockviewApi['groups'][number];
export type EdgeAreaId = 'panel' | 'sidebar';
export type OpenTarget = { kind: 'edge'; area: EdgeAreaId } | { kind: 'group'; groupId: string };

export const globalSlot = globalThis as { __dockflowApi?: DockviewApi | null };
export let api: DockviewApi | null = globalSlot.__dockflowApi ?? null;
export function setApi(next: DockviewApi | null) {
  api = next;
}
export let disposables: Array<{ dispose: () => void }> = [];
export function setDisposables(next: Array<{ dispose: () => void }>) {
  disposables = next;
}
export let persistTimer: ReturnType<typeof setTimeout> | null = null;
export function setPersistTimer(next: ReturnType<typeof setTimeout> | null) {
  persistTimer = next;
}
/** Set by the app shell: pushes the layout blob to the account (Postgres). */
export let syncHandler: ((blob: LayoutBlob) => void) | null = null;
/** True while applying a layout programmatically, to avoid save loops. */
export let applying = false;
export function setApplying(next: boolean) {
  applying = next;
}

export function setLayoutSyncHandler(handler: ((blob: LayoutBlob) => void) | null) {
  syncHandler = handler;
}

/** Last active area for generic opens (see open-target doc in layout-edge-areas). */
export let lastOpenTarget: OpenTarget | null = null;
export function setLastOpenTarget(next: OpenTarget | null) {
  lastOpenTarget = next;
}
/** True for the remainder of the task in which an edge area closed:
 * Dockview's forced active-panel switch (layout + active events, in
 * either order) must not be recorded as a genuine area change. A real
 * user activation arrives in a later task, after the microtask reset. */
export let suppressTargetRecord = false;
export function setSuppressTargetRecord(next: boolean) {
  suppressTargetRecord = next;
}

const PINNED_PANEL_IDS_KEY = 'dockflow:pinnedPanelIds';
let pinnedPanelIdSet: Set<string> | null = null;
export function loadPinnedPanelIds(): Set<string> {
  if (pinnedPanelIdSet) return pinnedPanelIdSet;
  try {
    const raw = readScopedMirror(PINNED_PANEL_IDS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    pinnedPanelIdSet = new Set(
      Array.isArray(parsed)
        ? parsed
            .filter((id): id is string => typeof id === 'string')
            .map((id) => (id === 'chat' ? 'agent' : id))
        : [],
    );
  } catch {
    pinnedPanelIdSet = new Set();
  }
  return pinnedPanelIdSet;
}
export function savePinnedPanelIds() {
  try {
    writeScopedMirror(PINNED_PANEL_IDS_KEY, JSON.stringify([...loadPinnedPanelIds()]));
  } catch (error) {
    reportCaughtError('save pinned panel ids', error);
  }
}

export let windowsMeta: WindowsMeta = defaultWindowsMeta();
export let preservingWindowsMeta = false;
export function setPreservingWindowsMeta(next: boolean) {
  preservingWindowsMeta = next;
}
const windowsListeners = new Set<() => void>();

export function setWindowsMeta(next: WindowsMeta) {
  windowsMeta = next;
  for (const listener of windowsListeners) listener();
}

export function getWindowsMeta(): WindowsMeta {
  return windowsMeta;
}

export function useWindowsMeta(): WindowsMeta {
  return useSyncExternalStore(
    (listener) => {
      windowsListeners.add(listener);
      return () => windowsListeners.delete(listener);
    },
    getWindowsMeta,
    getWindowsMeta,
  );
}

/** Focus history + strict-focus state, written by syncStore (layout-sync)
 * and the focus policy (layout-windows). */
export let focusHistory = emptyFocusHistory();
export function setFocusHistory(next: typeof focusHistory) {
  focusHistory = next;
}
export let navigatingFocusHistory = false;
export function setNavigatingFocusHistory(next: boolean) {
  navigatingFocusHistory = next;
}
export let strictFocusCleared = false;
export function setStrictFocusCleared(next: boolean) {
  strictFocusCleared = next;
}
export let strictClearedPanelId: string | null = null;
export function setStrictClearedPanelId(next: string | null) {
  strictClearedPanelId = next;
}
