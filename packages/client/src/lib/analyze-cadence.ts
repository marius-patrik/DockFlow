import type { CadenceAnalysis, CadenceInput } from './video-streaming';

export function analyzeCadence(input: CadenceInput): CadenceAnalysis {
  const order = (input.fieldOrder ?? '').toLowerCase();
  const fieldOrder: CadenceAnalysis['fieldOrder'] =
    order === 'tt' || order === 'tb'
      ? 'tff'
      : order === 'bb' || order === 'bt'
        ? 'bff'
        : order === 'progressive'
          ? 'progressive'
          : 'unknown';
  const interlaced = fieldOrder === 'tff' || fieldOrder === 'bff';
  const fps = input.avgFps ?? input.rFps;
  const variableFrameRate =
    input.avgFps != null &&
    input.rFps != null &&
    input.rFps > 0 &&
    Math.abs(input.avgFps - input.rFps) / input.rFps > 0.02;
  // 23.976 film carried in a 29.97 stream is the classic 3:2 pulldown.
  const telecineHint = fps != null && Math.abs(fps - 29.97) < 0.05 && (input.height ?? 0) <= 576;
  return {
    interlaced,
    fieldOrder,
    variableFrameRate,
    telecineHint,
    fps,
    recommendation: interlaced
      ? `Interlaced (${fieldOrder.toUpperCase()}): deinterlace with bwdif${telecineHint ? ' or detelecine for film cadence' : ''}.`
      : variableFrameRate
        ? 'Variable frame rate: keep timestamps (vsync vfr) so sync is preserved.'
        : 'Progressive constant-rate video: no cadence correction needed.',
  };
}
