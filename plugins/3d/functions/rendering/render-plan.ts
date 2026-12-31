import type { BlenderSceneDocument } from '../scene-types';
import { normalizeRender } from './normalize-render';
import { renderOutputPath } from './render-output-path';
import type { RenderPlan } from './render-plan-types';

/** Deterministic render plan from settings: resolution, border,
 * tiles, frames, outputs, passes, sample/memory estimates. */
export function renderPlan(document: BlenderSceneDocument, frame = 1): RenderPlan {
  const settings = normalizeRender(document);
  const { output } = settings;
  const width = Math.max(1, Math.round((output.width * output.percentage) / 100));
  const height = Math.max(1, Math.round((output.height * output.percentage) / 100));
  const border = output.border;
  const borderRect = border.enabled
    ? {
        x: Math.floor(Math.min(border.minX, border.maxX) * width),
        y: Math.floor(Math.min(border.minY, border.maxY) * height),
        width: Math.max(1, Math.round(Math.abs(border.maxX - border.minX) * width)),
        height: Math.max(1, Math.round(Math.abs(border.maxY - border.minY) * height)),
      }
    : null;
  const renderWidth = output.cropToBorder && borderRect ? borderRect.width : width;
  const renderHeight = output.cropToBorder && borderRect ? borderRect.height : height;
  const tileColumns = Math.max(1, Math.ceil(renderWidth / settings.performance.tileSize));
  const tileRows = Math.max(1, Math.ceil(renderHeight / settings.performance.tileSize));
  const frames: number[] = [];
  for (
    let f = output.frameStart;
    f <= output.frameEnd && frames.length < 10000;
    f += output.frameStep
  ) {
    frames.push(Math.round((f * output.frameMapNew) / output.frameMapOld));
  }
  const layers = settings.viewLayers.filter((layer) => layer.useForRendering);
  const passCount = layers.reduce((sum, layer) => sum + layer.passes.length + layer.aovs.length, 0);
  const cycles = settings.cycles;
  const estimatedSamples =
    settings.engine === 'cycles'
      ? cycles.adaptiveSampling && cycles.noiseThreshold > 0
        ? Math.max(
            cycles.minSamples,
            Math.min(
              cycles.samples,
              Math.ceil(1 / (cycles.noiseThreshold * cycles.noiseThreshold) / 100),
            ),
          )
        : cycles.samples
      : 1;
  const bytesPerPixel = (output.colourDepth / 8) * 4 * Math.max(1, passCount);
  const estimatedMemoryMb =
    Math.round(((renderWidth * renderHeight * bytesPerPixel) / 1048576) * 10) / 10;
  const warnings: string[] = [];
  if (settings.film.transparent && (output.format === 'jpeg' || output.format === 'bmp')) {
    warnings.push('Transparent film needs an alpha-capable format (PNG/OpenEXR/WebP).');
  }
  if (output.format === 'ffmpeg' && frames.length <= 1) {
    warnings.push('FFmpeg video output with a single frame; widen the frame range.');
  }
  if (output.format === 'openExrMultilayer' && passCount <= 1) {
    warnings.push('Multilayer OpenEXR with one pass; enable more passes or use single-layer EXR.');
  }
  if (settings.engine === 'cycles' && cycles.device === 'gpu') {
    warnings.push('GPU device selected; no GPU render backend on this host yet, CPU plan shown.');
  }
  if (
    settings.performance.memoryLimitMb > 0 &&
    estimatedMemoryMb > settings.performance.memoryLimitMb
  ) {
    warnings.push(
      `Estimated ${estimatedMemoryMb} MB exceeds the ${settings.performance.memoryLimitMb} MB memory limit.`,
    );
  }
  if (layers.length === 0) warnings.push('No view layer is enabled for rendering.');
  return {
    engine: settings.engine,
    width: renderWidth,
    height: renderHeight,
    borderRect,
    tileColumns,
    tileRows,
    tilesPerFrame: tileColumns * tileRows,
    frames,
    frameCount: frames.length,
    outputPaths:
      output.format === 'ffmpeg'
        ? [renderOutputPath(settings, frames[0] ?? frame)]
        : frames.slice(0, 100).map((f) => renderOutputPath(settings, f)),
    viewLayers: layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      passes: layer.passes,
      aovs: layer.aovs.map((aov) => aov.name),
    })),
    passCount,
    estimatedSamples,
    estimatedMemoryMb,
    seed: cycles.seed + (cycles.animatedSeed ? frame : 0),
    warnings,
  };
}
