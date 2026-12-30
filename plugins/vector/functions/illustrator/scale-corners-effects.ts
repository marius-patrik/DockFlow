/**
 * Scale Corners / Scale Strokes & Effects toggles (parity §14, PLAN
 * row 40): the two checkboxes on Illustrator's Scale dialog and the
 * matching General preferences. Pure, shared client/server; the Scale
 * dialog, Free Transform corner drags and the preference all resolve
 * through here so every scale path honours the same toggles.
 *
 * Defaults match Illustrator: Scale Corners on (live-shape corner
 * radii grow/shrink with the object), Scale Effects off (absolute
 * effect sizes — round-corners radius, offset-path offset, shadow
 * offset/blur, feather, … — keep their point values). Turning
 * corners off restores the exact pre-scale radii (permuted when the
 * scale flips an axis, so each radius stays on its visual corner);
 * turning effects on scales every absolute-size effect field, with
 * axis fields (shadow/tweak/transform offsets) following their own
 * axis and isotropic fields (radii, blur, size) following the
 * geometric mean, the same factor Scale Strokes uses. Percentage /
 * angle / count fields (warp bend, pucker amount, twist angle,
 * transform copies and its percent scale) never scale.
 */

import type {
  LiveEffect,
  VectorDocument,
  VectorNode,
} from './model';
import {
  applyDialogTransform,
  type DialogTransform,
  type ReferencePoint,
} from './transform-system';
export interface ScaleToggleOptions {
  pivot?: { x: number; y: number } | undefined;
  referencePoint?: ReferencePoint | undefined;
  copy?: boolean | undefined;
  scaleStrokes?: boolean | undefined;
  /** Default true (Illustrator default). */
  scaleCorners?: boolean | undefined;
  /** Default false (Illustrator default). */
  scaleEffects?: boolean | undefined;
}

export type ScaleWithTogglesResult =
  | {
      ok: true;
      document: VectorDocument;
      nodeIds: string[];
      /** Nodes whose corner radii were restored (corners off). */
      cornersRestored: number;
      /** Effect entries whose absolute sizes were scaled (effects on). */
      effectsScaled: number;
      unknownIds: string[];
    }
  | { ok: false; refusal: string };

type Radii = [number, number, number, number];

/** Permute TL/TR/BR/BL radii for axis flips so radii stay visual. */
export function permuteRadiiForFlip(radii: Radii, flipX: boolean, flipY: boolean): Radii {
  let [tl, tr, br, bl] = radii;
  if (flipX) [tl, tr, br, bl] = [tr, tl, bl, br];
  if (flipY) [tl, tr, br, bl] = [bl, br, tr, tl];
  return [tl, tr, br, bl];
}

/**
 * Scale one live effect's absolute-size fields. `sx`/`sy` are signed
 * axis factors (offsets flip with the object); `iso` is the positive
 * geometric-mean factor for radii/blur/sizes. Returns the same entry
 * when nothing in it is absolute-sized.
 */
export function scaleEffectSizes(
  effect: LiveEffect,
  sx: number,
  sy: number,
  iso: number,
): LiveEffect {
  switch (effect.kind) {
    case 'roughen':
      return { ...effect, size: effect.size * iso, detail: effect.detail * iso };
    case 'zigzag':
      return { ...effect, size: effect.size * iso };
    case 'scribble':
      return { ...effect, strokeWidth: effect.strokeWidth * iso, spacing: effect.spacing * iso };
    case 'tweak':
      return { ...effect, horizontal: effect.horizontal * sx, vertical: effect.vertical * sy };
    case 'transform':
      return { ...effect, moveX: effect.moveX * sx, moveY: effect.moveY * sy };
    case 'convert-to-shape':
      return effect.mode === 'absolute'
        ? {
            ...effect,
            width: effect.width * Math.abs(sx),
            height: effect.height * Math.abs(sy),
            radius: effect.radius * iso,
          }
        : effect;
    case 'round-corners':
    case 'feather':
      return { ...effect, radius: effect.radius * iso };
    case 'offset-path':
      return { ...effect, offset: effect.offset * iso };
    case 'crop-marks':
      return { ...effect, offset: effect.offset * iso, length: effect.length * iso };
    case 'drop-shadow':
      return {
        ...effect,
        offsetX: effect.offsetX * sx,
        offsetY: effect.offsetY * sy,
        blur: effect.blur * iso,
      };
    case 'inner-glow':
    case 'outer-glow':
      return { ...effect, blur: effect.blur * iso };
    default:
      return effect;
  }
}

