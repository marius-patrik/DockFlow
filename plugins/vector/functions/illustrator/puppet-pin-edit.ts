/**
 * Puppet Warp on-canvas pin editing engine (parity §14, PLAN row 40):
 * the geometry and edit resolution a canvas overlay needs to work pins
 * directly — handle positions in draw (back-to-front) order, front-most
 * hit-testing where pins overlap, click resolution (add a pin on empty
 * artwork, grab an existing pin instead of stacking a duplicate,
 * Alt-click deletes), pin drag with Shift 45° constraint, and the pin
 * depth operations (bring forward / send backward / to front / to back)
 * behind the control-panel depth buttons. Pure, shared client/server;
 * canvas overlay rendering remains.
 *
 * Pins live on the `puppet-warp` live effect in normalised bounds
 * coords (`from` = rest position, `to` = moved position, `depth` =
 * overlap order, higher is in front). Depth edits rewrite depths as
 * dense ranks 0..n-1 so overlap order is total and stable; the
 * depth-weighted overlap in evaluation (`effects.ts`) then weights the
 * front pin most, matching `puppetPinOrder` in `transform-system.ts`.
 */

import type { Rect } from './artboard-view';
import { defaultEffect } from './effect-catalog';
import {
  nodeBounds,
  type Vec,
  type VectorDocument,
} from './model';
import {
  puppetPinOrder,
  type PuppetPin,
} from './transform-system';
export type { PuppetPin };

/** Sanity cap so a runaway click stream cannot grow pins unbounded. */
export const PUPPET_PIN_LIMIT = 500;

export interface PuppetPinHandle {
  id: string;
  /** Index into the effect's pins array. */
  index: number;
  /** Current pin position (`to`) in document coords — where it is drawn/grabbed. */
  point: Vec;
  /** Rest position (`from`) in document coords. */
  restPoint: Vec;
  /** Effective depth (explicit depth, else array order). */
  depth: number;
  /** Back-to-front rank, 0 = back-most. */
  rank: number;
  /** True for the front-most pin (drawn last, hit-tested first). */
  front: boolean;
  /** True once the pin has been dragged away from its rest position. */
  moved: boolean;
}

export type PuppetPinDepthDirection = 'forward' | 'backward' | 'front' | 'back';

export type PuppetPinEdit =
  /** Add a pin at a normalised bounds position; it becomes front-most. */
  | { kind: 'add'; at: Vec }
  /** Drag a pin to a normalised position; Shift snaps to 45° from rest. */
  | { kind: 'move'; index: number; to: Vec; shift?: boolean | undefined }
  | { kind: 'delete'; index: number }
  /** Return a pin to its rest position without removing it. */
  | { kind: 'reset'; index: number }
  | { kind: 'depth'; index: number; direction: PuppetPinDepthDirection }
  | { kind: 'clear' };

export interface PuppetPinEditResult {
  pins: PuppetPin[];
  /** Affected pin index after the edit, or null (clear / refusal). */
  index: number | null;
  /** Named refusal when the edit did not apply; pins are then unchanged. */
  refusal: string | null;
}

export interface PuppetPinClickResolution {
  action: 'add' | 'grab' | 'delete' | 'refuse';
  /** Pin to grab/delete, or the index a new pin will occupy. */
  index: number | null;
  /** Normalised position for an added pin. */
  at: Vec | null;
  refusal: string | null;
}

const finiteVec = (point: Vec): boolean => Number.isFinite(point.x) && Number.isFinite(point.y);
const validBounds = (bounds: Rect): boolean =>
  finiteVec(bounds) &&
  Number.isFinite(bounds.width) &&
  Number.isFinite(bounds.height) &&
  bounds.width > 0 &&
  bounds.height > 0;

const effectiveDepth = (pin: PuppetPin, index: number): number =>
  Number.isFinite(pin.depth) ? (pin.depth as number) : index;

/** Pins back-to-front as `{ pin, index }`, ties broken by array order. */
function orderedPins(pins: PuppetPin[]): { pin: PuppetPin; index: number }[] {
  return puppetPinOrder(pins).map((index) => ({ pin: pins[index] as PuppetPin, index }));
}

/** Rewrite depths as dense back-to-front ranks, preserving pin order. */
export function normalizePuppetPinDepths(pins: PuppetPin[]): PuppetPin[] {
  const next = pins.map((pin) => ({ ...pin }));
  orderedPins(pins).forEach(({ index }, rank) => {
    const pin = next[index];
    if (pin) pin.depth = rank;
  });
  return next;
}

