import { spawn } from 'node:child_process';
import { explodeOffsets } from '@dockflow/client/lib/cad/explode-offsets';
import { normalizeRenderScene } from '@dockflow/client/lib/cad/normalize-render-scene';
import type { CadRenderEnvironment, CadRenderTexture } from '@dockflow/client/lib/cad/render';
import { renderCadScene } from '@dockflow/client/lib/cad/render-cad-scene';
import { sampleStoryboard } from '@dockflow/client/lib/cad/sample-storyboard';
import { storyboardFrameTimes } from '@dockflow/client/lib/cad/storyboard-frame-times';
import { trailSegments } from '@dockflow/client/lib/cad/trail-segments';
import { turntableAzimuths } from '@dockflow/client/lib/cad/turntable-azimuths';
import type {
  CadDesign,
  CadRecomputeResult,
  CadRenderScene,
  CadStoryboard,
} from '@dockflow/client/lib/cad-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import JSZip from 'jszip';
import sharp from 'sharp';

/**
 * Server render/animation jobs (Fusion parity §15): decode decal/
 * canvas/custom-environment images with sharp, encode PNG, batch
 * render queue with progress/cancel, turntable frame sequences and
 * storyboard publish to MP4/WebM via ffmpeg rawvideo pipe.
 */

async function decodeTexture(dataUrl: string): Promise<CadRenderTexture | null> {
  const match = /^data:image\/[a-z+.-]+;base64,(.+)$/i.exec(dataUrl);
  if (!match) return null;
  try {
    const { data, info } = await sharp(Buffer.from(match[1] ?? '', 'base64'))
      .resize(128, 128, { fit: 'inside' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, rgba: new Uint8Array(data) };
  } catch (error) {
    ignoreCaughtError(
      'decode texture in cad render',
      error,
      'unreadable media is an expected probe outcome',
    );
    return null;
  }
}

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

export async function encodePng(width: number, height: number, rgba: Uint8Array): Promise<Buffer> {
  return sharp(Buffer.from(rgba), { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
}

export interface RenderFrameOptions {
  opacityScale?: number | undefined;
  explodeScale?: number | undefined;
  modelRotationDeg?: number | undefined;
  trailSegments?: Array<[[number, number, number], [number, number, number]]> | undefined;
  cameraOverride?: { azimuthDeg: number; elevationDeg: number; distanceScale: number } | undefined;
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

/** Instance centres from a recompute assembly result. */
export function instanceCentres(result: CadRecomputeResult) {
  return (result.assembly?.instances ?? []).map((instance) => ({
    instanceId: instance.instanceId,
    centre: instance.mass.centroid as [number, number, number],
  }));
}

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

export interface CadRenderJob {
  id: string;
  userId: string;
  status: 'running' | 'done' | 'cancelled' | 'error';
  progress: number;
  total: number;
  completed: number;
  cancelled: boolean;
  results: Array<{
    sceneName: string;
    filename: string;
    width: number;
    height: number;
    base64: string;
  }>;
  error?: string | undefined;
}

export const cadRenderJobs = new Map<string, CadRenderJob>();

export async function runRenderQueue(
  job: CadRenderJob,
  design: CadDesign,
  result: CadRecomputeResult,
  scenes: CadRenderScene[],
) {
  try {
    for (const scene of scenes) {
      if (job.cancelled) {
        job.status = 'cancelled';
        return;
      }
      const rendered = await renderDesignPng(design, result, scene, {}, (fraction) => {
        job.progress = (job.completed + fraction) / Math.max(1, job.total);
        return !job.cancelled;
      });
      job.results.push({
        sceneName: scene.name,
        filename: rendered.filename,
        width: rendered.width,
        height: rendered.height,
        base64: rendered.base64,
      });
      job.completed++;
      job.progress = job.completed / Math.max(1, job.total);
    }
    job.status = job.cancelled ? 'cancelled' : 'done';
    job.progress = job.status === 'done' ? 1 : job.progress;
  } catch (error) {
    if (job.cancelled) {
      job.status = 'cancelled';
      return;
    }
    job.status = 'error';
    job.error = error instanceof Error ? error.message : 'render failed';
  }
}

async function encodeVideo(
  frames: Array<{ width: number; height: number; rgba: Uint8Array }>,
  fps: number,
  format: 'mp4' | 'webm',
): Promise<Buffer> {
  const ffmpeg = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
  const firstFrame = frames[0];
  if (!firstFrame) throw new Error('no frames to encode');
  const { width, height } = firstFrame;
  const evenWidth = width - (width % 2);
  const evenHeight = height - (height % 2);
  const args = [
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    `${width}x${height}`,
    '-r',
    String(fps),
    '-i',
    'pipe:0',
    '-vf',
    `crop=${evenWidth}:${evenHeight}`,
    ...(format === 'mp4'
      ? [
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-crf',
          '20',
          '-movflags',
          'frag_keyframe+empty_moov+default_base_moof',
        ]
      : [
          '-c:v',
          'libvpx-vp9',
          '-pix_fmt',
          'yuv420p',
          '-b:v',
          '0',
          '-crf',
          '32',
          '-deadline',
          'good',
          '-cpu-used',
          '4',
        ]),
    '-f',
    format,
    'pipe:1',
  ];
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-2000);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-400)}`));
    });
    child.stdin.on('error', () => {});
    for (const frame of frames) child.stdin.write(Buffer.from(frame.rgba));
    child.stdin.end();
  });
}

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