interface AdjustStats {
  cornersRestored: number;
  effectsScaled: number;
}

/**
 * Walk a transformed node beside its original (same structure: group
 * children pair by index) applying the toggle adjustments.
 */
function adjustNode(
  original: VectorNode,
  moved: VectorNode,
  sx: number,
  sy: number,
  iso: number,
  options: ScaleToggleOptions,
  stats: AdjustStats,
): VectorNode {
  let next = moved;
  if (
    options.scaleCorners === false &&
    original.kind === 'shape' &&
    next.kind === 'shape' &&
    original.live?.cornerRadii
  ) {
    const radii = permuteRadiiForFlip(original.live.cornerRadii, sx < 0, sy < 0);
    next = { ...next, live: { ...next.live, cornerRadii: radii } };
    stats.cornersRestored += 1;
  }
  if (options.scaleEffects && next.appearance.effects?.length) {
    const effects = next.appearance.effects.map((effect) => {
      const scaled = scaleEffectSizes(effect, sx, sy, iso);
      if (scaled !== effect) stats.effectsScaled += 1;
      return scaled;
    });
    next = { ...next, appearance: { ...next.appearance, effects } };
  }
  if (original.kind === 'group' && next.kind === 'group') {
    return {
      ...next,
      children: next.children.map((child, i) => {
        const source = original.children[i];
        return source ? adjustNode(source, child, sx, sy, iso, options, stats) : child;
      }),
    };
  }
  return next;
}

/**
 * Apply a Scale dialog transform honouring the corners/effects
 * toggles. Degenerate scales refuse by name instead of collapsing
 * the selection to a line/point silently.
 */
export function applyScaleWithToggles(
  doc: VectorDocument,
  ids: string[],
  spec: Extract<DialogTransform, { kind: 'scale' }>,
  options: ScaleToggleOptions = {},
): ScaleWithTogglesResult {
  if (!Number.isFinite(spec.scaleX) || !Number.isFinite(spec.scaleY)) {
    return { ok: false, refusal: 'non-finite-scale' };
  }
  if (spec.scaleX === 0 || spec.scaleY === 0) return { ok: false, refusal: 'zero-scale' };
  const known = new Set(doc.nodes.map((n) => n.id));
  const unknownIds = ids.filter((id) => !known.has(id));
  const targets = doc.nodes.filter((n) => ids.includes(n.id));
  if (targets.length === 0) return { ok: false, refusal: 'no-such-nodes' };

  const sx = spec.scaleX / 100;
  const sy = spec.scaleY / 100;
  const iso = Math.sqrt(Math.abs(sx * sy));
  const { document, nodeIds } = applyDialogTransform(doc, ids, spec, {
    pivot: options.pivot,
    referencePoint: options.referencePoint,
    copy: options.copy,
    scaleStrokes: options.scaleStrokes,
  });

  const stats: AdjustStats = { cornersRestored: 0, effectsScaled: 0 };
  const resultById = new Map(document.nodes.map((n) => [n.id, n]));
  // Pair each result node with its original: copies pair in target
  // order, in-place results pair by id.
  const pairs = new Map<string, VectorNode>();
  nodeIds.forEach((resultId, i) => {
    const original = options.copy ? targets[i] : targets.find((t) => t.id === resultId);
    if (original) pairs.set(resultId, original);
  });
  const nodes = document.nodes.map((node) => {
    const original = pairs.get(node.id);
    const current = resultById.get(node.id) ?? node;
    return original ? adjustNode(original, current, sx, sy, iso, options, stats) : node;
  });
  return { ok: true, document: { ...document, nodes }, nodeIds, ...stats, unknownIds };
}
