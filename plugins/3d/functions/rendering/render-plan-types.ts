import type { BlenderRenderFormat, BlenderRenderPass, BlenderRenderSettings } from '../scene-types';

export const FORMAT_EXTENSIONS: Record<BlenderRenderFormat, string> = {
  png: 'png',
  jpeg: 'jpg',
  tiff: 'tif',
  openExr: 'exr',
  openExrMultilayer: 'exr',
  dpx: 'dpx',
  cineon: 'cin',
  hdr: 'hdr',
  webp: 'webp',
  bmp: 'bmp',
  tga: 'tga',
  ffmpeg: 'mp4',
};

export interface RenderPlan {
  engine: BlenderRenderSettings['engine'];
  width: number;
  height: number;
  borderRect: { x: number; y: number; width: number; height: number } | null;
  tileColumns: number;
  tileRows: number;
  tilesPerFrame: number;
  frames: number[];
  frameCount: number;
  outputPaths: string[];
  viewLayers: { id: string; name: string; passes: BlenderRenderPass[]; aovs: string[] }[];
  passCount: number;
  estimatedSamples: number;
  estimatedMemoryMb: number;
  seed: number;
  warnings: string[];
}

export const LOOK_CONTRAST: Record<BlenderRenderSettings['colourManagement']['look'], number> = {
  none: 1,
  veryLowContrast: 0.7,
  lowContrast: 0.85,
  mediumContrast: 1.1,
  highContrast: 1.25,
  veryHighContrast: 1.45,
};
