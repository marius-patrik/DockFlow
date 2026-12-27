import { z } from 'zod';
import { shaderNodeTreeInput } from './blender-materials-input';

/** Zod boundary for empty/light/camera/speaker data (slice 12).
 * Ranges are generous; normalize* in scene-objects.ts clamps and
 * repairs anything that slips through. */

const finite = z.number().finite();
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const assetRef = z.string().min(1).max(100).nullable();

export const emptyDisplayTypeInput = z.enum([
  'plainAxes',
  'arrows',
  'singleArrow',
  'circle',
  'cube',
  'sphere',
  'cone',
  'image',
]);

export const emptyInput = z.object({
  displayType: emptyDisplayTypeInput,
  displaySize: finite,
  imageAssetId: assetRef,
  imageOpacity: finite,
  imageOffset: z.tuple([finite, finite]),
  imageDepth: z.enum(['default', 'front', 'back']),
  showInOrthographic: z.boolean(),
  showInPerspective: z.boolean(),
  showInSideViews: z.boolean(),
});

export const lightTypeInput = z.enum(['point', 'sun', 'spot', 'area']);

export const lightInput = z.object({
  type: lightTypeInput,
  energy: finite,
  color: hex,
  radius: finite,
  shape: z.enum(['square', 'rectangle', 'disk', 'ellipse']),
  sizeY: finite,
  spotSize: finite,
  spotBlend: finite,
  shadow: z.boolean(),
  shadowRadius: finite,
  useCustomDistance: z.boolean(),
  cutoffDistance: finite,
  specularFactor: finite,
  useNodes: z.boolean().optional(),
  nodeTree: shaderNodeTreeInput.optional(),
});

export const cameraInput = z.object({
  type: z.enum(['perspective', 'orthographic']),
  focalLength: finite,
  sensorWidth: finite,
  sensorHeight: finite,
  sensorFit: z.enum(['horizontal', 'vertical', 'auto']),
  shiftX: finite,
  shiftY: finite,
  clipStart: finite,
  clipEnd: finite,
  orthoScale: finite,
  useDepthOfField: z.boolean(),
  focusDistance: finite,
  fStop: finite,
  apertureBlades: z.number().int(),
  apertureRotation: finite,
  apertureRatio: finite,
  passepartoutAlpha: finite,
  showSafeAreas: z.boolean(),
  backgroundImages: z
    .array(
      z.object({
        assetId: z.string().min(1).max(100),
        opacity: finite,
        depth: z.enum(['back', 'front']),
      }),
    )
    .max(32),
});

export const speakerInput = z.object({
  soundAssetId: assetRef,
  volume: finite,
  pitch: finite,
  muted: z.boolean(),
  distanceModel: z.enum(['inverse', 'linear', 'exponential']),
  attenuation: finite,
  distanceReference: finite,
  distanceMaximum: finite,
  coneInnerAngle: finite,
  coneOuterAngle: finite,
  coneOuterVolume: finite,
});
