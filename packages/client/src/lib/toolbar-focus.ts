import type { ToolbarAction } from '@/lib/toolbar';

export interface ToolbarFocus {
  /** Dockview panel id the target belongs to. */
  panelId: string;
  /** Stable identity of the focused thing, e.g. `file:packages/client/src/App.tsx`. */
  key: string;
  /** Target kind, aligned with context-target types (`file`, `db-cell`, …). */
  type: string;
  /** Human label shown as the toolbar's target chip. */
  label: string;
  actions: ToolbarAction[];
}

export interface FocusRegistration {
  focus: ToolbarFocus;
  signature: string;
  /** Registration order by identity change; highest is current. */
  seq: number;
}

export const registrations = new Map<string, FocusRegistration>();

export const listeners = new Set<() => void>();

/** Mutable focus version shared by the split toolbar-focus units. */
export const toolbarFocusState: { version: number } = { version: 0 };
