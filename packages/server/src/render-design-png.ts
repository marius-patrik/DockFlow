import { normalizeRenderScene } from '@dockflow/plugin-cad/functions/normalize-render-scene';
import type { CadRenderEnvironment, CadRenderTexture } from '@dockflow/plugin-cad/functions/render';
import { renderCadScene } from '@dockflow/plugin-cad/functions/render-cad-scene';
import { type CadDesign, type CadRecomputeResult, type CadRenderScene } from '@dockflow/plugin-cad/functions/cad-types';
import { type RenderFrameOptions } from './cad-render';
import { decodeTexture } from './cad-render-decode-texture';
import { encodePng } from './encode-png';

async function customEnvironment(scene: CadRenderScene): Promise<CadRenderEnvironment | undefined> {
  if (!scene.customEnvironmentImage) return undefined;
  const texture = await decodeTexture(scene.customEnvironmentImage);
  if (!texture) return undefined;
  const rowAverage = (from: number, to: number): [number, number, number] => {
    const sums: [number, number, number] = [0, 0, 0];
    let count = 0;
    for (let y = Math.floor(texture.height * from); y < texture.height * to; y++)
      for (let x = 0; x < texture.width; x++) {
        const offset = (y * texture.width + x) * 4;
        sums[0] += (texture.rgba[offset] ?? 0) / 255;
        sums[1] += (texture.rgba[offset + 1] ?? 0) / 255;
        sums[2] += (texture.rgba[offset + 2] ?? 0) / 255;
        count++;
      }
    return count
      ? [(sums[0] ?? 0) / count, (sums[1] ?? 0) / count, (sums[2] ?? 0) / count]
      : [0.5, 0.5, 0.5];
  };
  return {
    id: 'custom',
    name: scene.customEnvironmentName ?? 'Custom environment',
    skyTop: rowAverage(0, 0.3),
    skyHorizon: rowAverage(0.4, 0.65),
    ground: rowAverage(0.75, 1),
    keyDirection: [0.5, -0.4, 0.75],
    keyColor: [1, 0.98, 0.94],
    keyIntensity: 1.2,
    ambient: 0.55,
  };
}

async function designTextures(design: CadDesign): Promise<Record<string, CadRenderTexture>> {
  const textures: Record<string, CadRenderTexture> = {};
  for (const decal of design.decals ?? []) {
    const texture = await decodeTexture(decal.image);
    if (texture) textures[decal.id] = texture;
  }
  for (const canvas of design.canvases ?? []) {
    const texture = await decodeTexture(canvas.image);
    if (texture) textures[canvas.id] = texture;
  }
  return textures;
}

export async function renderDesignPng(
  design: CadDesign,
  result: CadRecomputeResult,
  sceneIn: CadRenderScene,
  options: RenderFrameOptions = {},
  onProgress?: (fraction: number) => boolean | Promise<boolean>,
) {
  const scene = normalizeRenderScene({
    ...sceneIn,
    camera: options.cameraOverride
      ? { ...sceneIn.camera, ...options.cameraOverride }
      : sceneIn.camera,
  });
  const rendered = await renderCadScene(
    {
      mesh: result.mesh,
      design,
      scene,
      textures: await designTextures(design),
      customEnvironment: await customEnvironment(scene),
      opacityScale: options.opacityScale,
      explodeScale: options.explodeScale,
      modelRotationDeg: options.modelRotationDeg,
      trailSegments: options.trailSegments,
    },
    onProgress,
  );
  const png = await encodePng(rendered.width, rendered.height, rendered.rgba);
  return {
    filename: `${scene.name}.png`,
    mime: 'image/png',
    width: rendered.width,
    height: rendered.height,
    triangles: rendered.triangles,
    environmentName: rendered.environmentName,
    base64: png.toString('base64'),
    rgba: rendered.rgba,
  };
}
