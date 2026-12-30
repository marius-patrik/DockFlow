/**
 * Slice 21 (§36): the Camera Raw panel catalogue as data — every panel
 * named in .agents/notes/requirements/photoshop.md §36 with its controls mapped to the
 * RawSettings path each control drives. Client-safe (no server imports);
 * the develop engine is packages/server/src/image-raw.ts and the per-panel
 * verification is packages/server/src/image-raw-verification.ts. Contract:
 * .agents/notes/plans/image-raw-verification.md.
 */

export interface RawPanelControl {
  id: string;
  label: string;
  /** RawSettings path the control drives ('' for workspace actions). */
  setting: string;
  status: 'available' | 'status';
  note?: string;
}
export interface RawPanel {
  id: string;
  label: string;
  controls: RawPanelControl[];
}

const c = (
  id: string,
  label: string,
  setting: string,
  status: 'available' | 'status' = 'available',
  note?: string,
): RawPanelControl => ({ id, label, setting, status, ...(note ? { note } : {}) });

export const RAW_PANELS: RawPanel[] = [
  {
    id: 'edit-profile',
    label: 'Edit — Profile browser',
    controls: [
      c('profile-color', 'Adobe Color profile', 'profile'),
      c('profile-monochrome', 'Adobe Monochrome profile', 'profile'),
      c('profile-landscape', 'Adobe Landscape profile', 'profile'),
      c('profile-portrait', 'Adobe Portrait profile', 'profile'),
      c('profile-vivid', 'Adobe Vivid profile', 'profile'),
      c('profile-flat', 'Adobe Flat profile', 'profile'),
      c('profile-amount', 'Profile amount', 'profileAmount'),
      c(
        'camera-matching',
        'Camera matching profiles',
        'profile',
        'status',
        'needs per-camera profile data (dependency decision)',
      ),
      c(
        'creative-profiles',
        'Creative profiles',
        'profile',
        'status',
        'preset library covers the look; profile LUTs pending',
      ),
    ],
  },
  {
    id: 'light',
    label: 'Light',
    controls: [
      c('exposure', 'Exposure', 'exposure'),
      c('contrast', 'Contrast', 'contrast'),
      c('highlights', 'Highlights', 'highlights'),
      c('shadows', 'Shadows', 'shadows'),
      c('whites', 'Whites', 'whites'),
      c('blacks', 'Blacks', 'blacks'),
      c(
        'histogram-drag',
        'Histogram drag regions',
        '',
        'available',
        'regions map to the six Light sliders',
      ),
      c('clipping', 'Clipping indicators', '', 'available', 'image.rawClipping'),
    ],
  },
  {
    id: 'colour',
    label: 'Colour',
    controls: [
      c('wb-presets', 'White balance presets', 'whiteBalance'),
      c('temperature', 'Temperature (Kelvin)', 'temperature'),
      c('tint', 'Tint', 'tint'),
      c(
        'wb-eyedropper',
        'White balance eyedropper',
        'temperature',
        'available',
        'sample → Kelvin/tint solve',
      ),
      c('vibrance', 'Vibrance', 'vibrance'),
      c('saturation', 'Saturation', 'saturation'),
      c('point-colour', 'Point colour (sample, hue/sat/lum shift, range)', 'pointColor'),
    ],
  },
  {
    id: 'effects',
    label: 'Effects',
    controls: [
      c('texture', 'Texture', 'texture'),
      c('clarity', 'Clarity', 'clarity'),
      c('dehaze', 'Dehaze', 'dehaze'),
      c('vignette-amount', 'Vignette amount', 'effects.vignetteAmount'),
      c('vignette-midpoint', 'Vignette midpoint', 'effects.vignetteMidpoint'),
      c('vignette-roundness', 'Vignette roundness', 'effects.vignetteRoundness'),
      c('vignette-feather', 'Vignette feather', 'effects.vignetteFeather'),
      c('vignette-highlights', 'Vignette highlights', 'effects.vignetteHighlights'),
      c('grain-amount', 'Grain amount', 'effects.grainAmount'),
      c('grain-size', 'Grain size', 'effects.grainSize'),
      c('grain-roughness', 'Grain roughness', 'effects.grainRoughness'),
    ],
  },
  {
    id: 'curve',
    label: 'Curve',
    controls: [
      c(
        'curve-parametric',
        'Parametric curve regions',
        'curveShadows/curveDarks/curveLights/curveHighlights',
      ),
      c('curve-point', 'Point curve (RGB)', 'curvePoints'),
      c('curve-red', 'Red channel curve', 'curveRed'),
      c('curve-green', 'Green channel curve', 'curveGreen'),
      c('curve-blue', 'Blue channel curve', 'curveBlue'),
    ],
  },
  {
    id: 'colour-mixer',
    label: 'Colour Mixer',
    controls: [
      ...['red', 'orange', 'yellow', 'green', 'aqua', 'blue', 'purple', 'magenta'].map((range) =>
        c(
          `mixer-${range}`,
          `${range[0]!.toUpperCase()}${range.slice(1)} hue/saturation/luminance`,
          `colorMixer.${range}`,
        ),
      ),
      c('mixer-point', 'Point colour mixer', 'pointColor'),
    ],
  },
  {
    id: 'colour-grading',
    label: 'Colour Grading',
    controls: [
      c('grade-shadows', 'Shadows wheel', 'grading.shadows'),
      c('grade-midtones', 'Midtones wheel', 'grading.midtones'),
      c('grade-highlights', 'Highlights wheel', 'grading.highlights'),
      c('grade-global', 'Global wheel', 'grading.global'),
      c('grade-blending', 'Blending', 'grading.blending'),
      c('grade-balance', 'Balance', 'grading.balance'),
      c('grade-luminance', 'Wheel luminance range', 'grading.shadows.luminance'),
    ],
  },
  {
    id: 'detail',
    label: 'Detail',
    controls: [
      c('sharpen-amount', 'Sharpening amount', 'detail.sharpenAmount'),
      c('sharpen-radius', 'Sharpening radius', 'detail.sharpenRadius'),
      c('sharpen-detail', 'Sharpening detail', 'detail.sharpenDetail'),
      c('sharpen-masking', 'Sharpening masking (Alt preview)', 'detail.sharpenMasking'),
      c('nr-luminance', 'Luminance noise reduction', 'detail.noiseLuminance'),
      c('nr-colour', 'Colour noise reduction', 'detail.noiseColor'),
      c('nr-detail', 'Noise detail / contrast / smoothness', 'detail.noiseDetail'),
      c(
        'ai-denoise',
        'AI denoise',
        'detail.aiDenoise',
        'available',
        'deterministic edge-aware engine',
      ),
      c(
        'raw-enhance',
        'Raw enhance (super resolution / raw details)',
        'detail.rawEnhance',
        'available',
        'detail pass; 2x upscale is image.aiUpscale',
      ),
    ],
  },
  {
    id: 'optics',
    label: 'Optics',
    controls: [
      c('ca-remove', 'Remove chromatic aberration', 'optics.chromaticAberration'),
      c('ca-manual', 'Manual CA red/cyan + blue/yellow', 'optics.caRedCyan'),
      c('lens-profile-enable', 'Enable lens profile corrections', 'optics.enableLensProfile'),
      c('lens-profile-picker', 'Lens profile picker', 'optics.lensProfile'),
      c(
        'lens-database',
        'Full lens-profile database',
        'optics.lensProfile',
        'status',
        'built-in profiles ship; database breadth pending',
      ),
      c('defringe-purple', 'Defringe purple amount + hue range', 'optics.defringePurpleAmount'),
      c('defringe-green', 'Defringe green amount + hue range', 'optics.defringeGreenAmount'),
      c('lens-distortion', 'Lens distortion', 'optics.lensDistortion'),
      c('vignette-correction', 'Vignette correction', 'optics.vignetteCorrection'),
    ],
  },
  {
    id: 'geometry',
    label: 'Geometry',
    controls: [
      c('upright-auto', 'Upright auto / level / vertical / full', 'geometry.upright'),
      c('upright-guided', 'Guided upright lines', 'geometry.guidedLines'),
      c('geo-distortion', 'Distortion', 'geometry.distortion'),
      c('geo-vertical', 'Vertical perspective', 'geometry.vertical'),
      c('geo-horizontal', 'Horizontal perspective', 'geometry.horizontal'),
      c('geo-rotate', 'Rotate', 'geometry.rotate'),
      c('geo-aspect', 'Aspect', 'geometry.aspect'),
      c('geo-scale', 'Scale', 'geometry.scale'),
      c('geo-offset', 'X/Y offset', 'geometry.xOffset'),
      c('geo-constrain', 'Constrain crop', 'geometry.constrainCrop'),
    ],
  },
  {
    id: 'calibration',
    label: 'Calibration',
    controls: [
      c('process-version', 'Process version', 'calibration.processVersion'),
      c('shadow-tint', 'Shadow tint', 'calibration.shadowTint'),
      c('red-primary', 'Red primary hue/saturation', 'calibration.redPrimaryHue'),
      c('green-primary', 'Green primary hue/saturation', 'calibration.greenPrimaryHue'),
      c('blue-primary', 'Blue primary hue/saturation', 'calibration.bluePrimaryHue'),
    ],
  },
  {
    id: 'masking',
    label: 'Masking',
    controls: [
      c('mask-subject', 'Select subject', 'masks[].kind=subject'),
      c('mask-sky', 'Select sky', 'masks[].kind=sky'),
      c('mask-background', 'Select background', 'masks[].kind=background'),
      c('mask-people', 'Select people', 'masks[].kind=people'),
      c('mask-objects', 'Select objects (point)', 'masks[].kind=objects'),
      c('mask-brush', 'Brush mask', 'masks[].kind=brush'),
      c('mask-linear', 'Linear gradient mask', 'masks[].kind=linear'),
      c('mask-radial', 'Radial gradient mask', 'masks[].kind=radial'),
      c('mask-colour-range', 'Colour range mask', 'masks[].kind=color-range'),
      c('mask-luminance-range', 'Luminance range mask', 'masks[].kind=luminance-range'),
      c(
        'mask-depth-range',
        'Depth range mask',
        'masks[].kind=depth-range',
        'available',
        'estimated depth field',
      ),
      c('mask-combine', 'Add / subtract / intersect masks', 'masks[].mode'),
      c('mask-refine', 'Refine (feather / invert)', 'masks[].feather'),
      c(
        'mask-overlay',
        'Mask overlay modes',
        '',
        'available',
        'alpha preview data from rawMaskAlpha',
      ),
      c('mask-sliders', 'Per-mask exposure/colour/detail sliders', 'masks[].settings'),
    ],
  },
  {
    id: 'heal',
    label: 'Heal',
    controls: [
      c('heal-remove', 'Content-aware remove spots', 'healSpots[].mode=remove'),
      c('heal-heal', 'Heal spots', 'healSpots[].mode=heal'),
      c('heal-clone', 'Clone spots', 'healSpots[].mode=clone'),
      c('heal-opacity', 'Spot opacity', 'healSpots[].opacity'),
      c(
        'heal-visualise',
        'Visualise spots',
        '',
        'available',
        'spot list is data; overlay in panel',
      ),
    ],
  },
  {
    id: 'crop-presets',
    label: 'Crop, Presets & Snapshots',
    controls: [
      c('crop-aspect', 'Crop aspect presets', 'crop'),
      c('crop-straighten', 'Straighten', 'crop.straighten'),
      c('crop-flip', 'Flip crop', 'crop.flipHorizontal'),
      c('crop-overlay', 'Crop overlay guides', '', 'available', 'guide data in catalogue'),
      c('red-eye', 'Red-eye removal', 'redEyeSpots'),
      c(
        'presets',
        'Presets panel (built-in + user)',
        '',
        'available',
        'image.rawPresets/rawSavePreset',
      ),
      c('snapshots', 'Snapshots panel', '', 'available', 'image.rawSnapshot/rawApplySnapshot'),
      c('xmp', 'XMP sidecar save/open', '', 'available', 'image.rawExportXmp/rawImportXmp'),
      c(
        'filmstrip-sync',
        'Filmstrip + sync settings',
        '',
        'status',
        'multi-file RAW session pending',
      ),
      c(
        'save-open-done',
        'Save / Open / Done flows',
        '',
        'available',
        'develop as new layer or in place',
      ),
    ],
  },
];

