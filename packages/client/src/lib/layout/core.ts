/**
 * Shared mutable state for the layout subsystem (split from layout.ts):
 * the Dockview api handle, persistence wiring, windows meta, focus
 * history and open-target tracking. Sibling layout-* modules read these
 * live bindings and write through the setters; layout.ts re-exports the
 * public API so importers are unchanged.
 */
import type { DockviewApi } from 'dockview-react';

export type DockGroup = DockviewApi['groups'][number];

export type EdgeAreaId = 'panel' | 'sidebar';

export type OpenTarget = { kind: 'edge'; area: EdgeAreaId } | { kind: 'group'; groupId: string };

export const globalSlot = globalThis as { __dockflowApi?: DockviewApi | null };

export const PINNED_PANEL_IDS_KEY = 'dockflow:pinnedPanelIds';

export const windowsListeners = new Set<() => void>();
