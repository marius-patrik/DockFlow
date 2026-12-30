import { useEffect, useId } from 'react';
import type { ToolbarAction } from '@/lib/toolbar';

/**
 * Focused-target layer of the global toolbar (.agents/notes/requirements/global-toolbar.md).
 *
 * The active panel contributes its tools via `useToolbarContributions`;
 * the thing focused *inside* that panel (selected file, grid cell,
 * diagram node, git change, editor selection, …) contributes contextual
 * actions via `useToolbarFocus` from the component that owns the
 * selection state. The global toolbar renders focused actions first,
 * then the panel's, deduped by id with the focused layer winning.
 *
 * One focused target exists at a time: the most recent registration
 * (by identity change) wins, registrations clean up on unmount or when
 * the hook receives null, and focus belonging to a non-active panel
 * renders nothing.
 */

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

interface FocusRegistration {
  focus: ToolbarFocus;
  signature: string;
  /** Registration order by identity change; highest is current. */
  seq: number;
}

const registrations = new Map<string, FocusRegistration>();
const listeners = new Set<() => void>();
let version = 0;
let seqCounter = 0;

function emit() {
  version += 1;
  for (const listener of listeners) listener();
}

function signatureOf(focus: ToolbarFocus): string {
  return JSON.stringify(focus, (key, value: unknown) =>
    key === 'onSelect' || key === 'icon' ? undefined : value,
  );
}

/**
 * Insert/replace one instance's focus registration. A new identity
 * (panelId + key) becomes the current target; re-registering the same
 * identity only refreshes closures. Exported for the smoke test; panels
 * use the hook.
 */
export function upsertToolbarFocus(instanceKey: string, focus: ToolbarFocus | null): void {
  if (!focus) {
    if (registrations.delete(instanceKey)) emit();
    return;
  }
  const signature = signatureOf(focus);
  const existing = registrations.get(instanceKey);
  const sameIdentity =
    existing !== undefined &&
    existing.focus.panelId === focus.panelId &&
    existing.focus.key === focus.key;
  seqCounter += sameIdentity ? 0 : 1;
  registrations.set(instanceKey, {
    focus,
    signature,
    seq: sameIdentity ? existing.seq : seqCounter,
  });
  if (!existing || existing.signature !== signature || !sameIdentity) emit();
}

export function removeToolbarFocus(instanceKey: string): void {
  if (registrations.delete(instanceKey)) emit();
}

/** The current focused target, or null. Panel filtering is the caller's. */
export function getToolbarFocus(): ToolbarFocus | null {
  let current: FocusRegistration | null = null;
  for (const registration of registrations.values()) {
    if (!current || registration.seq > current.seq) current = registration;
  }
  return current?.focus ?? null;
}

export function subscribeToolbarFocus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function toolbarFocusVersion(): number {
  return version;
}

/**
 * Register the focused target inside a panel. Call on every render with
 * fresh closures (or null when nothing is selected); structural changes
 * notify subscribers, closure-only changes swap silently.
 */
export function useToolbarFocus(focus: ToolbarFocus | null): void {
  const instanceKey = useId();
  useEffect(() => {
    upsertToolbarFocus(instanceKey, focus);
  });
  useEffect(() => () => removeToolbarFocus(instanceKey), [instanceKey]);
}

/**
 * Merge focused actions ahead of panel actions: focused ids win, and the
 * first surviving panel action carries the separator between the layers.
 */
export function mergeFocusedActions(
  focused: ToolbarAction[],
  panel: ToolbarAction[],
): ToolbarAction[] {
  if (focused.length === 0) return panel;
  const focusedIds = new Set(focused.map((action) => action.id));
  const rest = panel.filter((action) => !focusedIds.has(action.id));
  if (rest.length === 0) return focused;
  const [first, ...others] = rest;
  return [...focused, { ...first!, separatorBefore: true }, ...others];
}