/** Built-in lens correction profiles: coefficients fold into the optics
 * warp (distortion -100..100, vignette 0..100, CA sub-pixel shifts). */
export interface LensProfile {
  id: string;
  label: string;
  distortion: number;
  vignette: number;
  caRedCyan: number;
  caBlueYellow: number;
}
export const LENS_PROFILES: LensProfile[] = [
  {
    id: 'generic-24mm',
    label: 'Generic 24mm wide',
    distortion: 18,
    vignette: 42,
    caRedCyan: 12,
    caBlueYellow: -8,
  },
  {
    id: 'generic-35mm',
    label: 'Generic 35mm',
    distortion: 8,
    vignette: 26,
    caRedCyan: 6,
    caBlueYellow: -4,
  },
  {
    id: 'generic-50mm',
    label: 'Generic 50mm',
    distortion: 3,
    vignette: 16,
    caRedCyan: 3,
    caBlueYellow: -2,
  },
  {
    id: 'generic-85mm',
    label: 'Generic 85mm portrait',
    distortion: -4,
    vignette: 22,
    caRedCyan: -3,
    caBlueYellow: 2,
  },
  {
    id: 'generic-135mm',
    label: 'Generic 135mm tele',
    distortion: -7,
    vignette: 18,
    caRedCyan: -5,
    caBlueYellow: 3,
  },
  {
    id: 'generic-fisheye',
    label: 'Generic fisheye 8mm',
    distortion: 64,
    vignette: 55,
    caRedCyan: 20,
    caBlueYellow: -14,
  },
];

