import { luma } from '../image-raw';

/**
 * Bilinearly resample one bracket frame at its alignment offset and
 * normalise it to linear radiance. Samples outside the frame contribute
 * nothing (alpha 0) instead of smearing edge pixels across the border
 * the shift exposed. `reliable` is the well-exposed hat weight: near 1
 * at midtones, 0 where the frame is clipped black or white and its
 * radiance estimate carries no evidence.
 */
export function hdrSampleFrame(
  data: Buffer,
  width: number,
  height: number,
  dx: number,
  dy: number,
  exposureEv: number,
): {
  /** Linear radiance RGB per pixel. */
  radiance: Float32Array;
  radianceLuma: Float32Array;
  reliable: Float32Array;
  /** 1 where the encoded value is unclipped enough to testify about
   * radiance (deghost evidence); distinct from the hat weight, which
   * rightly down-weights near-clipped pixels in the merge itself. */
  evidence: Float32Array;
  alpha: Float32Array;
} {
  const gain = 2 ** -exposureEv;
  const radiance = new Float32Array(width * height * 3);
  const radianceLuma = new Float32Array(width * height);
  const reliable = new Float32Array(width * height);
  const evidence = new Float32Array(width * height);
  const alpha = new Float32Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sx = x + dx;
      const sy = y + dy;
      if (sx < 0 || sy < 0 || sx > width - 1 || sy > height - 1) continue;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(width - 1, x0 + 1);
      const y1 = Math.min(height - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const corners: Array<[number, number]> = [
        [(y0 * width + x0) * 4, (1 - fx) * (1 - fy)],
        [(y0 * width + x1) * 4, fx * (1 - fy)],
        [(y1 * width + x0) * 4, (1 - fx) * fy],
        [(y1 * width + x1) * 4, fx * fy],
      ];
      const p = y * width + x;
      let a = 0;
      const rgb = [0, 0, 0];
      for (const [i, weight] of corners) {
        a += (data[i + 3]! / 255) * weight;
        for (let c = 0; c < 3; c++) rgb[c] = rgb[c]! + data[i + c]! * weight;
      }
      alpha[p] = a;
      if (a <= 0) continue;
      const lum = luma(rgb[0]!, rgb[1]!, rgb[2]!) / 255;
      // Hat weight, hard-zero inside the clipped toe/shoulder so a
      // saturated frame never outvotes a well-exposed one.
      reliable[p] = lum <= 0.01 || lum >= 0.99 ? 0 : Math.max(0, 1 - Math.abs(lum - 0.5) * 2) ** 2;
      evidence[p] = lum > 0.02 && lum < 0.99 ? 1 : 0;
      for (let c = 0; c < 3; c++) radiance[p * 3 + c] = (rgb[c]! / 255) ** 2.2 * gain;
      radianceLuma[p] = luma(radiance[p * 3]!, radiance[p * 3 + 1]!, radiance[p * 3 + 2]!);
    }
  return { radiance, radianceLuma, reliable, evidence, alpha };
}
