import { explodeOffsets } from '@dockflow/plugin-cad/functions/explode-offsets';
import { sampleStoryboard } from '@dockflow/plugin-cad/functions/sample-storyboard';
import { trailSegments } from '@dockflow/plugin-cad/functions/trail-segments';
import type { CadRecomputeResult, CadStoryboard } from '@dockflow/plugin-cad/functions/cad-types';
import type { RenderFrameOptions } from './cad-render';
import { instanceCentres } from './instance-centres';

/** Sample a storyboard and derive render overrides for that time. */
export function storyboardRenderOptions(
  storyboard: CadStoryboard,
  result: CadRecomputeResult,
  timeSec: number,
): RenderFrameOptions & { sample: ReturnType<typeof sampleStoryboard> } {
  const sample = sampleStoryboard(storyboard, timeSec);
  const centres = instanceCentres(result);
  const offsets = explodeOffsets(centres, sample.explodeFactor);
  const wholeOpacity = sample.opacities[''];
  const componentOpacities = Object.entries(sample.opacities).filter(([key]) => key !== '');
  return {
    sample,
    explodeScale: sample.explodeFactor * 0.55,
    opacityScale:
      wholeOpacity ??
      (componentOpacities.length ? Math.min(...componentOpacities.map(([, value]) => value)) : 1),
    cameraOverride: sample.camera ?? undefined,
    trailSegments:
      storyboard.trailLines && sample.explodeFactor > 0.01
        ? trailSegments(centres, offsets)
        : undefined,
  };
}
