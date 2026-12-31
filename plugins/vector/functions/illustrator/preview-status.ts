import type { VectorDocument } from './model';
import type { PreviewStatus } from './view-system';

export function previewStatus(
  mode: VectorDocument['viewPrefs']['previewMode'],
  webgpuAvailable: boolean,
): PreviewStatus {
  if (mode === 'outline') {
    return { mode, effective: 'outline', note: 'Outline preview: paths only, no fills' };
  }
  if (mode === 'gpu' && webgpuAvailable) {
    return { mode, effective: 'webgpu', note: 'GPU preview (WebGPU renderer)' };
  }
  if (mode === 'gpu') {
    return { mode, effective: 'canvas2d', note: 'GPU unavailable — CPU preview fallback' };
  }
  return { mode, effective: 'canvas2d', note: 'CPU preview (Canvas2D renderer)' };
}