/** Crop aspect presets (width:height; 0 = free). */
export const CROP_ASPECTS: { id: string; label: string; ratio: number }[] = [
  { id: 'free', label: 'Free', ratio: 0 },
  { id: '1x1', label: '1 × 1', ratio: 1 },
  { id: '4x3', label: '4 × 3', ratio: 4 / 3 },
  { id: '3x2', label: '3 × 2', ratio: 3 / 2 },
  { id: '16x9', label: '16 × 9', ratio: 16 / 9 },
  { id: '4x5', label: '4 × 5', ratio: 4 / 5 },
  { id: '5x7', label: '5 × 7', ratio: 5 / 7 },
  { id: '8x10', label: '8 × 10', ratio: 8 / 10 },
];

/** Light-panel histogram drag regions, left (blacks) to right (whites). */
export function histogramRegions(): {
  id: string;
  label: string;
  setting: string;
  from: number;
  to: number;
}[] {
  return [
    { id: 'blacks', label: 'Blacks', setting: 'blacks', from: 0, to: 0.12 },
    { id: 'shadows', label: 'Shadows', setting: 'shadows', from: 0.12, to: 0.35 },
    { id: 'exposure', label: 'Exposure', setting: 'exposure', from: 0.35, to: 0.65 },
    { id: 'highlights', label: 'Highlights', setting: 'highlights', from: 0.65, to: 0.88 },
    { id: 'whites', label: 'Whites', setting: 'whites', from: 0.88, to: 1 },
  ];
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchRawPanels(query: string): RawPanel[] {
  const q = fold(query.trim());
  if (!q) return RAW_PANELS;
  return RAW_PANELS.filter(
    (panel) =>
      fold(panel.label).includes(q) ||
      fold(panel.id).includes(q) ||
      panel.controls.some(
        (control) => fold(control.label).includes(q) || fold(control.setting).includes(q),
      ),
  );
}

export function rawPanelSummary() {
  const controls = RAW_PANELS.flatMap((panel) => panel.controls);
  return {
    panels: RAW_PANELS.length,
    controls: controls.length,
    available: controls.filter((control) => control.status === 'available').length,
    status: controls.filter((control) => control.status === 'status').length,
    lensProfiles: LENS_PROFILES.length,
    cropAspects: CROP_ASPECTS.length,
  };
}