/** Handle positions a canvas overlay draws, back-to-front. */
export function puppetPinHandles(pins: PuppetPin[], bounds: Rect): PuppetPinHandle[] {
  if (!validBounds(bounds)) return [];
  const toDoc = (p: Vec): Vec => ({
    x: bounds.x + p.x * bounds.width,
    y: bounds.y + p.y * bounds.height,
  });
  return orderedPins(pins).map(({ pin, index }, rank) => ({
    id: `puppet-pin-${index}`,
    index,
    point: toDoc(pin.to),
    restPoint: toDoc(pin.from),
    depth: effectiveDepth(pin, index),
    rank,
    front: rank === pins.length - 1,
    moved: pin.to.x !== pin.from.x || pin.to.y !== pin.from.y,
  }));
}

/**
 * Front-most pin within `radius` document units of `point`, so clicking
 * an overlap grabs the pin the user sees on top. Null on empty artwork.
 */
export function hitTestPuppetPin(
  pins: PuppetPin[],
  bounds: Rect,
  point: Vec,
  radius = 8,
): number | null {
  if (!validBounds(bounds) || !finiteVec(point) || !(radius >= 0)) return null;
  const handles = puppetPinHandles(pins, bounds);
  for (let i = handles.length - 1; i >= 0; i--) {
    const handle = handles[i] as PuppetPinHandle;
    if (Math.hypot(handle.point.x - point.x, handle.point.y - point.y) <= radius)
      return handle.index;
  }
  return null;
}

/**
 * Resolve a Puppet tool click: on a pin it grabs that pin (Alt-click
 * deletes it); on empty artwork inside the bounds it adds a new pin
 * there; outside the bounds it refuses by name.
 */
export function resolvePuppetPinClick(
  pins: PuppetPin[],
  bounds: Rect,
  point: Vec,
  options: { alt?: boolean | undefined; radius?: number | undefined } = {},
): PuppetPinClickResolution {
  if (!finiteVec(point))
    return { action: 'refuse', index: null, at: null, refusal: 'non-finite-point' };
  if (!validBounds(bounds))
    return { action: 'refuse', index: null, at: null, refusal: 'degenerate-bounds' };
  const hit = hitTestPuppetPin(pins, bounds, point, options.radius);
  if (hit !== null)
    return { action: options.alt ? 'delete' : 'grab', index: hit, at: null, refusal: null };
  if (options.alt)
    return { action: 'refuse', index: null, at: null, refusal: 'no-pin-at-point' };
  const at = {
    x: (point.x - bounds.x) / bounds.width,
    y: (point.y - bounds.y) / bounds.height,
  };
  if (at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1)
    return { action: 'refuse', index: null, at: null, refusal: 'outside-artwork-bounds' };
  if (pins.length >= PUPPET_PIN_LIMIT)
    return { action: 'refuse', index: null, at: null, refusal: 'pin-limit-reached' };
  return { action: 'add', index: pins.length, at, refusal: null };
}

/** Snap a drag target to 45° increments around the pin's rest position. */
function constrainTo45(from: Vec, to: Vec): Vec {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return to;
  const step = Math.PI / 4;
  const angle = Math.round(Math.atan2(dy, dx) / step) * step;
  return { x: from.x + length * Math.cos(angle), y: from.y + length * Math.sin(angle) };
}

const refuse = (pins: PuppetPin[], refusal: string): PuppetPinEditResult => ({
  pins,
  index: null,
  refusal,
});

