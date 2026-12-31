import {
  type StackMode,
  stackModeValue,
  stackMoments,
} from '@dockflow/plugin-image/functions/image-analysis';
import type { ImageLayer } from '../image-core';
import { clamp255, decodeLayer, encodePng } from '../image-raw';

/** Image-stack statistics: the full Photoshop Stack Mode set (mean, median,
 * maximum, minimum, range, stddev, variance, skewness, kurtosis, entropy,
 * summation) over aligned layers. Moments in plugins/image/functions/image-analysis.ts. */
export async function stackStatisticsLayers(
  layers: ImageLayer[],
  mode: StackMode,
): Promise<{ pngBase64: string }> {
  if (!layers.length) throw new Error('Stack statistics need at least one layer');
  const decoded = await Promise.all(layers.map(decodeLayer));
  const { width: w, height: h } = decoded[0]!;
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h * 4; i += 4) {
    for (let c = 0; c < 3; c++) {
      const values = decoded.map((d) => d.data[i + c]!);
      out[i + c] = clamp255(stackModeValue(stackMoments(values), mode));
    }
    out[i + 3] = 255;
  }
  return { pngBase64: await encodePng(out, w, h) };
}
