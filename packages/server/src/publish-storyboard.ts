import { normalizeRenderScene } from '@dockflow/plugin-cad/functions/normalize-render-scene';
import { storyboardFrameTimes } from '@dockflow/plugin-cad/functions/storyboard-frame-times';
import type {
  CadDesign,
  CadRecomputeResult,
  CadRenderScene,
  CadStoryboard,
} from '@dockflow/plugin-cad/functions/cad-types';
import { encodeVideo } from './cad-render-encode-video';
import { renderDesignPng } from './render-design-png';
import { storyboardRenderOptions } from './storyboard-render-options';

export async function publishStoryboard(
  design: CadDesign,
  result: CadRecomputeResult,
  sceneIn: CadRenderScene,
  storyboard: CadStoryboard,
  format: 'mp4' | 'webm',
  width: number,
  height: number,
) {
  const scene = normalizeRenderScene({
    ...sceneIn,
    resolution: { preset: 'custom', width, height },
    samples: 1,
    transparentBackground: false,
    backgroundVisible: true,
  });
  const times = storyboardFrameTimes(storyboard).slice(0, 240);
  const frames = [];
  for (const timeSec of times) {
    const options = storyboardRenderOptions(storyboard, result, timeSec);
    const rendered = await renderDesignPng(design, result, scene, options);
    frames.push({ width: rendered.width, height: rendered.height, rgba: rendered.rgba });
  }
  const video = await encodeVideo(frames, storyboard.fps, format);
  return {
    filename: `${storyboard.name}.${format}`,
    mime: format === 'mp4' ? 'video/mp4' : 'video/webm',
    frames: frames.length,
    fps: storyboard.fps,
    durationSec: storyboard.durationSec,
    base64: video.toString('base64'),
  };
}