/** Apply one pin edit; refusals are named and leave pins unchanged. */
export function applyPuppetPinEdit(pins: PuppetPin[], edit: PuppetPinEdit): PuppetPinEditResult {
  switch (edit.kind) {
    case 'add': {
      if (!finiteVec(edit.at)) return refuse(pins, 'non-finite-point');
      if (pins.length >= PUPPET_PIN_LIMIT) return refuse(pins, 'pin-limit-reached');
      const depth = pins.reduce((max, pin, i) => Math.max(max, effectiveDepth(pin, i)), -1) + 1;
      const pin: PuppetPin = { from: { ...edit.at }, to: { ...edit.at }, depth };
      return { pins: [...pins, pin], index: pins.length, refusal: null };
    }
    case 'clear':
      return pins.length === 0
        ? refuse(pins, 'no-pins')
        : { pins: [], index: null, refusal: null };
    case 'move':
    case 'delete':
    case 'reset':
    case 'depth': {
      const pin = pins[edit.index];
      if (!pin) return refuse(pins, 'pin-index-out-of-range');
      if (edit.kind === 'delete')
        return {
          pins: normalizePuppetPinDepths(pins.filter((_, i) => i !== edit.index)),
          index: null,
          refusal: null,
        };
      if (edit.kind === 'reset')
        return {
          pins: pins.map((p, i) => (i === edit.index ? { ...p, to: { ...p.from } } : p)),
          index: edit.index,
          refusal: null,
        };
      if (edit.kind === 'move') {
        if (!finiteVec(edit.to)) return refuse(pins, 'non-finite-point');
        const to = edit.shift ? constrainTo45(pin.from, edit.to) : { ...edit.to };
        return {
          pins: pins.map((p, i) => (i === edit.index ? { ...p, to } : p)),
          index: edit.index,
          refusal: null,
        };
      }
      // Depth: reorder back-to-front, then write dense ranks back.
      const order = orderedPins(pins).map(({ index }) => index);
      const rank = order.indexOf(edit.index);
      if ((edit.direction === 'forward' || edit.direction === 'front') && rank === order.length - 1)
        return refuse(pins, 'pin-already-front');
      if ((edit.direction === 'backward' || edit.direction === 'back') && rank === 0)
        return refuse(pins, 'pin-already-back');
      order.splice(rank, 1);
      const target =
        edit.direction === 'front'
          ? order.length
          : edit.direction === 'back'
            ? 0
            : edit.direction === 'forward'
              ? rank + 1
              : rank - 1;
      order.splice(target, 0, edit.index);
      const next = pins.map((p) => ({ ...p }));
      order.forEach((pinIndex, newRank) => {
        const entry = next[pinIndex];
        if (entry) entry.depth = newRank;
      });
      return { pins: next, index: edit.index, refusal: null };
    }
  }
}

export interface PuppetPinDocumentResult {
  document: VectorDocument;
  handles: PuppetPinHandle[];
  index: number | null;
  refusal: string | null;
}

/**
 * Apply a pin edit to a node's `puppet-warp` effect. Adding the first
 * pin creates the effect with the catalogue defaults (the Puppet tool
 * click flow); other edits on a node without the effect refuse by name.
 */
export function applyPuppetPinEditToDocument(
  doc: VectorDocument,
  nodeId: string,
  edit: PuppetPinEdit,
): PuppetPinDocumentResult {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node) return { document: doc, handles: [], index: null, refusal: 'node-not-found' };
  const bounds = nodeBounds(node);
  const effect = (node.appearance.effects ?? []).find((e) => e.kind === 'puppet-warp');
  if (node.locked)
    return {
      document: doc,
      handles: effect?.kind === 'puppet-warp' ? puppetPinHandles(effect.pins, bounds) : [],
      index: null,
      refusal: 'node-locked',
    };
  if (!effect || effect.kind !== 'puppet-warp') {
    if (edit.kind !== 'add')
      return { document: doc, handles: [], index: null, refusal: 'no-puppet-warp-effect' };
    const created = defaultEffect('puppet-warp');
    if (created.kind !== 'puppet-warp')
      return { document: doc, handles: [], index: null, refusal: 'no-puppet-warp-effect' };
    const result = applyPuppetPinEdit([], edit);
    if (result.refusal)
      return { document: doc, handles: [], index: null, refusal: result.refusal };
    const withEffect = { ...created, pins: result.pins };
    return {
      document: {
        ...doc,
        nodes: doc.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                appearance: {
                  ...n.appearance,
                  effects: [...(n.appearance.effects ?? []), withEffect],
                },
              }
            : n,
        ),
      },
      handles: puppetPinHandles(result.pins, bounds),
      index: result.index,
      refusal: null,
    };
  }
  const result = applyPuppetPinEdit(effect.pins, edit);
  if (result.refusal)
    return {
      document: doc,
      handles: puppetPinHandles(effect.pins, bounds),
      index: null,
      refusal: result.refusal,
    };
  return {
    document: {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              appearance: {
                ...n.appearance,
                effects: (n.appearance.effects ?? []).map((e) =>
                  e.id === effect.id && e.kind === 'puppet-warp' ? { ...e, pins: result.pins } : e,
                ),
              },
            }
          : n,
      ),
    },
    handles: puppetPinHandles(result.pins, bounds),
    index: result.index,
    refusal: null,
  };
}
