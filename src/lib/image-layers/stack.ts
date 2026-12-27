/**
 * Image slice 31 (§46): layer-stack evaluator — groups (pass-through
 * vs isolated), clipping chains, adjustment scoping, merge/flatten
 * equivalence. Pure; layers are bottom-first.
 */
import {
  alphaMaskOf,
  cloneRgba,
  compositeRgba,
  type LayerBlendMode,
  makeRgba,
  type RgbaImage,
} from './blend-maths';

export interface StackLayer {
  id: string;
  image: RgbaImage;
  visible?: boolean;
  opacity?: number;
  fillOpacity?: number;
  mode?: LayerBlendMode;
  /** Alpha mask 0..1 per pixel. */
  mask?: Float32Array;
  clipped?: boolean;
  kind?: 'raster' | 'adjustment';
  /** Adjustment transform applied to backdrop (adjustment kind). */
  adjust?: (backdrop: RgbaImage) => RgbaImage;
  groupId?: string | null;
}

export interface StackGroup {
  id: string;
  /** pass-through: children blend with backdrop; isolated: group first. */
  passThrough: boolean;
  opacity?: number;
  mode?: LayerBlendMode;
  visible?: boolean;
}

function compositeLayer(
  backdrop: RgbaImage,
  layer: StackLayer,
  clipAlpha: Float32Array | null,
): void {
  if (layer.visible === false) return;
  if (layer.kind === 'adjustment' && layer.adjust) {
    const adjusted = layer.adjust(cloneRgba(backdrop));
    // Adjustment result replaces backdrop where its alpha/mask allows;
    // clipped adjustment is confined to the base alpha.
    const mask = layer.mask ?? clipAlpha;
    for (let i = 0, p = 0; i < backdrop.data.length; i += 4, p++) {
      const strength = (layer.opacity ?? 1) * (mask ? mask[p]! : 1);
      for (let c = 0; c < 3; c++)
        backdrop.data[i + c] =
          backdrop.data[i + c]! * (1 - strength) + adjusted.data[i + c]! * strength;
    }
    return;
  }
  let alphaMask = layer.mask;
  if (clipAlpha) {
    alphaMask = new Float32Array(clipAlpha.length);
    for (let p = 0; p < clipAlpha.length; p++)
      alphaMask[p] = clipAlpha[p]! * (layer.mask ? layer.mask[p]! : 1);
  }
  compositeRgba(backdrop, layer.image, {
    mode: layer.mode ?? 'normal',
    opacity: layer.opacity ?? 1,
    fillOpacity: layer.fillOpacity ?? 1,
    ...(alphaMask ? { alphaMask } : {}),
  });
}

/** Evaluate a bottom-first stack. Groups keyed by layer.groupId. */
export function evaluateStack(
  width: number,
  height: number,
  layers: StackLayer[],
  groups: StackGroup[] = [],
): RgbaImage {
  const backdrop = makeRgba(width, height);
  const groupById = new Map(groups.map((g) => [g.id, g]));
  let clipBase: Float32Array | null = null;
  let index = 0;
  while (index < layers.length) {
    const layer = layers[index]!;
    const group = layer.groupId ? groupById.get(layer.groupId) : undefined;
    if (group && !group.passThrough) {
      // Isolated: collect consecutive members, composite alone, blend once.
      const members: StackLayer[] = [];
      while (index < layers.length && layers[index]!.groupId === group.id) {
        members.push(layers[index]!);
        index++;
      }
      if (group.visible !== false) {
        const inner = evaluateStack(width, height, members, []);
        compositeRgba(backdrop, inner, {
          mode: group.mode ?? 'normal',
          opacity: group.opacity ?? 1,
        });
      }
      clipBase = null;
      continue;
    }
    if (group?.visible === false) {
      index++;
      continue;
    }
    if (layer.clipped && clipBase) {
      compositeLayer(backdrop, layer, clipBase);
    } else {
      compositeLayer(backdrop, layer, null);
      clipBase = layer.visible === false ? clipBase : alphaMaskOf(layer.image);
      if (layer.mask && clipBase)
        for (let p = 0; p < clipBase.length; p++) clipBase[p]! *= layer.mask[p]!;
    }
    index++;
  }
  return backdrop;
}

/** Merge visible = evaluate; flatten = evaluate over opaque white. */
export function flattenStack(
  width: number,
  height: number,
  layers: StackLayer[],
  groups: StackGroup[] = [],
  background: [number, number, number, number] = [1, 1, 1, 1],
): RgbaImage {
  const backdrop = makeRgba(width, height, background);
  const merged = evaluateStack(width, height, layers, groups);
  return compositeRgba(backdrop, merged);
}

/** Max absolute per-channel difference (merge equivalence evidence). */
export function maxChannelDiff(a: RgbaImage, b: RgbaImage): number {
  let max = 0;
  for (let i = 0; i < a.data.length; i++)
    max = Math.max(max, Math.abs(a.data[i]! - b.data[i]!));
  return max;
}
