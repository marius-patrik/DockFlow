/**
 * Transform Again session (parity §14, PLAN row 40): the stateful layer
 * between the pure repeat engine (`transform-again.ts`) and the canvas —
 * what gets recorded, what the menu shows, when Ctrl+D fires, and when
 * the recording is cleared. Pure and shared client/server so the menu,
 * the keybinding and the auto-MCP procedure resolve identically; the
 * canvas component only forwards events and applies results.
 *
 * Illustrator semantics kept here:
 * - Only real transforms record; a no-op dialog never replaces the
 *   previous recording, so Ctrl+D keeps repeating the last real one.
 * - The recording survives selection changes (repeat onto new artwork)
 *   but not a document switch.
 * - Ctrl/Cmd+D fires on the canvas, including key auto-repeat (holding
 *   the chord walks copies); it never fires while typing, and
 *   Shift/Alt variants are different shortcuts, not Transform Again.
 */

import type { VectorDocument } from './model';
import {
  describeTransform,
  type LastTransform,
  recordTransform,
  type TransformAgainResult,
  transformAgain,
} from './transform-again';
import type {
  DialogTransform,
  DialogTransformOptions,
} from './transform-system';
export interface TransformAgainSession {
  last: LastTransform | null;
  /** Successful repeats since the current recording was made. */
  repeats: number;
  /** Document the recording belongs to; switching documents clears it. */
  documentId: string | null;
}

export function createTransformAgainSession(
  documentId: string | null = null,
): TransformAgainSession {
  return { last: null, repeats: 0, documentId };
}

export interface RecordSessionResult {
  session: TransformAgainSession;
  recorded: boolean;
  /** Named refusal when the transform did not record; null on success. */
  refusal: string | null;
}

/**
 * Record a dialog/drag transform into the session. A no-op or invalid
 * transform refuses by name and leaves the previous recording intact.
 */
export function recordSessionTransform(
  session: TransformAgainSession,
  spec: DialogTransform,
  options: DialogTransformOptions = {},
): RecordSessionResult {
  const last = recordTransform(spec, options);
  if (!last) return { session, recorded: false, refusal: 'no-op-transform' };
  return {
    session: { ...session, last, repeats: 0 },
    recorded: true,
    refusal: null,
  };
}

/** Point the session at a document; a different document clears the recording. */
export function switchTransformAgainDocument(
  session: TransformAgainSession,
  documentId: string | null,
): TransformAgainSession {
  if (session.documentId === documentId) return session;
  return createTransformAgainSession(documentId);
}

export interface TransformAgainMenuState {
  label: string;
  enabled: boolean;
  shortcut: 'mod+d';
  /** Why the item is disabled; null when enabled. */
  disabledReason: string | null;
}

export function transformAgainMenuState(
  session: TransformAgainSession,
  selectionCount: number,
): TransformAgainMenuState {
  const label = session.last
    ? `Transform Again: ${describeTransform(session.last.spec)}`
    : 'Transform Again';
  if (!session.last) {
    return { label, enabled: false, shortcut: 'mod+d', disabledReason: 'no-transform-recorded' };
  }
  if (selectionCount < 1) {
    return { label, enabled: false, shortcut: 'mod+d', disabledReason: 'no-selection' };
  }
  return { label, enabled: true, shortcut: 'mod+d', disabledReason: null };
}

export interface TransformAgainKeyEvent {
  key: string;
  ctrlKey?: boolean | undefined;
  metaKey?: boolean | undefined;
  altKey?: boolean | undefined;
  shiftKey?: boolean | undefined;
  /** Key auto-repeat while the chord is held; still invokes. */
  repeat?: boolean | undefined;
  /** What has focus; typing targets never trigger canvas shortcuts. */
  targetKind?: 'canvas' | 'input' | 'textarea' | 'content-editable' | 'other' | undefined;
}

export interface TransformAgainKeyResolution {
  action: 'invoke' | 'ignore';
  /** Named reason when ignored; null when invoking. */
  reason: string | null;
}

export function resolveTransformAgainKey(
  session: TransformAgainSession,
  event: TransformAgainKeyEvent,
  selectionCount: number,
): TransformAgainKeyResolution {
  const ignore = (reason: string): TransformAgainKeyResolution => ({
    action: 'ignore',
    reason,
  });
  if (
    event.targetKind === 'input' ||
    event.targetKind === 'textarea' ||
    event.targetKind === 'content-editable'
  ) {
    return ignore('typing-target');
  }
  if (event.key.toLowerCase() !== 'd') return ignore('not-transform-again-key');
  const mod = Boolean(event.ctrlKey) !== Boolean(event.metaKey);
  if (!mod) return ignore('missing-modifier');
  if (event.altKey || event.shiftKey) return ignore('modified-shortcut');
  const menu = transformAgainMenuState(session, selectionCount);
  if (!menu.enabled) return ignore(menu.disabledReason ?? 'disabled');
  return { action: 'invoke', reason: null };
}

export interface InvokeTransformAgainResult {
  session: TransformAgainSession;
  result: TransformAgainResult;
}

/**
 * Invoke Transform Again against the current selection. The recording
 * is kept for chaining; the repeat count only advances on success, and
 * a refusal leaves the session exactly as it was.
 */
export function invokeTransformAgain(
  session: TransformAgainSession,
  doc: VectorDocument,
  ids: string[],
  times = 1,
): InvokeTransformAgainResult {
  const result = transformAgain(doc, ids, session.last, times);
  if (result.applied === 0) return { session, result };
  return {
    session: { ...session, repeats: session.repeats + result.applied },
    result,
  };
}

/**
 * Junk-tolerant session normalisation for persisted/agent-supplied
 * state: unknown shapes collapse to an empty session, and a recording
 * only survives if it re-validates as a real transform.
 */
export function normalizeTransformAgainSession(input: unknown): TransformAgainSession {
  if (typeof input !== 'object' || input === null) return createTransformAgainSession();
  const raw = input as Record<string, unknown>;
  const documentId = typeof raw.documentId === 'string' ? raw.documentId : null;
  const repeats =
    typeof raw.repeats === 'number' && Number.isInteger(raw.repeats) && raw.repeats > 0
      ? raw.repeats
      : 0;
  const lastRaw =
    typeof raw.last === 'object' && raw.last !== null
      ? (raw.last as Record<string, unknown>)
      : null;
  if (!lastRaw || typeof lastRaw.spec !== 'object' || lastRaw.spec === null) {
    return { last: null, repeats: 0, documentId };
  }
  const pivot =
    typeof lastRaw.pivot === 'object' && lastRaw.pivot !== null
      ? (lastRaw.pivot as { x?: unknown; y?: unknown })
      : undefined;
  const last = recordTransform(lastRaw.spec as DialogTransform, {
    copy: lastRaw.copy === true,
    scaleStrokes: lastRaw.scaleStrokes === true,
    transformFills: lastRaw.transformFills !== false,
    pivot:
      pivot && typeof pivot.x === 'number' && typeof pivot.y === 'number'
        ? { x: pivot.x, y: pivot.y }
        : undefined,
    referencePoint:
      typeof lastRaw.referencePoint === 'number' &&
      Number.isInteger(lastRaw.referencePoint) &&
      lastRaw.referencePoint >= 0 &&
      lastRaw.referencePoint <= 8
        ? (lastRaw.referencePoint as LastTransform['referencePoint'])
        : undefined,
  });
  if (!last) return { last: null, repeats: 0, documentId };
  return { last, repeats, documentId };
}
