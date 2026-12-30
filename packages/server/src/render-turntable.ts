import { normalizeRenderScene } from '@dockflow/plugin-cad/functions/normalize-render-scene';
import { turntableAzimuths } from '@dockflow/plugin-cad/functions/turntable-azimuths';
import type { CadDesign, CadRecomputeResult, CadRenderScene } from '@dockflow/plugin-cad/functions/cad-types';
import JSZip from 'jszip';
import { encodeVideo } from './cad-render-encode-video';
import { renderDesignPng } from './render-design-png';

export async function renderTurntable(
  design: CadDesign,
  result: CadRecomputeResult,
  sceneIn: CadRenderScene,
  frames: number,
  format: 'mp4' | 'webm' | 'png-sequence',
  width: number,
  height: number,
) {
  const scene = normalizeRenderScene({
    ...sceneIn,
    resolution: { preset: 'custom', width, height },
    samples: 1,
  });
  const azimuths = turntableAzimuths(frames, scene.camera.azimuthDeg);
  const renderedFrames = [];
  const zip = format === 'png-sequence' ? new JSZip() : null;
  for (let index = 0; index < azimuths.length; index++) {
    const rendered = await renderDesignPng(design, result, scene, {
      cameraOverride: {
        azimuthDeg: azimuths[index] ?? 0,
        elevationDeg: scene.camera.elevationDeg,
        distanceScale: scene.camera.distanceScale,
      },
    });
    renderedFrames.push({ width: rendered.width, height: rendered.height, rgba: rendered.rgba });
    zip?.file(
      `frame-${String(index).padStart(4, '0')}.png`,
      Buffer.from(rendered.base64, 'base64'),
    );
  }
  if (zip) {
    const archive = await zip.generateAsync({ type: 'nodebuffer' });
    return {
      filename: `${scene.name}-turntable.zip`,
      mime: 'application/zip',
      frames: azimuths.length,
      base64: archive.toString('base64'),
    };
  }
  const video = await encodeVideo(renderedFrames, 24, format === 'mp4' ? 'mp4' : 'webm');
  return {
    filename: `${scene.name}-turntable.${format}`,
    mime: format === 'mp4' ? 'video/mp4' : 'video/webm',
    frames: azimuths.length,
    base64: video.toString('base64'),
  };
}
